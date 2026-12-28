/* ------------------------------------------------------------------
 * GENERATED FILE — do not edit here.
 * Source: apps/mobile-shared/src/theme.ts
 * Re-run: bash scripts/sync-mobile-shared.sh
 * ------------------------------------------------------------------ */
/**
 * SalonPro mobile design system — clean, neutral, shadcn-inspired.
 *
 * One neutral zinc ramp, white surfaces, hairline borders, a near-black primary
 * and a single restrained terracotta accent used only for attention. Type is the
 * system sans at a small, deliberate scale. No gradients, no ornaments, no
 * drop shadows: the interface should disappear behind the work.
 *
 * Token names are kept stable so every screen follows the system from here.
 */
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  /* Primary ramp — zinc (near-black is the primary action colour). */
  brand50: '#FAFAFA',
  brand100: '#F4F4F5',
  brand200: '#E4E4E7',
  brand300: '#D4D4D8',
  brand400: '#A1A1AA',
  brand500: '#71717A',
  brand600: '#52525B',
  brand700: '#3F3F46',
  brand800: '#27272A',
  brand900: '#18181B',

  /* Foreground / neutral ramp. */
  ink50: '#FAFAFA',
  ink100: '#F4F4F5',
  ink200: '#E4E4E7',
  ink300: '#D4D4D8',
  ink400: '#A1A1AA',
  ink500: '#71717A',
  ink600: '#52525B',
  ink700: '#3F3F46',
  ink800: '#27272A',
  ink900: '#18181B',
  ink950: '#09090B',

  /* Semantic accents — soft background + readable foreground. */
  mint: '#15803D',
  mintSoft: '#DCFCE7',
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  sky: '#1D4ED8',
  skySoft: '#DBEAFE',
  lilac: '#6D28D9',
  lilacSoft: '#EDE9FE',
  rose: '#DC2626',
  roseSoft: '#FEE2E2',
  coral: '#C2410C',
  coralSoft: '#FFEDD5',
  lemon: '#A16207',
  lemonSoft: '#FEF9C3',
  grape: '#3F3F46',

  /* Surfaces and lines. */
  white: '#FFFFFF',
  paper: '#FFFFFF',
  line: '#E4E4E7',
  lineSoft: '#F1F1F3',
  clay: '#C2410C',
  claySoft: '#FFEDD5',
  brass: '#A16207',
  brassSoft: '#FEF9C3',
  olive: '#15803D',
  oliveSoft: '#DCFCE7',
  canvas: '#FAFAFA',
} as const;

/** Kept for screens that still draw a legacy gradient; the system is flat. */
export const gradients = {
  header: ['#18181B', '#18181B'] as const,
  primary: ['#18181B', '#18181B'] as const,
  mint: ['#15803D', '#15803D'] as const,
  gold: ['#A16207', '#A16207'] as const,
  lilac: ['#6D28D9', '#6D28D9'] as const,
  coral: ['#C2410C', '#C2410C'] as const,
  night: ['#09090B', '#09090B'] as const,
};

/** Data-visualisation accents. */
export const accents = [colors.ink900, colors.sky, colors.mint, colors.amber, colors.rose, colors.lilac] as const;

/** 4pt spacing grid. */
export const space = (steps: number) => steps * 4;

export const radius = {
  sm: 6,
  md: 10,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

export const font = {
  size: { xs: 11, sm: 13, md: 15, lg: 17, xl: 20, xxl: 26, hero: 36 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700', heavy: '800' },
  family: {
    /** System sans: consistent, fast, and never a decorative display face. */
    display: Platform.select({
      ios: 'System',
      android: 'sans-serif',
      default: 'sans-serif',
    }) as string,
    mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string,
  },
} as const;

/** Flat elevation: surfaces separate with borders, not shadows. */
export const shadow: Record<'card' | 'raised' | 'none', ViewStyle> = {
  card: Platform.select({ android: { elevation: 0 }, default: {} }) as ViewStyle,
  raised: Platform.select({
    android: { elevation: 6 },
    default: {
      shadowColor: '#09090B',
      shadowOpacity: 0.12,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
    },
  }) as ViewStyle,
  none: {},
};

export const heading = (level: 'hero' | 'xxl' | 'xl' | 'lg' = 'lg'): TextStyle => ({
  fontFamily: font.family.display,
  fontSize: font.size[level],
  fontWeight: font.weight.bold,
  color: colors.ink900,
  letterSpacing: level === 'hero' ? -0.8 : -0.3,
  lineHeight: Math.round(font.size[level] * 1.2),
});

/** Small caption used above groups and beside values. */
export const label = (tone: 'muted' | 'ink' | 'light' = 'muted'): TextStyle => ({
  fontFamily: Platform.select({ android: 'sans-serif-medium', default: undefined }),
  fontSize: 11,
  fontWeight: font.weight.medium,
  letterSpacing: 0,
  color: tone === 'ink' ? colors.ink800 : tone === 'light' ? 'rgba(255,255,255,0.64)' : colors.ink500,
});

export const motion = {
  fast: 110,
  base: 180,
  slow: 260,
  spring: { damping: 20, stiffness: 240, mass: 0.7 },
} as const;

export const body = (tone: 'strong' | 'base' | 'muted' = 'base'): TextStyle => ({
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
      return { bg: colors.mintSoft, fg: colors.mint };
    case 'confirmed':
    case 'in_progress':
      return { bg: colors.skySoft, fg: colors.sky };
    case 'pending':
    case 'unpaid':
    case 'partially_paid':
      return { bg: colors.amberSoft, fg: colors.amber };
    case 'cancelled':
    case 'no_show':
    case 'failed':
    case 'refunded':
    case 'reversed':
      return { bg: colors.roseSoft, fg: colors.rose };
    default:
      return { bg: colors.ink100, fg: colors.ink600 };
  }
}

export const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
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
};
