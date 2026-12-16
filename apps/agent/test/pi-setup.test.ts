import { generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { type Connection, Server } from 'ssh2';
import type { PiSetupRequest, PiSetupStep } from '../src/shared/api';
import { piHost, PiSetupError, setUpPi } from '../src/main/pi-setup';

const PASSWORD = "s3cret'pass";

const hostKey = () => generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();

/** A Raspberry Pi as far as SSH goes: signs in with a password and answers the scripts it is sent. */
class FakePi {
  readonly scripts: string[] = [];
  readonly uploads: Record<string, string> = {};
  bootId = 'boot-1';
  needsRestart = false;
  sudoWorks = true;
  installExit = 0;
  dropDuringInstall = false;
  code: string | null = '482913';
  port = 0;
  private key = hostKey();
  private server!: Server;
  private readonly open = new Set<Connection>();

  async listen(): Promise<void> {
    this.server = new Server({ hostKeys: [this.key] }, (client) => {
      this.open.add(client);
      client.on('error', () => {});
      client.on('close', () => this.open.delete(client));
      client.on('authentication', (ctx) => (ctx.method === 'password' && ctx.username === 'owner' && ctx.password === PASSWORD ? ctx.accept() : ctx.reject(['password'])));
      client.on('session', (accept) =>
        accept().on('exec', (acceptExec, _reject, info) => {
          const stream = acceptExec();
          this.scripts.push(info.command);
          let input = '';
          stream.on('data', (chunk: Buffer) => (input += chunk.toString('utf8')));
          stream.on('end', () => {
            const { output, exit } = this.answer(info.command, input);
            if (exit === null) return void client.end();
            stream.write(output);
            stream.exit(exit);
            stream.end();
          });
        }),
      );
    });
    await new Promise<void>((resolve) => this.server.listen(this.port, '127.0.0.1', resolve));
    this.port = (this.server.address() as { port: number }).port;
  }

  async close(): Promise<void> {
    for (const client of this.open) client.end();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private answer(script: string, input: string): { output: string; exit: number | null } {
    const upload = /cat > "\$D\/([\w.-]+)"/.exec(script);
    if (upload) {
      this.uploads[upload[1]!] = input;
      return { output: '', exit: 0 };
    }
    if (script.includes('sudo ')) expect(input).toBe(`${PASSWORD}\n`);
    if (script.includes('sudo true')) return { output: '', exit: this.sudoWorks ? 0 : 1 };
    if (script.includes('install.sh')) {
      if (this.dropDuringInstall) return { output: '', exit: null };
      const log = '== 1/5 System packages\n== 2/5 SPI\n== 3/5 Driver\n== 4/5 Counter Pay display\n== 5/5 Start at boot\n';
      return { output: log + (this.needsRestart ? 'Restart the Pi now (sudo reboot).\n' : 'Done.\n'), exit: this.installExit };
    }
    if (script.includes('boot_id')) return { output: `${this.bootId}\n`, exit: 0 };
    if (script.includes('systemctl reboot')) {
      this.bootId = 'boot-2';
      return { output: '', exit: null };
    }
    if (script.includes('--reset')) {
      this.code = '735104';
      return { output: '', exit: 0 };
    }
    if (script.includes('journalctl')) {
      const code = this.code ? `10:00:00 pairing code: ${this.code}\n` : '';
      return { output: `${code}10:00:01 Counter Pay display abc123 (epd2in13_V4) ready\n`, exit: 0 };
    }
    return { output: '', exit: 0 };
  }
}

const request = (over: Partial<PiSetupRequest> = {}): PiSetupRequest => ({
  host: '127.0.0.1',
  user: 'owner',
  password: PASSWORD,
  panel: 'epd2in13_V4',
  rotation: 90,
  link: 'wifi',
  ...over,
});

describe('setting up a Raspberry Pi', () => {
  let pi: FakePi;
  const steps: PiSetupStep[] = [];
  const run = (over: Partial<PiSetupRequest> = {}, knows = false) => {
    steps.length = 0;
    return setUpPi(request(over), {
      files: { 'install.sh': 'echo one\r\necho two\r\n' },
      onStep: (step) => steps.push(step),
      knows: () => knows,
      port: pi.port,
      restartMs: 5_000,
      retryMs: 50,
    });
  };
  const start = async (over: Partial<FakePi> = {}) => {
    pi = Object.assign(new FakePi(), over);
    await pi.listen();
  };
  afterEach(() => pi.close());

  it('installs the display and brings back its pairing code', async () => {
    await start();
    expect(await run()).toEqual({ host: '127.0.0.1', id: 'abc123', code: '482913' });
    expect(steps).toEqual(['connect', 'packages', 'panel', 'program', 'pair']);
    expect(pi.uploads['install.sh']).toBe('echo one\necho two\n');
    expect(pi.scripts.find((s) => s.includes('install.sh" --panel'))).toContain('--panel epd2in13_V4 --rotation 90 <');
  });

  it('never puts the password in a command or a file', async () => {
    await start();
    await run();
    expect([...pi.scripts, ...Object.values(pi.uploads)].join('\n')).not.toContain('s3cret');
  });

  it('restarts the Pi when the installer asks, and carries on once it is back', async () => {
    await start({ needsRestart: true });
    expect((await run({ link: 'usb' })).code).toBe('482913');
    expect(steps).toEqual(['connect', 'packages', 'panel', 'program', 'restart', 'pair']);
    expect(pi.scripts.some((s) => s.includes('--rotation 90 --usb <'))).toBe(true);
  });

  it('takes over a Pi paired with another PC, but keeps its own pairing', async () => {
    await start({ code: null });
    expect((await run({}, true)).code).toBeNull();
    expect(pi.scripts.some((s) => s.includes('--reset'))).toBe(false);
    expect((await run({}, false)).code).toBe('735104');
  });

  it('says what went wrong', async () => {
    await start();
    await expect(run({ password: 'wrong' })).rejects.toMatchObject({ reason: 'login' });
    await expect(run({ host: 'not a name' })).rejects.toMatchObject({ reason: 'address' });
    await expect(run({ user: 'a; reboot' })).rejects.toMatchObject({ reason: 'address' });
    pi.sudoWorks = false;
    await expect(run()).rejects.toMatchObject({ reason: 'sudo' });
    Object.assign(pi, { sudoWorks: true, installExit: 1 });
    const failed = await run().catch((error: PiSetupError) => error);
    expect(failed).toMatchObject({ reason: 'install' });
    expect((failed as PiSetupError).log).toContain('5/5 Start at boot');
    Object.assign(pi, { installExit: 0, dropDuringInstall: true });
    await expect(run()).rejects.toMatchObject({ reason: 'lost' });
  });
});

describe('the name of the Pi', () => {
  it('finds a bare name on the local network', () => {
    expect(piHost('counterpay')).toBe('counterpay.local');
    expect(piHost(' pi@CounterPay.local ')).toBe('counterpay.local');
    expect(piHost('192.168.1.20')).toBe('192.168.1.20');
    expect(piHost('')).toBeNull();
    expect(piHost('pi; rm')).toBeNull();
  });
});
