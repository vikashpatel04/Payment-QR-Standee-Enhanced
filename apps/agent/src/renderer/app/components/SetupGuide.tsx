import { type BoardFlashResult, PI_SETUP_STEPS, type PiLink, type PiSetupFailure, type PiSetupResult, type PiSetupStep, type SerialPortInfo } from '@shared/api';
import { PI_PANELS, type PiPanel } from '@shared/pi-panels';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../shared/api';
import ui from '../ui.module.css';
import styles from './setup-guide.module.css';

/** Panels with ready-made ESP32 firmware in every release (firmware/frame-generic environments). */
const ESP_PANELS = new Set(['waveshare-2in13-v4', 'waveshare-4in2', 'waveshare-7in5']);

const PI_IMAGER = 'https://www.raspberrypi.com/software/';

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className={styles.step}>
      <span className={styles.number} aria-hidden>
        {n}
      </span>
      <div className={styles.body}>
        <strong>{title}</strong>
        {children}
      </div>
    </li>
  );
}

/** A folded section that opens on demand (or by itself when `startOpen`). */
function Guide({ summary, startOpen, children }: { summary: string; startOpen: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details className={styles.guide} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={styles.summary}>{summary}</summary>
      {open && <ol className={styles.steps}>{children}</ol>}
    </details>
  );
}

const PASSWORD_HELP: PiSetupFailure[] = ['login', 'sudo'];

