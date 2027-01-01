/* ------------------------------------------------------------------
 * GENERATED FILE — do not edit here.
 * Source: apps/mobile-shared/src/theme.ts
 * Re-run: bash scripts/sync-mobile-shared.sh
 * ------------------------------------------------------------------ */
/**
 * SalonPro mobile design system — iOS-clean.
 *
 * Built to feel at home on iPhone: the grouped-background canvas (#F2F2F7),
 * white rounded cards with a soft shadow, hairline separators, one clear blue
 * action colour (#007AFF) and large bold titles. Text is Roboto on Android and
 * the system font (SF Pro) on iPhone.
 *
 * Token names are kept stable so every screen follows the system from here.
 */
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  /* Brand ramp — iOS blue. */
  brand50: '#F2F8FF',
  brand100: '#E5F1FF',
  brand200: '#CCE2FF',
  brand300: '#99C5FF',
  brand400: '#4DA2FF',
  brand500: '#007AFF',
  brand600: '#0066D6',
  brand700: '#0055B3',
  brand800: '#00448F',
  brand900: '#00336B',

  /* Neutral ramp — iOS greys. */
  ink50: '#F9F9FB',
  ink100: '#F2F2F7',
  ink200: '#E5E5EA',
  ink300: '#D1D1D6',
  ink400: '#8E8E93',
  ink500: '#636366',
  ink600: '#48484A',
  ink700: '#3A3A3C',
  ink800: '#1C1C1E',
  ink900: '#000000',
  ink950: '#000000',

  /* Semantic accents — soft background + readable foreground. */
  mint: '#248A3D',
  mintSoft: '#E6F7EA',
  amber: '#B25E00',
  amberSoft: '#FFF3E0',
  sky: '#007AFF',
  skySoft: '#E5F1FF',
  lilac: '#8944AB',
  lilacSoft: '#F5EAFB',
  rose: '#D70015',
  roseSoft: '#FFE9E8',
  coral: '#C2410C',
  coralSoft: '#FFEDD5',
  lemon: '#8A6D00',
  lemonSoft: '#FFF8DB',
  grape: '#5856D6',

  /* Surfaces and lines. */
  white: '#FFFFFF',
  paper: '#FFFFFF',
  line: '#E5E5EA',
  lineSoft: '#F2F2F7',
  clay: '#C2410C',
  claySoft: '#FFEDD5',
  brass: '#A16207',
  brassSoft: '#FEF9C3',
  olive: '#248A3D',
  oliveSoft: '#E6F7EA',
  canvas: '#F2F2F7',
} as const;

/** Kept for screens that still draw a legacy gradient; the system is flat. */
export const gradients = {
  header: ['#0A84FF', '#0055D4'] as const,
  primary: ['#0A84FF', '#0055D4'] as const,
  mint: ['#34C759', '#248A3D'] as const,
  gold: ['#FF9500', '#B25E00'] as const,
  lilac: ['#AF52DE', '#8944AB'] as const,
  coral: ['#FF9500', '#C2410C'] as const,
  night: ['#1C1C1E', '#000000'] as const,
};

/** Data-visualisation accents. */
export const accents = [colors.brand500, colors.mint, colors.amber, colors.lilac, colors.rose, colors.grape] as const;

/** 4pt spacing grid. */
export const space = (steps: number) => steps * 4;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const font = {
  size: { xs: 11, sm: 13, md: 15, lg: 17, xl: 20, xxl: 28, hero: 34 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700', heavy: '800' },
  family: {
    /** Roboto on Android, SF Pro (system) on iPhone. */
    display: Platform.select({
      ios: 'System',
      android: 'Roboto',
      default: 'System',
    }) as string,
    mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string,
  },
} as const;

/** Soft, iOS-like elevation: cards lift gently from the grouped background. */
export const shadow: Record<'card' | 'raised' | 'none', ViewStyle> = {
  card: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOpacity: 0.06,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 2 },
    },
    android: { elevation: 1 },
    default: {},
  }) as ViewStyle,
  raised: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOpacity: 0.16,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
    },
    android: { elevation: 8 },
    default: {},
  }) as ViewStyle,
  none: {},
};

export const heading = (level: 'hero' | 'xxl' | 'xl' | 'lg' = 'lg'): TextStyle => ({
  fontFamily: font.family.display,
  fontSize: font.size[level],
  fontWeight: font.weight.bold,
  color: colors.ink900,
  letterSpacing: level === 'hero' ? -0.6 : -0.3,
  lineHeight: Math.round(font.size[level] * 1.2),
});

/** Small caption used above groups and beside values. */
export const label = (tone: 'muted' | 'ink' | 'light' = 'muted'): TextStyle => ({
  fontFamily: font.family.display,
  fontSize: 11,
  fontWeight: font.weight.medium,
  letterSpacing: 0.2,
  color: tone === 'ink' ? colors.ink800 : tone === 'light' ? 'rgba(255,255,255,0.64)' : colors.ink500,
});

export const motion = {
  fast: 110,
  base: 180,
  slow: 260,
  spring: { damping: 20, stiffness: 240, mass: 0.7 },
} as const;

export const body = (tone: 'strong' | 'base' | 'muted' = 'base'): TextStyle => ({
  fontFamily: font.family.display,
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
