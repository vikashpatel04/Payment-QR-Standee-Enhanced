import { useEffect, useState } from 'react';
import { keepAwake, keepAwakeFromTap } from './awake';
import styles from './ScreenBar.module.css';

const HIDDEN_KEY = 'counterpay.display.screenBarHidden';

/** Opened from the Home Screen, the page already has the whole screen. */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/** iPhones have no full screen for web pages, only for pages opened from the Home Screen. */
export const canGoFullscreen = (): boolean => Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);

function wasHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * On a phone, tablet or old laptop: keeps the screen on, and offers the whole screen without the
 * browser's bars. Never shown over a QR (`quiet`), so a customer only ever sees the payment.
 */
export function ScreenBar({ quiet }: { quiet: boolean }) {
  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));
  const [hidden, setHidden] = useState(wasHidden);

  useEffect(() => keepAwake(), []);
  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('pointerup', keepAwakeFromTap);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('pointerup', keepAwakeFromTap);
    };
  }, []);

  if (quiet || full || hidden || isStandalone()) return null;

  const hide = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // It comes back next time, that's all.
    }
  };

  return (
    <div className={styles.bar}>
      {canGoFullscreen() ? (
        <button
          type="button"
          className={styles.full}
          onClick={() => void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Full screen
        </button>
      ) : (
        <span className={styles.tip}>
          For full screen: tap Share, then <strong>Add to Home Screen</strong>
        </span>
      )}
      <button type="button" className={styles.hide} aria-label="Hide" onClick={hide}>
        ×
      </button>
    </div>
  );
}
