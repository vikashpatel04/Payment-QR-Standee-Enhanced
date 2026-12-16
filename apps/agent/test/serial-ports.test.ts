import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const HELLO = '{"t":"hello","fw":"pi-1.0.2","w":250,"h":122,"panel":"ok"}\n';

/** The PC's serial ports. A display says hello by itself only while `greets`, and always answers "who". */
const fake = vi.hoisted(() => ({
  ports: [] as Array<{ path: string; vendorId: string; serialNumber: string; display: boolean; greets: boolean }>,
  opened: [] as string[],
  written: [] as string[],
}));

vi.mock('serialport', () => ({
  SerialPort: class extends EventEmitter {
    isOpen = false;
    private readonly path: string;
    constructor(options: { path: string }) {
      super();
      this.path = options.path;
    }
    static async list() {
      return fake.ports.map(({ path, vendorId, serialNumber }) => ({ path, vendorId, serialNumber }));
    }
    private get port() {
      return fake.ports.find((p) => p.path === this.path);
    }
    open(done: (error: Error | null) => void) {
      fake.opened.push(this.path);
      this.isOpen = true;
      done(this.port ? null : new Error('gone'));
      if (this.port?.display && this.port.greets) setTimeout(() => this.emit('data', Buffer.from(HELLO)), 10);
    }
    write(data: Buffer) {
      fake.written.push(this.path);
      if (this.port?.display && data.toString().includes('"who"')) setTimeout(() => this.emit('data', Buffer.from(HELLO)), 10);
    }
    close(done: () => void) {
      this.isOpen = false;
      done();
    }
  },
}));

const pi = () => ({ path: 'COM4', vendorId: '0525', serialNumber: 'pi', display: true, greets: true });
const printer = () => ({ path: 'COM3', vendorId: '1a86', serialNumber: 'printer', display: false, greets: false });

describe('finding a USB display', () => {
  let serialPorts: typeof import('../src/main/serial-ports').serialPorts;

  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers();
    fake.ports = [printer(), pi()];
    fake.opened = [];
    fake.written = [];
    ({ serialPorts } = await import('../src/main/serial-ports'));
  });

  const detect = async () => {
    const found = serialPorts.detect();
    await vi.advanceTimersByTimeAsync(10_000);
    return found;
  };
  /** Connects as the driver does, then lets go of the port, as a changed setting does. */
  const useAndRelease = async () => {
    const link = await serialPorts.open('COM4');
    link.write('{"v":1,"t":"who"}\n');
    await vi.advanceTimersByTimeAsync(50);
    await link.close();
  };

  it('finds the display by its hello, without sending anything to other devices', async () => {
    expect(await detect()).toBe('COM4');
    expect(fake.opened).toEqual(['COM3', 'COM4']);
    expect(fake.written).toEqual([]);
  });

  it('goes straight back to a display it has just let go of, which has stopped saying hello', async () => {
    await useAndRelease();
    fake.ports[1]!.greets = false;
    fake.opened = [];
    expect(await detect()).toBe('COM4');
    expect(fake.opened).toEqual([]);
  });

  it('searches again if the display is no longer on the port it remembers', async () => {
    await useAndRelease();
    fake.ports = [printer(), { ...pi(), path: 'COM7' }];
    expect(await detect()).toBe('COM7');
  });

  it('does not trust the same port number with another device on it', async () => {
    await useAndRelease();
    fake.ports = [{ ...printer(), path: 'COM4' }];
    expect(await detect()).toBeNull();
    expect(fake.written).toEqual(['COM4']); // Only the earlier "who" to the real display.
  });

  it('trusts the remembered port only once, until the display answers there again', async () => {
    await useAndRelease();
    fake.ports[1]!.greets = false;
    expect(await detect()).toBe('COM4');
    expect(await detect()).toBeNull();
    await useAndRelease();
    expect(await detect()).toBe('COM4');
  });
});