/** From a new Raspberry Pi and an e-Paper HAT to a working display: the app does everything after the SD card. */
export function PiSetupGuide({ startOpen, onBusy, onDone }: { startOpen: boolean; onBusy: (busy: boolean) => void; onDone: (link: PiLink) => void }) {
  const { t } = useTranslation();
  const [host, setHost] = useState('counterpay');
  const [user, setUser] = useState('pi');
  const [password, setPassword] = useState('');
  const [panel, setPanel] = useState<PiPanel>('epd2in13_V4');
  const [rotation, setRotation] = useState<0 | 90>(90);
  const [link, setLink] = useState<PiLink>('wifi');
  const [step, setStep] = useState<PiSetupStep | null>(null);
  const [failure, setFailure] = useState<Extract<PiSetupResult, { ok: false }> | null>(null);
  const busy = step !== null;

  useEffect(() => api.app.pi.onStep(setStep), []);

  const start = async () => {
    setFailure(null);
    setStep('connect');
    onBusy(true);
    const result = await api.app.pi.setUp({ host, user, password, panel, rotation, link });
    setStep(null);
    onBusy(false);
    if (result.ok) {
      setPassword('');
      onDone(result.link);
    } else {
      setFailure(result);
    }
  };

  return (
    <Guide summary={t('app.boardSetup.pi.summary')} startOpen={startOpen}>
      <Step n={1} title={t('app.boardSetup.pi.cardTitle')}>
        <p className={ui.small}>
          {t('app.boardSetup.pi.cardIntro')}{' '}
          <a href={PI_IMAGER} target="_blank" rel="noreferrer">
            {t('app.boardSetup.pi.imager')}
          </a>
        </p>
        <ul className={styles.list}>
          <li>{t('app.boardSetup.pi.cardOs')}</li>
          <li>{t('app.boardSetup.pi.cardHost')}</li>
          <li>{t('app.boardSetup.pi.cardUser')}</li>
          <li>{t('app.boardSetup.pi.cardWifi')}</li>
          <li>{t('app.boardSetup.pi.cardSsh')}</li>
        </ul>
      </Step>
      <Step n={2} title={t('app.boardSetup.pi.startTitle')}>
        <p className={ui.small}>{t('app.boardSetup.pi.start')}</p>
      </Step>
      <Step n={3} title={t('app.boardSetup.pi.setUpTitle')}>
        <form
          className={ui.stack}
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <fieldset className={styles.fields} disabled={busy}>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.pi.host')}</span>
              <input className={ui.input} value={host} spellCheck={false} onChange={(e) => setHost(e.target.value)} />
            </label>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.pi.username')}</span>
              <input className={ui.input} value={user} spellCheck={false} onChange={(e) => setUser(e.target.value)} />
            </label>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.pi.password')}</span>
              <input className={ui.input} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.pi.panel')}</span>
              <select className={ui.select} value={panel} onChange={(e) => setPanel(e.target.value as PiPanel)}>
                {(Object.keys(PI_PANELS) as PiPanel[]).map((p) => (
                  <option key={p} value={p}>
                    {t(`app.boardSetup.pi.panels.${p}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.pi.mounted')}</span>
              <select className={ui.select} value={rotation} onChange={(e) => setRotation(Number(e.target.value) as 0 | 90)}>
                <option value={90}>{t('app.boardSetup.pi.upright')}</option>
                <option value={0}>{t('app.boardSetup.pi.wide')}</option>
              </select>
            </label>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.pi.link')}</span>
              <select className={ui.select} value={link} onChange={(e) => setLink(e.target.value as PiLink)}>
                <option value="wifi">{t('app.boardSetup.pi.linkWifi')}</option>
                <option value="usb">{t('app.boardSetup.pi.linkUsb')}</option>
              </select>
            </label>
          </fieldset>
          {link === 'usb' && <p className={ui.small}>{t('app.boardSetup.pi.usbHint')}</p>}
          {busy ? (
            <Progress at={PI_SETUP_STEPS.indexOf(step)} of={PI_SETUP_STEPS.length} text={t(`app.boardSetup.pi.step.${step}`)} />
          ) : (
            <button type="submit" className={ui.primary} style={{ alignSelf: 'flex-start' }} disabled={!host.trim() || !user.trim() || !password}>
              {t(failure ? 'app.boardSetup.pi.again' : 'app.boardSetup.pi.setUp')}
            </button>
          )}
          {failure && (
            <div className={ui.bannerBad}>
              {t(`app.boardSetup.pi.error.${failure.reason}`)}
              {failure.log && !PASSWORD_HELP.includes(failure.reason) && (
                <details>
                  <summary>{t('app.boardSetup.details')}</summary>
                  <pre className={styles.log}>{failure.log}</pre>
                </details>
              )}
            </div>
          )}
          {!busy && !failure && <p className={ui.small}>{t('app.boardSetup.pi.passwordNote')}</p>}
        </form>
      </Step>
    </Guide>
  );
}

/** What is being done now, and roughly how far along it is. */
function Progress({ at, of, text }: { at: number; of: number; text: string }) {
  return (
    <div className={styles.progress} role="status">
      <div className={styles.track}>
        <div className={styles.fill} style={{ width: `${((at + 0.5) / of) * 100}%` }} />
      </div>
      <span className={ui.small}>{text}</span>
    </div>
  );
}

const WIRES: Array<[string, string]> = [
  ['VCC', '3V3'],
  ['GND', 'GND'],
  ['DIN', 'GPIO 23'],
  ['CLK', 'GPIO 18'],
  ['CS', 'GPIO 5'],
  ['DC', 'GPIO 17'],
  ['RST', 'GPIO 16'],
  ['BUSY', 'GPIO 4'],
];

/** From a new ESP32 board and a Waveshare panel to a USB display: wire it, plug it in, press one button. */
export function EspSetupGuide({ project, version, displayId, profile, startOpen }: { project: string | null; version: string; displayId: string; profile: string; startOpen: boolean }) {
  const { t } = useTranslation();
  const docs = project ? `https://github.com/${project}/blob/v${version}/docs/HARDWARE.md` : null;

  return (
    <Guide summary={t('app.boardSetup.esp.summary')} startOpen={startOpen}>
      <Step n={1} title={t('app.boardSetup.esp.wireTitle')}>
        <p className={ui.small}>{t('app.boardSetup.esp.wire')}</p>
        <table className={styles.wires}>
          <thead>
            <tr>
              <th>{t('app.boardSetup.esp.panelPin')}</th>
              <th>{t('app.boardSetup.esp.boardPin')}</th>
            </tr>
          </thead>
          <tbody>
            {WIRES.map(([pin, to]) => (
              <tr key={pin}>
                <td>{pin}</td>
                <td>{to}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={ui.small}>
          {t('app.boardSetup.esp.wireHint')}{' '}
          {docs && (
            <a href={docs} target="_blank" rel="noreferrer">
              {t('app.boardSetup.esp.moreWiring')}
            </a>
          )}
        </p>
      </Step>
      <Step n={2} title={t('app.boardSetup.esp.setUpTitle')}>
        {ESP_PANELS.has(profile) ? <FlashBoard displayId={displayId} /> : <p className={ui.small}>{t('app.boardSetup.esp.noFirmware')}</p>}
      </Step>
    </Guide>
  );
}

/** Finds the board on USB and writes the firmware to it. */
function FlashBoard({ displayId }: { displayId: string }) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<SerialPortInfo[]>([]);
  const [picked, setPicked] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<BoardFlashResult | null>(null);
  const busy = progress !== null;
  const port = boards.find((b) => b.path === picked)?.path ?? boards[0]?.path;

  useEffect(() => api.app.board.onProgress(setProgress), []);
  useEffect(() => {
    if (busy) return;
    const look = () => void api.app.listSerialPorts().then((ports) => setBoards(ports.filter((p) => p.board)));
    look();
    const timer = setInterval(look, 2_000);
    return () => clearInterval(timer);
  }, [busy]);

  const start = async () => {
    if (!port) return;
    setResult(null);
    setProgress(0);
    setResult(await api.app.board.flash(displayId, port));
    setProgress(null);
  };

  if (busy) {
    return <Progress at={progress * 10 - 0.5} of={10} text={t(progress > 0 ? 'app.boardSetup.esp.writing' : 'app.boardSetup.esp.connecting')} />;
  }
  if (result?.ok) return <p className={ui.small}>{t('app.boardSetup.esp.done')}</p>;
  return (
    <>
      {boards.length === 0 ? (
        <p className={ui.small}>{t('app.boardSetup.esp.plug')}</p>
      ) : (
        <>
          <p className={ui.small}>{t('app.boardSetup.esp.replace')}</p>
          <div className={ui.row} style={{ alignItems: 'flex-end' }}>
            <label className={ui.field}>
              <span className={ui.label}>{t('app.boardSetup.esp.board')}</span>
              <select className={ui.select} value={port} onChange={(e) => setPicked(e.target.value)}>
                {boards.map((b) => (
                  <option key={b.path} value={b.path}>
                    {b.label.includes(b.path) ? b.label : `${b.label} (${b.path})`}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={ui.primary} onClick={() => void start()}>
              {t(result ? 'app.boardSetup.pi.again' : 'app.boardSetup.esp.setUp')}
            </button>
          </div>
        </>
      )}
      {result && (
        <div className={ui.bannerBad}>
          {t(`app.boardSetup.esp.error.${result.reason}`)}
          {result.log && (
            <details>
              <summary>{t('app.boardSetup.details')}</summary>
              <pre className={styles.log}>{result.log}</pre>
            </details>
          )}
        </div>
      )}
    </>
  );
}
