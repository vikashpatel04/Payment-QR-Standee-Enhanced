import { Client } from 'ssh2';
import type { PiSetupFailure, PiSetupRequest, PiSetupStep } from '../shared/api';
import { isPiPanel } from '../shared/pi-panels';

/**
 * "Set up my Pi": signs in to a Raspberry Pi over SSH with the name and password its owner chose,
 * runs clients/raspberry-pi/install.sh there, and restarts it when that is needed.
 *
 * The password is used for this one sign-in and for the Pi's `sudo`. It is never logged or saved,
 * and on the Pi it travels only through standard input and the environment of the installer, never
 * on a command line or in a file.
 */

export class PiSetupError extends Error {
  constructor(
    readonly reason: PiSetupFailure,
    /** The end of the installer's own output, when it helps. */
    readonly log?: string,
  ) {
    super(`Pi setup: ${reason}`);
  }
}

/** The display program's answer once it runs: its id, and its pairing code unless it is already paired. */
export interface PiReady {
  host: string;
  id: string;
  code: string | null;
}

export interface PiSetupOptions {
  /** The content of each of PI_FILES, by name. */
  files: Record<string, string>;
  onStep: (step: PiSetupStep) => void;
  /** Whether this PC already holds the pairing of the display with this id. */
  knows: (id: string) => boolean;
  port?: number;
  /** How long to wait for the Pi to come back after a restart, and how often to try. */
  restartMs?: number;
  retryMs?: number;
}

const CONNECT_MS = 15_000;
const INSTALL_MS = 40 * 60_000; // A first-generation Pi Zero on slow Wi-Fi takes its time.
const COMMAND_MS = 120_000;

/** "counterpay" → counterpay.local; addresses and full names stay as they are. "user@name" loses its user. */
export function piHost(text: string): string | null {
  const name = text.trim().replace(/^[^@\s]*@/, '').toLowerCase();
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(name)) return null;
  return name.includes('.') ? name : `${name}.local`;
}

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

const FOLDER = 'D="$HOME/.cache/counterpay-setup"';

/** Reads the password from the first line of input and gives it to every `sudo` from here on. */
const WITH_SUDO = `${FOLDER}
IFS= read -r COUNTERPAY_PASS
export COUNTERPAY_PASS SUDO_ASKPASS="$D/askpass.sh"
sudo() { command sudo -A "$@"; }
export -f sudo`;

const ASKPASS = `#!/bin/sh
printf '%s\\n' "$COUNTERPAY_PASS"
`;

/** Waits until the display program runs, then prints the lines that carry its id and its code. */
const WAIT_READY = `${WITH_SUDO}
for _ in $(seq 90); do
  run="$(systemctl show -p InvocationID --value counterpay-display)"
  if [ -n "$run" ]; then
    lines="$(sudo journalctl -o cat "_SYSTEMD_INVOCATION_ID=$run" 2>/dev/null | grep -E 'pairing code: [0-9]{6}$|Counter Pay display [^ ]+ .*ready$' || true)"
    case "$lines" in *ready*) printf '%s\\n' "$lines"; exit 0 ;; esac
  fi
  sleep 1
done
exit 1`;

const FORGET_PC = `${WITH_SUDO}
python3 "$HOME/.local/share/counterpay-display/counterpay_display.py" --reset && sudo systemctl restart counterpay-display`;

/** One SSH connection. Everything pending fails with `lost` when it drops. */
class PiConnection {
  private lost = false;
  private readonly onLost = new Set<() => void>();

  private constructor(
    private readonly client: Client,
    readonly hostKey: Buffer,
  ) {
    client.on('error', () => {});
    client.on('close', () => {
      this.lost = true;
      for (const tell of this.onLost) tell();
    });
  }

  static open(target: { host: string; port: number; user: string; password: string }, knownKey?: Buffer): Promise<PiConnection> {
    return new Promise((resolve, reject) => {
      const client = new Client();
      let hostKey = Buffer.alloc(0);
      const fail = (error: Error & { level?: string; code?: string }) => {
        client.end();
        const reason: PiSetupFailure =
          error.level === 'client-authentication' ? 'login' : error.code === 'ECONNREFUSED' ? 'noSsh' : 'unreachable';
        reject(new PiSetupError(reason));
      };
      client.once('error', fail);
      // Raspberry Pi OS may ask for the password as a question instead.
      client.on('keyboard-interactive', (_name, _instructions, _lang, prompts, finish) => finish(prompts.map(() => target.password)));
      client.once('ready', () => {
        client.removeListener('error', fail);
        resolve(new PiConnection(client, hostKey));
      });
      client.connect({
        host: target.host,
        port: target.port,
        username: target.user,
        password: target.password,
        tryKeyboard: true,
        readyTimeout: CONNECT_MS,
        keepaliveInterval: 10_000,
        keepaliveCountMax: 6,
        hostVerifier: (key: Buffer) => {
          hostKey = Buffer.from(key);
          // After a restart it must be the same Pi before it gets the password again.
          return !knownKey || knownKey.equals(hostKey);
        },
      });
    });
  }

