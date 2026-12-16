import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { flashBoard, type NodePort } from '../src/main/board-flash';

const END = 0xc0;
const ESC = 0xdb;

const slip = (data: Buffer) => {
  const out = [END];
  for (const byte of data) {
    if (byte === END) out.push(ESC, 0xdc);
    else if (byte === ESC) out.push(ESC, 0xdd);
    else out.push(byte);
  }
  return Buffer.from([...out, END]);
};

type Done = ((error?: Error | null) => void) | undefined;

/**
 * An ESP32 dev board: the usual two-transistor reset circuit on DTR/RTS, the chip's serial
 * loader, and the flashing helper esptool uploads to it. It only answers while in its loader.
 */
class FakeBoard {
  mode: 'run' | 'loader' = 'run';
  starts = 0;
  flash: Buffer | null = null;
  magic = 0x00f01d83;
  /** A board whose reset circuit doesn't work: it never enters its loader by itself. */
  needsButton = false;
  corrupt = false;
  baud = 0;
  private helper = false;
  private enabled = true;
  private compressed: Buffer[] = [];

  readonly port = () => {
    const board = this;
    const events = new EventEmitter();
    let packet: number[] | null = null;
    let escaped = false;
    const say = (data: Buffer) => setImmediate(() => events.emit('data', slip(data)));
    const port = Object.assign(events, {
      isOpen: false,
      open(done: Done) {
        port.isOpen = true;
        setImmediate(() => done?.(null));
      },
      close(done: Done) {
        port.isOpen = false;
        setImmediate(() => {
          events.emit('close');
          done?.(null);
        });
      },
      drain: (done: Done) => setImmediate(() => done?.(null)),
      update(options: { baudRate: number }, done: Done) {
        board.baud = options.baudRate;
        setImmediate(() => done?.(null));
      },
      set({ dtr, rts }: { dtr: boolean; rts: boolean }, done: Done) {
        const enabled = !(rts && !dtr);
        if (enabled && !board.enabled) {
          board.mode = dtr && !rts && !board.needsButton ? 'loader' : 'run';
          board.helper = false;
          if (board.mode === 'run') board.starts += 1;
        }
        board.enabled = enabled;
        setImmediate(() => done?.(null));
      },
      write(data: Buffer, _encoding: undefined, done: Done) {
        for (const byte of data) {
          if (byte === END) {
            if (packet?.length) board.answer(Buffer.from(packet), say);
            packet = [];
          } else if (escaped) {
            packet?.push(byte === 0xdc ? END : ESC);
            escaped = false;
          } else if (byte === ESC) escaped = true;
          else packet?.push(byte);
        }
        setImmediate(() => done?.(null));
        return true;
      },
    });
    return port as unknown as NodePort;
  };

  private answer(packet: Buffer, say: (data: Buffer) => void): void {
    if (this.mode !== 'loader' || !this.enabled) return;
    const op = packet[1]!;
    const body = packet.subarray(8);
    const reply = (value = 0, data: Buffer = Buffer.alloc(0), status = [0, 0], as = op) => {
      const tail = Buffer.from(this.helper ? status : [...status, 0, 0]);
      const head = Buffer.alloc(8);
      head[0] = 1;
      head[1] = as;
      head.writeUInt16LE(data.length + tail.length, 2);
      head.writeUInt32LE(value >>> 0, 4);
      say(Buffer.concat([head, data, tail]));
    };
    switch (op) {
      case 0x08:
        for (let i = 0; i < 8; i += 1) reply(0x20120707);
        return;
      case 0x14: // The original ESP32 doesn't know this question.
        return reply(0, undefined, [1, 5], 0xff);
      case 0x0a: {
        const address = body.readUInt32LE(0);
        return reply(address === 0x40001000 ? this.magic : address === 0x3ff40014 ? 347 : address === 0x3ff42080 ? 0x164020 : 0);
      }
      case 0x06:
        reply();
        this.helper = true;
        return say(Buffer.from('OHAI'));
      case 0x10:
        this.compressed = [];
        expect(body.readUInt32LE(12)).toBe(0);
        return reply();
      case 0x11: {
        const data = body.subarray(16);
        expect(data.length).toBe(body.readUInt32LE(0));
        expect(data.reduce((sum, byte) => sum ^ byte, 0xef)).toBe(packet.readUInt32LE(4));
        this.compressed.push(Buffer.from(data));
        return reply();
      }
      case 0x12:
        this.flash = inflateSync(Buffer.concat(this.compressed));
        if (this.corrupt) this.flash[100]! ^= 1;
        return reply();
      case 0x13:
        return reply(0, createHash('md5').update(this.flash!).digest());
      default:
        return reply();
    }
  }
}

/** Doesn't compress, so it takes several blocks, and has every byte value in it. */
const firmware = () => Buffer.concat(Array.from({ length: 3000 }, (_, i) => createHash('sha256').update(String(i)).digest()));

describe('writing the firmware to an ESP32', () => {
  it('writes every byte, checks it, and starts the new firmware', async () => {
    const board = new FakeBoard();
    const image = firmware();
    const progress: number[] = [];
    await flashBoard('COM9', image, (done) => progress.push(done), board.port);
    expect(board.flash!.equals(image)).toBe(true);
    expect(board.baud).toBe(460800);
    expect(board.mode).toBe('run');
    expect(board.starts).toBe(1);
    expect(progress.at(-1)).toBe(1);
    expect(progress.length).toBeGreaterThan(3);
  }, 20_000);

  it('notices when the board did not keep what was written', async () => {
    const board = Object.assign(new FakeBoard(), { corrupt: true });
    await expect(flashBoard('COM9', firmware(), () => {}, board.port)).rejects.toMatchObject({ reason: 'write' });
  }, 20_000);

  it('refuses another kind of chip before writing anything', async () => {
    const board = Object.assign(new FakeBoard(), { magic: 0xfff0c101 });
    await expect(flashBoard('COM9', firmware(), () => {}, board.port)).rejects.toMatchObject({ reason: 'wrongChip' });
    expect(board.flash).toBeNull();
  }, 20_000);

  it('says when the board never answers', async () => {
    const board = Object.assign(new FakeBoard(), { needsButton: true });
    await expect(flashBoard('COM9', firmware(), () => {}, board.port)).rejects.toMatchObject({ reason: 'noAnswer' });
  }, 40_000);
});
