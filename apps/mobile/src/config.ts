/**
 * Build-time configuration for the unified SalonPro app.
 *
 * `BUILD_API_BASE` is where this build looks for the API by default. It is only
 * a default: the sign-in screen has a "Salon server address" card that stores a
 * different server on the phone, which is how one APK can be handed to any
 * salon. The release script rewrites this file from `SALONPRO_API_BASE` so a
 * published APK points at the hosted API out of the box.
 */
export const BUILD_API_BASE = 'https://salonpro-rosy.vercel.app';

/** One-tap LAN options, shown in development builds only. Release builds are HTTPS-only. */
const DEV_BUILD = typeof __DEV__ !== 'undefined' && __DEV__;
export const SERVER_PRESETS: string[] = DEV_BUILD
  ? ['http://192.168.1.34:4000', 'http://10.0.2.2:4000']
  : [];

export const APP_VERSION = '2.2.0';
export const APP_NAME = 'SalonPro';

/**
 * The updater's asset prefix. The unified build keeps `mobile-customer-` for
 * 2.0.0 so an installed 1.0.5 customer build can find this APK; the display
 * name and package are the unified app.
 */
export const APP_FLAVOR: 'customer' | 'admin' = 'customer';