  run(script: string, options: { input?: string; timeoutMs?: number; onOutput?: (text: string) => void } = {}): Promise<{ code: number; output: string }> {
    return new Promise((resolve, reject) => {
      if (this.lost) return reject(new PiSetupError('lost'));
      const settle = (act: () => void) => {
        clearTimeout(timer);
        this.onLost.delete(drop);
        act();
      };
      const drop = () => settle(() => reject(new PiSetupError('lost')));
      const timer = setTimeout(drop, options.timeoutMs ?? COMMAND_MS);
      this.onLost.add(drop);
      this.client.exec(`bash -c ${quote(script)}`, (error, stream) => {
        if (error) return drop();
        let output = '';
        let code: number | null = null;
        const take = (data: Buffer) => {
          const text = data.toString('utf8');
          output = (output + text).slice(-64_000);
          options.onOutput?.(text);
        };
        stream.on('data', take);
        stream.stderr.on('data', take);
        stream.on('exit', (value: number | null) => (code = value));
        stream.on('close', () => (code === null ? drop() : settle(() => resolve({ code: code!, output }))));
        stream.on('error', () => {});
        stream.end(options.input ?? '');
      });
    });
  }

  close(): void {
    this.client.end();
  }
}

const INSTALLER_STEPS: Array<[marker: string, step: PiSetupStep]> = [
  ['== 1/5', 'packages'],
  ['== 2/5', 'panel'],
  ['== 4/5', 'program'],
];

/** Installs or updates the display on a Pi and returns once its program runs. Safe to run again after a failure. */
export async function setUpPi(request: PiSetupRequest, options: PiSetupOptions): Promise<PiReady> {
  const host = piHost(request.host);
  const user = request.user.trim();
  if (!host || !/^[a-z_][a-z0-9_.-]*$/i.test(user)) throw new PiSetupError('address');
  if (!isPiPanel(request.panel)) throw new PiSetupError('install', `Unknown panel ${String(request.panel)}`);
  const target = { host, port: options.port ?? 22, user, password: request.password };
  const password = `${request.password}\n`;

  options.onStep('connect');
  let pi = await PiConnection.open(target);
  try {
    for (const [name, content] of Object.entries({ ...options.files, 'askpass.sh': ASKPASS })) {
      const { code, output } = await pi.run(`${FOLDER}\nmkdir -p "$D" && cat > "$D/${name}" && chmod 700 "$D/${name}"`, { input: content.replaceAll('\r\n', '\n') });
      if (code !== 0) throw new PiSetupError('install', lastLines(output));
    }
    if ((await pi.run(`${WITH_SUDO}\nsudo true`, { input: password })).code !== 0) throw new PiSetupError('sudo');

    let seen = '';
    let reached = -1;
    const rotation = request.rotation === 90 ? 90 : 0;
    const install = await pi.run(
      `${WITH_SUDO}\nbash "$D/install.sh" --panel ${request.panel} --rotation ${rotation}${request.link === 'usb' ? ' --usb' : ''} < /dev/null`,
      {
        input: password,
        timeoutMs: INSTALL_MS,
        onOutput: (text) => {
          seen = (seen + text).slice(-4_000);
          INSTALLER_STEPS.forEach(([marker, step], i) => {
            if (i > reached && seen.includes(marker)) {
              reached = i;
              options.onStep(step);
            }
          });
        },
      },
    );
    if (install.code !== 0) throw new PiSetupError('install', lastLines(install.output));

    if (install.output.includes('Restart the Pi now')) {
      options.onStep('restart');
      pi = await restart(pi, target, password, options);
    }

    options.onStep('pair');
    let ready = await waitReady(pi, password);
    if (request.link === 'wifi' && !ready.code && !options.knows(ready.id)) {
      // Paired with some other PC. Whoever can sign in to the Pi may take it over.
      await pi.run(FORGET_PC, { input: password });
      ready = await waitReady(pi, password);
    }
    await pi.run(`${FOLDER}\nrm -rf "$D"`).catch(() => {});
    return { host, ...ready };
  } finally {
    pi.close();
  }
}

async function waitReady(pi: PiConnection, password: string): Promise<{ id: string; code: string | null }> {
  const { code, output } = await pi.run(WAIT_READY, { input: password, timeoutMs: 150_000 });
  const id = /Counter Pay display (\S+) .*ready/.exec(output)?.[1];
  if (code !== 0 || !id) throw new PiSetupError('install', lastLines(output));
  return { id, code: [...output.matchAll(/pairing code: (\d{6})/g)].at(-1)?.[1] ?? null };
}

async function restart(
  pi: PiConnection,
  target: { host: string; port: number; user: string; password: string },
  password: string,
  options: PiSetupOptions,
): Promise<PiConnection> {
  const bootId = async (on: PiConnection) => (await on.run('cat /proc/sys/kernel/random/boot_id')).output.trim();
  const before = await bootId(pi);
  // It may go down before it answers.
  await pi.run(`${WITH_SUDO}\nsudo systemctl reboot`, { input: password, timeoutMs: 10_000 }).catch(() => {});
  pi.close();

  const until = Date.now() + (options.restartMs ?? 5 * 60_000);
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, options.retryMs ?? 4_000));
    let again: PiConnection | null = null;
    try {
      // While it starts, a Pi refuses connections and even right passwords: keep trying.
      again = await PiConnection.open(target, pi.hostKey);
      if ((await bootId(again)) !== before) return again;
    } catch {
      // Not back yet.
    }
    again?.close();
  }
  throw new PiSetupError('restart');
}

const lastLines = (text: string) => text.trim().split('\n').slice(-14).join('\n');
