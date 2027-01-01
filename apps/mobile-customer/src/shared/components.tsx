/* ------------------------------------------------------------------
 * GENERATED FILE — do not edit here.
 * Source: apps/mobile-shared/src/components.tsx
 * Re-run: bash scripts/sync-mobile-shared.sh
 * ------------------------------------------------------------------ */
/**
 * SalonPro UI kit — plain React Native, styled from `theme.ts`.
 *
 * shadcn-style primitives for mobile: flat bordered surfaces, a near-black
 * primary, restrained radii, clear focus states and generous hit targets. The
 * look is quiet on purpose; features live in the screens, not in decoration.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type RefreshControlProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, gradients, label as labelStyle, motion, radius, shadow, space } from './theme';

/* ------------------------------------------------------------------ */
/* Screen scaffolding                                                  */
/* ------------------------------------------------------------------ */

export function Screen({
  children,
  scroll = true,
  padded = true,
  background = colors.canvas,
  refresh,
  header,
  footer,
}: {
  children?: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  background?: string;
  refresh?: React.ReactElement<RefreshControlProps>;
  header?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[padded && styles.scrollPad, { paddingBottom: space(16) }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={refresh}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.scrollPad]}>{children}</View>
  );

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: background }]} edges={['top']}>
      {header}
      {body}
      {footer}
    </SafeAreaView>
  );
}

/**
 * Page header. A clean, light large-title block (iOS style).
 */
