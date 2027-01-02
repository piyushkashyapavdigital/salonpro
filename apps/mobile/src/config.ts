/**
 * Build-time configuration for the unified SalonPro app.
 *
 * The app talks to the SalonPro server, so phones share one live database.
 * `SALONPRO_API_BASE` can replace the default address at build time.
 */
export const BUILD_API_BASE = 'https://salonpro-rosy.vercel.app';

/** Public web address, used for join links and review pages. */
export const WEB_ORIGIN = 'https://salonpro-rosy.vercel.app';

/** True in Metro/debug builds, false in release bundles. */
export function isDevBuild(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

/** One-tap LAN options, kept for development builds. Release builds are HTTPS-only. */
export const SERVER_PRESETS: string[] = isDevBuild()
  ? ['http://192.168.1.34:4000', 'http://10.0.2.2:4000']
  : [];

export const APP_VERSION = '2.4.0';
export const APP_NAME = 'SalonPro';

/**
 * The updater's asset prefix. The unified build keeps `mobile-customer-` for
 * 2.0.0 so an installed 1.0.5 customer build can find this APK; the display
 * name and package are the unified app.
 */
export const APP_FLAVOR: 'customer' | 'admin' = 'customer';
