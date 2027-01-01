/* ------------------------------------------------------------------
 * GENERATED FILE — do not edit here.
 * Source: apps/mobile-shared/src/theme.ts
 * Re-run: bash scripts/sync-mobile-shared.sh
 * ------------------------------------------------------------------ */
/**
 * SalonPro mobile design system — cool porcelain, graphite ink, one
 * peacock-teal accent. Clash Display for headlines and times, Satoshi for
 * everything else. Shape lock: actions and chips are pills, panels are 16,
 * inputs are 10.
 *
 * Token names are kept stable so every screen follows the system from here.
 */
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

const display = Platform.select({ ios: 'System', android: 'ClashDisplay-SemiBold', default: 'System' }) as string;
const displayMedium = Platform.select({ ios: 'System', android: 'ClashDisplay-Medium', default: 'System' }) as string;
const bodyRegular = Platform.select({ ios: 'System', android: 'Satoshi-Regular', default: 'System' }) as string;
const bodyMedium = Platform.select({ ios: 'System', android: 'Satoshi-Medium', default: 'System' }) as string;
const bodyBold = Platform.select({ ios: 'System', android: 'Satoshi-Bold', default: 'System' }) as string;
const bodyBlack = Platform.select({ ios: 'System', android: 'Satoshi-Black', default: 'System' }) as string;

export const colors = {
  /* Brand ramp — peacock teal. */
  brand50: '#F0F8F6',
  brand100: '#DFF0EC',
  brand200: '#BFE2DB',
  brand300: '#8CCDC1',
  brand400: '#4FA99B',
  brand500: '#0C6E62',
  brand600: '#0A5D53',
  brand700: '#084C44',
  brand800: '#063B35',
  brand900: '#042A26',

  /* Neutral ramp — cool graphite greys. */
  ink50: '#F7F8F6',
  ink100: '#E9ECE7',
  ink200: '#DFE3DD',
  ink300: '#C6CCC6',
  ink400: '#8A938E',
  ink500: '#5C6560',
  ink600: '#4B5550',
  ink700: '#3D4641',
  ink800: '#1D2320',
  ink900: '#141816',
  ink950: '#0B0E0D',

  /* Semantic accents — soft background + readable foreground. */
  mint: '#2F6F52',
  mintSoft: '#E6F1EA',
  amber: '#91560F',
  amberSoft: '#F8EEDD',
  sky: '#2B5885',
  skySoft: '#E5EEF7',
  lilac: '#0C6E62',
  lilacSoft: '#DFF0EC',
  rose: '#B42318',
  roseSoft: '#FAE9E6',
  coral: '#91560F',
  coralSoft: '#F8EEDD',
  lemon: '#8A6D00',
  lemonSoft: '#F8F1DC',
  grape: '#0A5D53',

  /* Surfaces and lines. */
  white: '#FFFFFF',
  paper: '#FFFFFF',
  line: '#DFE3DD',
  lineSoft: '#ECEFEA',
  clay: '#91560F',
  claySoft: '#F8EEDD',
  brass: '#8A6D00',
  brassSoft: '#F8F1DC',
  olive: '#2F6F52',
  oliveSoft: '#E6F1EA',
  canvas: '#F2F3F0',
} as const;

/** Only the dark header gradient remains; the rest of the app is flat. */
export const gradients = {
  header: ['#141816', '#101413'] as const,
  primary: ['#0C6E62', '#07493F'] as const,
  mint: ['#2F6F52', '#23553F'] as const,
  gold: ['#91560F', '#6E400B'] as const,
  lilac: ['#0C6E62', '#07493F'] as const,
  coral: ['#141816', '#101413'] as const,
  night: ['#141816', '#0B0E0D'] as const,
};

/** Data-visualisation accents — one family, no rainbow. */
export const accents = [colors.brand500, colors.mint, colors.amber, colors.sky, colors.ink700] as const;

/** 4pt spacing grid. */
export const space = (steps: number) => steps * 4;

export const radius = {
  sm: 8,
  md: 10,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const font = {
  size: { xs: 11, sm: 13, md: 15, lg: 17, xl: 20, xxl: 28, hero: 34 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700', heavy: '800' },
  family: {
    /** Clash Display for headings, times and big numbers. */
    display,
    displayMedium,
    /** Satoshi for UI and body text. */
    body: bodyRegular,
    bodyMedium,
    bodyBold,
    bodyBlack,
    mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string,
  },
} as const;

/** Flat by default: panels use a hairline border, not a drop shadow. */
export const shadow: Record<'card' | 'raised' | 'none', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#141816',
      shadowOpacity: 0.04,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 1 },
    },
    android: { elevation: 0 },
    default: {},
  }) as ViewStyle,
  raised: Platform.select({
    ios: {
      shadowColor: '#141816',
      shadowOpacity: 0.16,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
    },
    android: { elevation: 10 },
    default: {},
  }) as ViewStyle,
  none: {},
};

export const heading = (level: 'hero' | 'xxl' | 'xl' | 'lg' = 'lg'): TextStyle => ({
  fontFamily: display,
  fontSize: font.size[level],
  fontWeight: font.weight.semibold,
  color: colors.ink900,
  letterSpacing: level === 'hero' ? -1.1 : level === 'xxl' ? -0.8 : -0.4,
  lineHeight: Math.round(font.size[level] * 1.08),
});

/** Small caption used above groups and beside values. */
export const label = (tone: 'muted' | 'ink' | 'light' = 'muted'): TextStyle => ({
  fontFamily: bodyMedium,
  fontSize: 12,
  fontWeight: font.weight.medium,
  letterSpacing: 0.1,
  color: tone === 'ink' ? colors.ink800 : tone === 'light' ? 'rgba(242,243,240,0.68)' : colors.ink500,
});

export const motion = {
  fast: 120,
  base: 180,
  slow: 260,
  spring: { damping: 20, stiffness: 240, mass: 0.7 },
} as const;

export const body = (tone: 'strong' | 'base' | 'muted' = 'base'): TextStyle => ({
  fontFamily: bodyRegular,
  fontSize: font.size.md,
  lineHeight: 22,
  color: tone === 'strong' ? colors.ink900 : tone === 'muted' ? colors.ink500 : colors.ink700,
});

/** Colour for an appointment / payment status chip. */
export function statusColors(status: string): { bg: string; fg: string } {
  switch (status) {
    case 'completed':
    case 'paid':
    case 'posted':
    case 'sent':
    case 'active':
      return { bg: colors.mintSoft, fg: colors.mint };
    case 'confirmed':
      return { bg: colors.brand100, fg: colors.brand700 };
    case 'checked_in':
    case 'in_progress':
      return { bg: colors.skySoft, fg: colors.sky };
    case 'pending':
    case 'booked':
    case 'unpaid':
    case 'partially_paid':
      return { bg: colors.amberSoft, fg: colors.amber };
    case 'cancelled':
    case 'no_show':
    case 'failed':
    case 'refunded':
    case 'reversed':
    case 'suspended':
      return { bg: colors.roseSoft, fg: colors.rose };
    default:
      return { bg: colors.ink100, fg: colors.ink600 };
  }
}

export const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  created: 'Created',
  attempted: 'Attempted',
  booked: 'Booked',
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No show',
  unpaid: 'Unpaid',
  partially_paid: 'Part paid',
  paid: 'Paid',
  refunded: 'Refunded',
  posted: 'Posted',
  reversed: 'Reversed',
  failed: 'Failed',
  sent: 'Sent',
  skipped: 'Skipped',
  suppressed: 'Suppressed',
  active: 'Active',
  suspended: 'Suspended',
};
