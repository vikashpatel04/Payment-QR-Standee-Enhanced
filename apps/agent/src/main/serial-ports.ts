import type { SerialLink, SerialPorts } from '@counterpay/drivers';
import { SerialPort } from 'serialport';

/** Must match CP_BAUD in firmware/frame-generic/platformio.ini. */
export const SERIAL_BAUD = 460800;

/**
 * USB-serial bridges dev boards use: CH340, CP210x, FTDI, Espressif native USB, and a Raspberry Pi
 * acting as a USB serial gadget (Linux gadget ids). Receipt printers use some of these too.
 */
const USB_SERIAL_VENDORS = new Set(['1a86', '10c4', '0403', '303a', '0525', '1d6b']);

/** The ones an ESP32 board can have: not the Raspberry Pi's. */
const BOARD_VENDORS = new Set(['1a86', '10c4', '0403', '303a']);

const PROBE_MS = 3_500;

export interface PortInfo {
  path: string;
  label: string;
  usbSerial: boolean;
  /** Could be an ESP32 board waiting for its firmware. */
  board: boolean;
}

/**
 * The port a Counter Pay display last answered on, and the USB device that was there. A display
 * says hello only until a PC answers it, so one this app has just let go of (a changed setting)
 * stays quiet for a while; going straight back to its port saves the wait.
 */
let known: { path: string; device: string } | null = null;

type ListedPort = Awaited<ReturnType<typeof SerialPort.list>>[number];

function device(port: ListedPort): string {
  return [port.vendorId, port.productId, port.serialNumber, port.pnpId].join('|');
}

async function remember(path: string): Promise<void> {
  const port = (await SerialPort.list()).find((p) => p.path === path);
  known = port ? { path, device: device(port) } : null;
}

export async function listPorts(): Promise<PortInfo[]> {
  const ports = await SerialPort.list();
  return ports.map((p) => ({
    path: p.path,
    label: (p as { friendlyName?: string }).friendlyName ?? p.manufacturer ?? p.path,
    usbSerial: USB_SERIAL_VENDORS.has((p.vendorId ?? '').toLowerCase()),
    board: BOARD_VENDORS.has((p.vendorId ?? '').toLowerCase()),
  }));
}

/** Ports lent to something else (writing firmware), which a display must not open meanwhile. */
const lent = new Set<string>();
const inUse = new Map<string, SerialPort>();

/** Lets go of a port and stays off it until the returned function is called. */
export async function lendPort(path: string): Promise<() => void> {
  lent.add(path);
  const port = inUse.get(path);
  if (port) await closePort(port);
  return () => lent.delete(path);
}

function openPort(path: string): Promise<SerialPort> {
  if (lent.has(path)) return Promise.reject(new Error(`${path} is being used to set up a board`));
  return new Promise((resolve, reject) => {
    const port = new SerialPort({ path, baudRate: SERIAL_BAUD, autoOpen: false });
    port.open((error) => (error ? reject(error) : resolve(port)));
  });
}

function closePort(port: SerialPort): Promise<void> {
  return new Promise((resolve) => (port.isOpen ? port.close(() => resolve()) : resolve()));
}

/** Calls back once, when a Counter Pay display says hello on an open port. */
function onHello(port: SerialPort, callback: () => void): void {
  let text = '';
  const listen = (chunk: Buffer) => {
    text = (text + chunk.toString('latin1')).slice(-2048);
    if (!/"t"\s*:\s*"hello"/.test(text)) return;
    port.off('data', listen);
    callback();
  };
  port.on('data', listen);
}

/**
 * Listens on a port for a Counter Pay board's hello. Never writes, so a receipt printer
 * or scanner on the same kind of USB chip is left alone. The firmware says hello every
 * 2 s until a PC answers.
 */
async function probe(path: string): Promise<boolean> {
  let port: SerialPort;
  try {
    port = await openPort(path);
  } catch {
    return false; // In use by another program, or gone.
  }
  const found = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), PROBE_MS);
    onHello(port, () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
  await closePort(port);
  return found;
}

function wrap(port: SerialPort): SerialLink {
  return {
    write: (data) => {
      port.write(typeof data === 'string' ? Buffer.from(data, 'latin1') : Buffer.from(data));
    },
    onData: (handler) => {
      port.on('data', (chunk: Buffer) => handler(new Uint8Array(chunk)));
    },
    onClose: (handler) => {
      port.on('close', () => handler());
    },
    close: () => closePort(port),
  };
}

export const serialPorts: SerialPorts = {
  async detect() {
    const last = known;
    // Trusted once: if nothing answers there, the next try searches every port again.
    known = null;
    if (last && (await SerialPort.list()).some((p) => p.path === last.path && device(p) === last.device)) return last.path;
    for (const candidate of (await listPorts()).filter((p) => p.usbSerial)) {
      if (await probe(candidate.path)) return candidate.path;
    }
    return null;
  },
  async open(path) {
    const port = await openPort(path);
    inUse.set(path, port);
    port.once('close', () => {
      if (inUse.get(path) === port) inUse.delete(path);
    });
    onHello(port, () => void remember(path).catch(() => {}));
    return wrap(port);
  },
};
