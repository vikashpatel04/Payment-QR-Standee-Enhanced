import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ui from '../ui.module.css';
import styles from './setup-guide.module.css';

/** Waveshare panels the Raspberry Pi display knows, by their driver name. */
const PI_PANELS = ['epd2in13_V4', 'epd2in13b_V4', 'epd4in2_V2', 'epd7in5_V2'] as const;

/** Panels with ready-made ESP32 firmware in every release (firmware/frame-generic environments). */
const ESP_PANELS = new Set(['waveshare-2in13-v4', 'waveshare-4in2', 'waveshare-7in5']);

/** Espressif's own flasher, which runs in Chrome or Edge. */
const WEB_FLASHER = 'https://espressif.github.io/esptool-js/';
const PI_IMAGER = 'https://www.raspberrypi.com/software/';

/** A command to copy and paste, with a Copy button. */
function CopyBox({ text }: { text: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // The text stays selectable for copying by hand.
    }
  };
  return (
    <div className={styles.copyBox}>
      <code className={styles.code}>{text}</code>
      <button type="button" className={ui.button} onClick={() => void copy()}>
        {t(copied ? 'app.boardSetup.copied' : 'app.boardSetup.copy')}
      </button>
    </div>
  );
}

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

/** From a new Raspberry Pi and an e-Paper HAT to a display waiting to pair. */
export function PiSetupGuide({ project, version, startOpen }: { project: string | null; version: string; startOpen: boolean }) {
  const { t } = useTranslation();
  const [user, setUser] = useState('pi');
  const [panel, setPanel] = useState<(typeof PI_PANELS)[number]>('epd2in13_V4');
  const [rotation, setRotation] = useState<0 | 90>(90);
  const folder = project ? `https://raw.githubusercontent.com/${project}/v${version}/clients/raspberry-pi` : null;
  const login = `ssh ${user.trim() || 'pi'}@counterpay.local`;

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
      <Step n={3} title={t('app.boardSetup.pi.loginTitle')}>
        <p className={ui.small}>{t('app.boardSetup.pi.login')}</p>
        <label className={ui.field} style={{ maxWidth: 220 }}>
          <span className={ui.label}>{t('app.boardSetup.pi.username')}</span>
          <input className={ui.input} value={user} onChange={(e) => setUser(e.target.value.replace(/[^\w.-]/g, ''))} />
        </label>
        <CopyBox text={login} />
        <p className={ui.small}>{t('app.boardSetup.pi.loginHint')}</p>
      </Step>
      <Step n={4} title={t('app.boardSetup.pi.installTitle')}>
        <div className={ui.row}>
          <label className={ui.field}>
            <span className={ui.label}>{t('app.boardSetup.pi.panel')}</span>
            <select className={ui.select} value={panel} onChange={(e) => setPanel(e.target.value as (typeof PI_PANELS)[number])}>
              {PI_PANELS.map((p) => (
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
        </div>
        {folder ? (
          <CopyBox text={`curl -fsSL ${folder}/install.sh | bash -s -- --from ${folder} --panel ${panel} --rotation ${rotation}`} />
        ) : (
          <p className={ui.small}>{t('app.boardSetup.noProject')}</p>
        )}
        <p className={ui.small}>{t('app.boardSetup.pi.installHint')}</p>
      </Step>
      <Step n={5} title={t('app.boardSetup.pi.pairTitle')}>
        <p className={ui.small}>{t('app.boardSetup.pi.pair')}</p>
      </Step>
    </Guide>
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

/** From a new ESP32 board and a Waveshare panel to a USB display: wiring, firmware, connect. */
export function EspSetupGuide({ project, version, profile, startOpen }: { project: string | null; version: string; profile: string; startOpen: boolean }) {
  const { t } = useTranslation();
  const file = `counterpay-esp32-${profile}.bin`;
  const download = project && ESP_PANELS.has(profile) ? `https://github.com/${project}/releases/download/v${version}/${file}` : null;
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
      <Step n={2} title={t('app.boardSetup.esp.downloadTitle')}>
        {download ? (
          <>
            <p className={ui.small}>{t('app.boardSetup.esp.download')}</p>
            <a className={ui.button} href={download} target="_blank" rel="noreferrer" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
              {t('app.boardSetup.esp.downloadButton', { file })}
            </a>
          </>
        ) : (
          <p className={ui.small}>{project ? t('app.boardSetup.esp.noFirmware') : t('app.boardSetup.noProject')}</p>
        )}
      </Step>
      <Step n={3} title={t('app.boardSetup.esp.flashTitle')}>
        <ul className={styles.list}>
          <li>{t('app.boardSetup.esp.flashOff')}</li>
          <li>
            {t('app.boardSetup.esp.flashOpen')}{' '}
            <a href={WEB_FLASHER} target="_blank" rel="noreferrer">
              {t('app.boardSetup.esp.flasher')}
            </a>
          </li>
          <li>{t('app.boardSetup.esp.flashConnect')}</li>
          <li>{t('app.boardSetup.esp.flashProgram')}</li>
          <li>{t('app.boardSetup.esp.flashBoot')}</li>
        </ul>
      </Step>
      <Step n={4} title={t('app.boardSetup.esp.connectTitle')}>
        <p className={ui.small}>{t('app.boardSetup.esp.connect')}</p>
      </Step>
    </Guide>
  );
}
