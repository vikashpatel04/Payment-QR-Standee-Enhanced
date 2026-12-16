import { ESPLoader, Transport } from 'esptool-js';
import { createHash } from 'node:crypto';
import { SerialPort } from 'serialport';
import type { BoardFlashFailure } from '../shared/api';

/**
 * "Set up my board": writes Counter Pay's ready-made firmware to an ESP32 over USB, with
 * Espressif's own flashing library (esptool-js). That library expects a browser's serial port,
 * so `asWebPort` makes Node's look like one.
 */

/** Fast enough to finish in seconds; the library falls back to 115200 if the cable can't keep up. */
const FLASH_BAUD = 460800;
/** The app's own search may hold the port for a moment. */
const OPEN_FOR_MS = 6_000;

export class BoardFlashError extends Error {
  constructor(
    readonly reason: BoardFlashFailure,
    readonly log?: string,
  ) {
    super(`Board set-up: ${reason}`);
  }
}

/** The part of `serialport` used here, so a test can stand in for a board. */
export type NodePort = Pick<SerialPort, 'open' | 'close' | 'write' | 'drain' | 'set' | 'update' | 'isOpen'> & {
  on(event: 'data', listener: (chunk: Buffer) => void): unknown;
  on(event: 'close' | 'error', listener: (error?: Error | null) => void): unknown;
  removeAllListeners(): unknown;
};

export type MakePort = (path: string, baudRate: number) => NodePort;

const makeSerialPort: MakePort = (path, baudRate) => new SerialPort({ path, baudRate, autoOpen: false }) as unknown as NodePort;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const call = (act: (done: (error?: Error | null) => void) => void) => new Promise<void>((resolve, reject) => act((error) => (error ? reject(error) : resolve())));

interface WebPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setBaudRate(baudRate: number): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
}

function asWebPort(path: string, makePort: MakePort): WebPort {
  let port: NodePort | null = null;
  // Both lines are set together: each alone would reset the other to its default.
  const lines = { dtr: false, rts: false };
  const web: WebPort = {
    readable: null,
    writable: null,
    async open({ baudRate }) {
      const until = Date.now() + OPEN_FOR_MS;
      for (;;) {
        port = makePort(path, baudRate);
        try {
          await call((done) => port!.open(done));
          break;
        } catch (error) {
          if (Date.now() > until) throw new BoardFlashError('port', (error as Error).message);
          await wait(400);
        }
      }
      const opened = port;
      web.readable = new ReadableStream<Uint8Array>({
        start(controller) {
          let open = true;
          const end = () => {
            if (!open) return;
            open = false;
            try {
              controller.close();
            } catch {
              // Already cancelled by the reader.
            }
          };
          opened.on('data', (chunk) => {
            try {
              if (open) controller.enqueue(new Uint8Array(chunk));
            } catch {
              open = false;
            }
          });
          opened.on('close', end);
          opened.on('error', end);
        },
      });
      web.writable = new WritableStream<Uint8Array>({
        async write(chunk) {
          await call((done) => opened.write(Buffer.from(chunk), undefined, done));
          await call((done) => opened.drain(done));
        },
      });
    },
    async close() {
      const closing = port;
      port = null;
      web.readable = null;
      web.writable = null;
      if (closing?.isOpen) await call((done) => closing.close(done)).catch(() => {});
      closing?.removeAllListeners();
      closing?.on('error', () => {});
    },
    setBaudRate: (baudRate) => call((done) => port!.update({ baudRate }, done)),
    async setSignals(signals) {
      if (signals.dataTerminalReady !== undefined) lines.dtr = signals.dataTerminalReady;
      if (signals.requestToSend !== undefined) lines.rts = signals.requestToSend;
      if (port?.isOpen) await call((done) => port!.set({ ...lines }, done));
    },
    getInfo: () => ({}),
  };
  return web;
}

/**
 * Writes a merged firmware image (written from address 0) and starts it. `onProgress` gets
 * 0 to 1 while writing. What was on the board before is gone.
 */
export async function flashBoard(path: string, firmware: Uint8Array, onProgress: (done: number) => void, makePort: MakePort = makeSerialPort): Promise<void> {
  const log: string[] = [];
  const note = (text: string) => {
    if (text.trim()) log.push(text.trim());
  };
  const web = asWebPort(path, makePort);
  const transport = new Transport(web as unknown as ConstructorParameters<typeof Transport>[0]);
  transport.trace = () => {}; // It prints to the console even with tracing off.
  const loader = new ESPLoader({ transport, baudrate: FLASH_BAUD, terminal: { clean() {}, writeLine: note, write: note } });
  const tail = () => log.slice(-12).join('\n');
  const fail = (reason: BoardFlashFailure, error: unknown): never => {
    if (error instanceof BoardFlashError) throw error;
    note((error as Error).message ?? String(error));
    throw new BoardFlashError(reason, tail());
  };

  try {
    await loader.main().catch((error: unknown) => fail(loader.chip ? 'write' : 'noAnswer', error));
    if (loader.chip.CHIP_NAME !== 'ESP32') throw new BoardFlashError('wrongChip', loader.chip.CHIP_NAME);
    await loader
      .writeFlash({
        fileArray: [{ data: firmware, address: 0 }],
        flashMode: 'keep',
        flashFreq: 'keep',
        flashSize: 'keep',
        eraseAll: false,
        compress: true,
        reportProgress: (_file, written, total) => onProgress(total ? written / total : 0),
        // The board reads its flash back and both sums must match.
        calculateMD5Hash: (image) => createHash('md5').update(image).digest('hex'),
      })
      .catch((error: unknown) => fail('write', error));
    // Press and release the board's reset line, so it starts the new firmware.
    await web.setSignals({ dataTerminalReady: false, requestToSend: true });
    await wait(150);
    await web.setSignals({ dataTerminalReady: false, requestToSend: false });
  } finally {
    await Promise.race([transport.disconnect().catch(() => {}), wait(2_000)]);
    await web.close();
  }
}
