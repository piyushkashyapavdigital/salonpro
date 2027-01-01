/**
 * Build-time configuration for the unified SalonPro app.
 *
 * `BUILD_API_BASE` is where this build looks for the API by default. It is
 * empty on purpose: with no server address the app runs fully offline, with all
 * data kept on the phone. Entering a server address (sign-in screen → "Salon
 * server address", or Settings → Server address) switches the app to that
 * server, for example a SalonPro server running on the salon's own computer.
 */
export const BUILD_API_BASE = '';

/** True in Metro/debug builds, false in release bundles. */
export function isDevBuild(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

/** One-tap LAN options, kept for development builds. Release builds are HTTPS-only. */
export const SERVER_PRESETS: string[] = isDevBuild()
  ? ['http://192.168.1.34:4000', 'http://10.0.2.2:4000']
  : [];

export const APP_VERSION = '2.3.0';
export const APP_NAME = 'SalonPro';

/**
 * The updater's asset prefix. The unified build keeps `mobile-customer-` for
 * 2.0.0 so an installed 1.0.5 customer build can find this APK; the display
 * name and package are the unified app.
 */
export const APP_FLAVOR: 'customer' | 'admin' = 'customer';