export function GradientHeader({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  colors?: readonly string[];
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <View style={styles.flex}>
          <Text style={styles.headerTitle}>{title}</Text>
          {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** The SalonPro monogram: a rounded blue tile with a white S. */
export function BrandMark({ size = 52 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.5,
        backgroundColor: colors.ink900,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontFamily: font.family.display,
          fontSize: size * 0.52,
          lineHeight: size * 0.62,
          fontWeight: font.weight.semibold,
          color: colors.brand200,
        }}
      >
        S
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Cards & rows                                                        */
/* ------------------------------------------------------------------ */

export function Card({
  children,
  style,
  onPress,
  padded = true,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
}) {
  const content = <View style={[styles.card, padded && styles.cardPad, style]}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} android_ripple={{ color: colors.ink100 }}>
      {content}
    </Pressable>
  );
}

export function Row({
  label,
  value,
  emphasis,
  valueStyle,
}: {
  label: string;
  value: React.ReactNode;
  emphasis?: boolean;
  valueStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, emphasis && styles.rowValueStrong, valueStyle]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

export function Divider({ spaced = true }: { spaced?: boolean }) {
  return <View style={[styles.divider, spaced && { marginVertical: space(2.5) }]} />;
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.sectionTitleText}>{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Kept for the sign-in screen. The old animated ticker read as decoration, so
 * this is now a quiet static row of facts.
 */
export function Marquee({
  items,
  tone = colors.ink500,
}: {
  items: string[];
  speed?: number;
  tone?: string;
}) {
  return (
    <View style={styles.marquee}>
      {items.map((item, index) => (
        <Text key={`${item}-${index}`} style={[styles.marqueeText, { color: tone }]}>
          {item}
          {index < items.length - 1 ? '  ·  ' : ''}
        </Text>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  style,
  size = 'md',
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const inactive = disabled || loading;
  const height = size === 'sm' ? 36 : size === 'lg' ? 52 : 46;
  const lightText = variant === 'primary' || variant === 'danger' || variant === 'success';
  const textColor = lightText ? colors.white : variant === 'ghost' ? colors.brand500 : colors.ink900;

  const tone: Record<ButtonVariant, ViewStyle> = {
    primary: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
    secondary: { backgroundColor: colors.white, borderColor: colors.line },
    ghost: { backgroundColor: 'transparent', borderColor: 'transparent' },
    danger: { backgroundColor: colors.rose, borderColor: colors.rose },
    success: { backgroundColor: colors.mint, borderColor: colors.mint },
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      android_ripple={{ color: lightText ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.06)' }}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      style={({ pressed }) => [style, inactive && styles.disabled, pressed && !inactive && styles.pressed]}
    >
      <View style={[styles.button, { height }, tone[variant]]}>
        {loading ? <ActivityIndicator size="small" color={textColor} /> : null}
        <Text style={[styles.buttonLabel, { color: textColor, fontSize: size === 'sm' ? 13 : 14 }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  style,
  onFocus,
  onBlur,
  ...inputProps
}: {
  label?: string;
  hint?: string;
  error?: string | null;
} & TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.ink400}
        {...inputProps}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, focused && styles.inputFocused, error ? styles.inputError : null, style]}
      />
      {error ? (
        <Text style={styles.fieldError}>{error}</Text>
      ) : hint ? (
        <Text style={styles.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: Boolean(active) }}>
      <View style={[styles.chip, active && styles.chipActive]}>
        <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      </View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback                                                            */
/* ------------------------------------------------------------------ */

type BannerTone = 'info' | 'success' | 'warning' | 'error';

export function Banner({
  tone = 'info',
  title,
  message,
  action,
  onAction,
}: {
  tone?: BannerTone;
  title?: string;
  message: string;
  action?: string;
  onAction?: () => void;
}) {
  const tones: Record<BannerTone, { bg: string; fg: string; rule: string }> = {
    info: { bg: colors.skySoft, fg: colors.sky, rule: colors.sky },
    success: { bg: colors.mintSoft, fg: colors.mint, rule: colors.mint },
    warning: { bg: colors.amberSoft, fg: colors.amber, rule: colors.amber },
    error: { bg: colors.roseSoft, fg: colors.rose, rule: colors.rose },
  };
  const palette = tones[tone];
  return (
    <View style={[styles.banner, { backgroundColor: palette.bg, borderLeftColor: palette.rule }]}>
      {title ? <Text style={[styles.bannerTitle, { color: palette.fg }]}>{title}</Text> : null}
      <Text style={[styles.bannerText, { color: palette.fg }]}>{message}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} style={{ marginTop: space(1.5) }}>
          <Text style={[styles.bannerAction, { color: palette.fg }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Badge({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const EMPTY_ICONS: Record<string, string> = {
  '📅': 'event',
  '🏪': 'storefront',
  '✂️': 'content-cut',
  '✂': 'content-cut',
  '💳': 'payments',
  '👤': 'person',
  '🔔': 'notifications-none',
  '⭐': 'star',
  '🎁': 'card-giftcard',
  '📊': 'insights',
  '🪑': 'event-seat',
};

export function Empty({
  icon,
  title,
  message,
  action,
  onAction,
}: {
  icon?: string;
  title: string;
  message?: string;
  action?: string;
  onAction?: () => void;
}) {
  const mapped = icon ? EMPTY_ICONS[icon] : undefined;
  return (
    <View style={styles.empty}>
      {mapped ? (
        <View style={styles.emptyIconWrap}>
          <MaterialIcons name={mapped} size={20} color={colors.brand500} />
        </View>
      ) : icon ? (
        <Text style={styles.emptyIcon}>{icon}</Text>
      ) : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {action ? <Button label={action} onPress={onAction} size="sm" style={{ marginTop: space(2) }} /> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Custom sheets (no native Android dialogs)                           */
/* ------------------------------------------------------------------ */

export type SheetRequest = {
  title: string;
  message?: string;
  /** One button: "Got it". Two buttons: a cancel and a confirm. */
  tone?: 'confirm' | 'info' | 'error';
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void;
};

export function AppSheet({ request, onClose }: { request: SheetRequest | null; onClose: () => void }) {
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!request) return;
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: motion.base, useNativeDriver: true }).start();
  }, [enter, request]);

  if (!request) return null;
  const info = request.tone === 'info' || request.tone === 'error';

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.sheetBackdrop, { opacity: enter }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Dismiss" />
        <Animated.View
          style={[
            styles.sheetCard,
            {
              transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
            },
          ]}
        >
          <Text style={styles.sheetTitle}>{request.title}</Text>
          {request.message ? (
            <Text style={[styles.sheetMessage, request.tone === 'error' && styles.sheetMessageError]}>
              {request.message}
            </Text>
          ) : null}
          <View style={styles.sheetActions}>
            {!info ? (
              <Button
                label={request.cancelLabel ?? 'Cancel'}
                variant="secondary"
                onPress={onClose}
                style={{ flex: 1 }}
              />
            ) : null}
            <Button
              label={request.confirmLabel ?? (info ? 'Got it' : 'Confirm')}
              variant={request.destructive ? 'danger' : 'primary'}
              onPress={() => {
                onClose();
                request.onConfirm?.();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.ink500} size="small" />
      {label ? <Text style={styles.loadingLabel}>{label}</Text> : null}
    </View>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = colors.ink900,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
}) {
  return (
    <View style={styles.statTile}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { color: tone }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

export function Avatar({ name, size = 44, tone = colors.ink900 }: { name: string; size?: number; tone?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tone,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: colors.white, fontFamily: font.family.display, fontWeight: '600', fontSize: size * 0.38 }}>
        {initials || '•'}
      </Text>
    </View>
  );
}

/** A tiny bar chart — enough for a trend, and no chart library to bundle. */
export function BarChart({
  data,
  height = 96,
  format,
}: {
  data: { label: string; value: number }[];
  height?: number;
  format?: (value: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ height: height + 26 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height }}>
        {data.map((point, index) => (
          <View key={`${point.label}-${index}`} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.barValue} numberOfLines={1}>
              {point.value > 0 && format ? format(point.value) : ''}
            </Text>
            <View
              style={{
                width: '100%',
                height: Math.max(3, (point.value / max) * (height - 30)),
                borderRadius: 4,
                backgroundColor: point.value > 0 ? colors.ink800 : colors.ink100,
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
        {data.map((point, index) => (
          <Text key={`label-${point.label}-${index}`} style={[styles.barLabel, { flex: 1 }]} numberOfLines={1}>
            {point.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function ProgressBar({ ratio, tone = colors.ink900 }: { ratio: number; tone?: string }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${clamped * 100}%`, backgroundColor: tone }]} />
    </View>
  );
}

export { LinearGradient, gradients };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollPad: { padding: space(4), gap: space(3) },
  disabled: { opacity: 0.45 },

  header: {
    paddingHorizontal: space(4),
    paddingTop: space(3),
    paddingBottom: space(2),
    backgroundColor: 'transparent',
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  headerTitle: {
    fontFamily: font.family.display,
    color: colors.ink900,
    fontSize: 36,
    fontWeight: font.weight.semibold,
    letterSpacing: -1.0,
    lineHeight: 38,
  },
  headerSubtitle: {
    color: colors.ink500,
    fontFamily: font.family.body,
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },

  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow.card,
  },
  cardPad: { padding: space(4) },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },

  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(3) },
  rowLabel: { color: colors.ink500, fontSize: font.size.sm, flexShrink: 0, fontFamily: font.family.body },
  rowValue: {
    color: colors.ink900,
    fontSize: font.size.sm,
    fontWeight: font.weight.medium,
    fontFamily: font.family.bodyMedium,
    textAlign: 'right',
    flexShrink: 1,
  },
  rowValueStrong: { fontSize: font.size.md, fontFamily: font.family.bodyBold },

  sectionTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space(2),
  },
  sectionTitleText: {
    fontFamily: font.family.display,
    fontSize: 22,
    fontWeight: font.weight.semibold,
    letterSpacing: -0.5,
    lineHeight: 26,
    color: colors.ink900,
  },
  sectionAction: {
    fontFamily: font.family.bodyMedium,
    fontSize: font.size.sm,
    color: colors.brand500,
  },

  marquee: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: space(3),
  },
  marqueeText: { ...labelStyle('muted'), fontSize: 11 },

  button: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space(2),
    paddingHorizontal: space(5),
    borderWidth: 1,
  },
  buttonLabel: { fontFamily: font.family.bodyBold, letterSpacing: 0 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.94 },

  field: { gap: space(1.5) },
  fieldLabel: { fontFamily: font.family.bodyMedium, fontSize: 12, color: colors.ink700 },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space(3.5),
    paddingVertical: space(3),
    fontFamily: font.family.body,
    fontSize: font.size.md,
    color: colors.ink900,
  },
  inputFocused: { borderColor: colors.brand500, borderWidth: 1.5 },
  inputError: { borderColor: colors.rose },
  fieldHint: { fontSize: font.size.xs, color: colors.ink500, lineHeight: 16, fontFamily: font.family.body },
  fieldError: { fontSize: font.size.xs, color: colors.rose, lineHeight: 16, fontFamily: font.family.body },

  chip: {
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    minHeight: 34,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.ink900, borderColor: colors.ink900 },
  chipText: { fontFamily: font.family.bodyMedium, fontSize: 12, color: colors.ink700 },
  chipTextActive: { color: colors.canvas },

  banner: {
    borderRadius: radius.md,
    borderLeftWidth: 3,
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
    gap: space(1),
  },
  bannerTitle: { fontSize: font.size.sm, fontWeight: font.weight.semibold },
  bannerText: { fontSize: font.size.sm, lineHeight: 19 },
  bannerAction: { fontSize: font.size.sm, fontWeight: font.weight.semibold, textDecorationLine: 'underline' },

  badge: { borderRadius: radius.pill, paddingHorizontal: space(2.5), paddingVertical: 3 },
  badgeText: { fontSize: 11, fontFamily: font.family.bodyBold },

  empty: { alignItems: 'center', paddingVertical: space(6), paddingHorizontal: space(4), gap: space(1.5) },
  emptyIcon: { fontSize: 28 },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(1),
  },
  emptyTitle: {
    fontFamily: font.family.display,
    fontSize: 20,
    fontWeight: font.weight.semibold,
    letterSpacing: -0.4,
    color: colors.ink900,
    textAlign: 'center',
  },
  emptyMessage: { fontFamily: font.family.body, fontSize: font.size.sm, color: colors.ink500, textAlign: 'center', lineHeight: 19 },

  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(2), paddingVertical: space(10) },
  loadingLabel: { fontFamily: font.family.body, fontSize: font.size.sm, color: colors.ink500 },

  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space(5),
  },
  sheetCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: space(5),
    gap: space(2),
    ...shadow.raised,
  },
  sheetTitle: {
    fontFamily: font.family.display,
    fontSize: 22,
    fontWeight: font.weight.semibold,
    color: colors.ink900,
    letterSpacing: -0.4,
  },
  sheetMessage: { fontFamily: font.family.body, fontSize: font.size.sm, color: colors.ink600, lineHeight: 20 },
  sheetMessageError: { color: colors.rose },
  sheetActions: { flexDirection: 'row', gap: space(2), marginTop: space(2) },

  statTile: { flex: 1, gap: 4 },
  statLabel: { fontFamily: font.family.bodyMedium, fontSize: 12, color: colors.ink500 },
  statValue: { fontFamily: font.family.display, fontSize: 30, fontWeight: font.weight.semibold, letterSpacing: -0.6, lineHeight: 32 },
  statSub: { fontFamily: font.family.body, fontSize: 11, color: colors.ink400 },

  barValue: { fontSize: 10, color: colors.ink500, marginBottom: 2 },
  barLabel: { fontSize: 10, color: colors.ink400, textAlign: 'center' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.ink100, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
});
