import clip from './assets/awake.mp4?inline';

/**
 * Keeps a phone's or tablet's screen on while it is the customer display. Browsers offer the Wake
 * Lock only to https pages, and the shop's PC serves plain http, so a silent black video plays
 * behind the page instead: phones don't sleep while a video plays.
 */
let video: HTMLVideoElement | null = null;

function ensureVideo(): HTMLVideoElement {
  if (video) return video;
  video = document.createElement('video');
  video.src = clip;
  video.muted = true; // Muted, it may start without a tap.
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  // Browsers only count a video that fills a good part of the screen, so it lies full size under the page.
  Object.assign(video.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
  // Safari lets the screen sleep between loops of a looping video; jumping back before the end doesn't.
  video.addEventListener('timeupdate', () => {
    if (video && video.currentTime > 2) video.currentTime = 0.1;
  });
  document.body.prepend(video);
  return video;
}

async function hold(): Promise<void> {
  if (document.visibilityState !== 'visible') return;
  if ('wakeLock' in navigator) {
    try {
      await navigator.wakeLock.request('screen');
      return;
    } catch {
      // Battery saver, for one, refuses it. The video may still work.
    }
  }
  await ensureVideo()
    .play()
    .catch(() => {}); // Some phones want a tap first: see `keepAwakeFromTap`.
}

/** Starts now, and again whenever the page comes back to the front. Returns a function that stops. */
export function keepAwake(): () => void {
  const again = () => void hold();
  again();
  document.addEventListener('visibilitychange', again);
  return () => {
    document.removeEventListener('visibilitychange', again);
    video?.remove();
    video = null;
  };
}

/** A tap lets the video play with (silent) sound, which every phone counts as watching. */
export function keepAwakeFromTap(): void {
  if (video) video.muted = false;
  void hold();
}
