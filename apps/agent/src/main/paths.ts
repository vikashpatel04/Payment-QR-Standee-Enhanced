import { app } from 'electron';
import { join } from 'node:path';

/** Everything the shop owns lives in %APPDATA%\Counter Pay. */
export const userDir = (...parts: string[]) => join(app.getPath('userData'), ...parts);

/** The built display page: bundled as an extra resource when packaged, the workspace build in development. */
export function displayPageDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'display') : join(app.getAppPath(), '..', 'display', 'dist');
}

export function rendererUrl(page: 'popup' | 'toast' | 'island' | 'app'): { url: string } | { file: string } {
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && devServer) return { url: `${devServer}/${page}/index.html` };
  return { file: join(__dirname, '../renderer', page, 'index.html') };
}

export function preloadPath(): string {
  return join(__dirname, '../preload/index.js');
}

/** The files of clients/raspberry-pi that go onto a Pi. */
export const PI_FILES = ['install.sh', 'usb-gadget.sh', 'counterpay_display.py'];

/** Where they are: bundled as an extra resource. */
export function piFilesDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'raspberry-pi') : join(app.getAppPath(), '..', '..', 'clients', 'raspberry-pi');
}

/** Ready-made ESP32 firmware for a panel: built by the release workflow, absent from a development checkout. */
export function firmwarePath(profile: string): string {
  const folder = app.isPackaged ? join(process.resourcesPath, 'firmware') : join(app.getAppPath(), 'resources', 'firmware');
  return join(folder, `counterpay-esp32-${profile}.bin`);
}

export function iconPath(name: 'tray.png' | 'tray-dot.png' | 'icon.png'): string {
  return app.isPackaged ? join(process.resourcesPath, 'icons', name) : join(app.getAppPath(), 'resources', 'icons', name);
}
