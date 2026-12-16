import QRCode from 'qrcode';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ui from '../ui.module.css';
import styles from './phone-pairing.module.css';

/** Quiet zone around the code, in modules. */
const QUIET = 3;

function ScanCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y++) {
      for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
    }
    return { path: d, size: modules.size + QUIET * 2 };
  }, [text]);
  return (
    <svg className={styles.code} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

/** Connects a phone or tablet: it scans this code, which opens the display page and pairs it. No typing. */
export function PhonePairing({ urls, code, paired }: { urls: string[]; code: string; paired: number }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(0);
  const url = urls[chosen % Math.max(1, urls.length)];
  if (!url) return <div className={ui.small}>{t('app.displays.noNetwork')}</div>;

  return (
    <div className={styles.pairing}>
      <ScanCode text={`${url}/#code=${code}`} label={t('app.phone.codeLabel')} />
      <div className={styles.steps}>
        <strong className={styles.title}>{t('app.phone.title')}</strong>
        <span className={ui.small}>{t('app.phone.sameWifi')}</span>
        <span className={ui.small}>{t('app.phone.full')}</span>
        {paired > 0 && <span className={styles.paired}>✓ {t('app.displays.paired', { count: paired })}</span>}
        <details className={styles.more}>
          <summary>{t('app.phone.trouble')}</summary>
          <div className={ui.stack} style={{ gap: 6 }}>
            <span className={ui.small}>
              {t('app.phone.byHand')} <span className={ui.mono}>{url}</span> · <span className={ui.mono}>{code}</span>
            </span>
            <span className={ui.small}>{t('app.phone.firewall')}</span>
            {urls.length > 1 && (
              <button type="button" className={ui.ghost} style={{ alignSelf: 'flex-start' }} onClick={() => setChosen((n) => n + 1)}>
                {t('app.phone.otherAddress')}
              </button>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}
