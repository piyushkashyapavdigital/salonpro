/**
 * Unified sign-in.
 *
 * One calm column: brand, a short heading, the phone/code form, then (only on
 * demo servers) a compact developer-access card for the seeded workspaces.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../shared/auth';
import { auth } from '../shared/endpoints';
import { errorMessage } from '../shared/hooks';
import { ServerCard } from '../shared/ServerCard';
import { Banner, BrandMark, Button, Card, Field } from '../shared/components';
import { colors, font, radius, space } from '../shared/theme';
import { APP_VERSION } from '../config';
import type { DevLoginRole } from '../shared/types';

const WORKSPACES: { role: DevLoginRole; label: string }[] = [
  { role: 'super_admin', label: 'Platform' },
  { role: 'salon_owner', label: 'Salon owner' },
  { role: 'branch_manager', label: 'Branch manager' },
  { role: 'receptionist', label: 'Receptionist' },
  { role: 'customer', label: 'Client' },
];

function RoleRow({
  label,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Open the demo ${label} account`}
      style={({ pressed }) => [styles.roleRow, pressed && styles.rolePressed]}
    >
      <Text style={styles.roleLabel}>{label}</Text>
      {busy ? (
        <ActivityIndicator size="small" color={colors.ink500} />
      ) : (
        <MaterialIcons name="chevron-right" size={20} color={colors.ink300} />
      )}
    </Pressable>
  );
}

export function SignInScreen() {
  const { signIn } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [pin, setPin] = useState('');
  const [pinBusyRole, setPinBusyRole] = useState<DevLoginRole | null>(null);
  const [devMode, setDevMode] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    auth
      .devMode()
      .then((res) => {
        if (!cancelled) setDevMode(Boolean(res.enabled));
      })
      .catch(() => {
        if (!cancelled) setDevMode(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const showError = (text: string | null) => {
    setError(text);
    if (text) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const requestCode = async () => {
    setError(null);
    if (cleanPhone.length !== 10) {
      showError('Enter the 10 digit mobile number this phone is registered with.');
      return;
    }
    setBusy(true);
    try {
      const res = await auth.requestOtp(cleanPhone);
      setStage('code');
      setIsNew(res.isNewUser);
      setDevCode(res.devCode ?? null);
      setNotice(res.notice ?? null);
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError(null);
    if (code.replace(/\D/g, '').length < 4) {
      showError('Enter the one-time code.');
      return;
    }
    setBusy(true);
    try {
      const session = await auth.verifyOtp({
        phone: cleanPhone,
        code: code.trim(),
        ...(isNew && name.trim() ? { name: name.trim() } : {}),
      });
      await signIn(session);
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const devLogin = async (role?: DevLoginRole) => {
    setError(null);
    if (!pin.trim()) {
      showError('Enter the developer PIN first. Demo servers use 1234.');
      return;
    }
    setPinBusyRole(role ?? 'salon_owner');
    try {
      await signIn(await auth.devLogin({ pin: pin.trim(), role }));
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      setPinBusyRole(null);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SafeAreaView edges={['top']} style={styles.content}>
            <View style={styles.brandRow}>
              <BrandMark size={40} />
              <Text style={styles.wordmark}>SalonPro</Text>
            </View>

            <Text style={styles.title}>
              {stage === 'phone' ? 'Sign in to SalonPro' : 'Enter your code'}
            </Text>
            <Text style={styles.subtitle}>
              {stage === 'phone'
                ? 'We text you a one-time code. No password to remember.'
                : `We sent a code to ${cleanPhone}. It expires in five minutes.`}
            </Text>

            {error ? <Banner tone="error" title="Could not continue" message={error} /> : null}

            <Card style={styles.panel}>
              {stage === 'phone' ? (
                <>
                  <Field
                    label="Mobile number"
                    value={phone}
                    onChangeText={(text) => setPhone(text.replace(/[^\d+\s]/g, ''))}
                    placeholder="98765 43210"
                    keyboardType="phone-pad"
                    maxLength={14}
                  />
                  <Button
                    label={busy ? 'Sending…' : 'Send code'}
                    onPress={() => void requestCode()}
                    loading={busy}
                    size="lg"
                    style={{ marginTop: space(4) }}
                  />
                </>
              ) : (
                <>
                  {devCode ? (
                    <Banner
                      tone="warning"
                      title="DEV MODE — no SMS was sent"
                      message={`This server has no SMS provider, so the code is shown here instead: ${devCode}`}
                    />
                  ) : null}
                  {notice && !devCode ? <Banner tone="info" message={notice} /> : null}
                  {isNew ? (
                    <Field
                      label="Your name"
                      value={name}
                      onChangeText={setName}
                      placeholder="How the salon should greet you"
                      autoCapitalize="words"
                    />
                  ) : null}
                  <Field
                    label="One-time code"
                    value={code}
                    onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus
                    style={styles.codeInput}
                  />
                  <Button
                    label={busy ? 'Verifying…' : 'Verify and continue'}
                    onPress={() => void verify()}
                    loading={busy}
                    size="lg"
                    style={{ marginTop: space(4) }}
                  />
                  <Pressable
                    onPress={() => {
                      setStage('phone');
                      setCode('');
                      setName('');
                      setIsNew(false);
                      setDevCode(null);
                      setError(null);
                    }}
                    hitSlop={8}
                    style={styles.linkRow}
                  >
                    <Text style={styles.link}>Use a different number</Text>
                  </Pressable>
                </>
              )}
            </Card>

            {devMode ? (
              <Card style={styles.panel}>
                <View style={styles.demoHead}>
                  <View style={styles.flex}>
                    <Text style={styles.demoTitle}>Demo access</Text>
                    <Text style={styles.demoNote}>Enter the developer PIN from your server config, then pick a workspace.</Text>
                  </View>
                  <Pressable onPress={() => setPin('1234')} hitSlop={8} style={styles.pinChip}>
                    <Text style={styles.pinChipText}>Use 1234</Text>
                  </Pressable>
                </View>
                <TextInput
                  value={pin}
                  onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 8))}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={8}
                  placeholder="Developer PIN"
                  placeholderTextColor={colors.ink400}
                  style={styles.pinInput}
                />
                <View style={styles.roleList}>
                  {WORKSPACES.map((item) => (
                    <RoleRow
                      key={item.role}
                      label={item.label}
                      busy={pinBusyRole === item.role}
                      disabled={Boolean(pinBusyRole)}
                      onPress={() => void devLogin(item.role)}
                    />
                  ))}
                </View>
                <Text style={styles.demoFoot}>
                  Only demo servers show this card. A real deployment turns developer sign-in off.
                </Text>
              </Card>
            ) : null}

            <Pressable onPress={() => setShowServer((value) => !value)} style={styles.serverRow}>
              <MaterialIcons name="dns" size={16} color={colors.ink500} />
              <Text style={styles.serverText}>Salon server address</Text>
              <MaterialIcons name={showServer ? 'expand-less' : 'expand-more'} size={20} color={colors.ink400} />
            </Pressable>

            {showServer ? <ServerCard /> : null}

            <Text style={styles.version}>SalonPro {APP_VERSION}</Text>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  flex: { flex: 1 },
  scroll: { paddingBottom: space(12) },
  content: { paddingHorizontal: space(4), paddingTop: space(3), gap: space(3) },

  brandRow: { flexDirection: 'row', alignItems: 'center', gap: space(2.5), marginTop: space(2) },
  wordmark: { fontSize: 20, fontWeight: font.weight.bold, color: colors.ink900, letterSpacing: -0.3 },

  title: { fontSize: 28, fontWeight: font.weight.bold, color: colors.ink900, letterSpacing: -0.5, marginTop: space(4) },
  subtitle: { fontSize: font.size.md, lineHeight: 22, color: colors.ink500, marginTop: -space(1) },

  panel: { padding: space(4), gap: space(3) },
  codeInput: { fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: font.weight.semibold },
  linkRow: { alignSelf: 'center', paddingVertical: space(1) },
  link: { fontSize: font.size.sm, fontWeight: font.weight.medium, color: colors.ink500 },

  demoHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3) },
  demoTitle: { fontSize: font.size.lg, fontWeight: font.weight.semibold, color: colors.ink900 },
  demoNote: { fontSize: font.size.sm, lineHeight: 19, color: colors.ink500, marginTop: 2 },
  pinChip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingHorizontal: space(2.5),
    paddingVertical: space(1.5),
    backgroundColor: colors.ink50,
  },
  pinChipText: { fontSize: font.size.xs, fontWeight: font.weight.semibold, color: colors.ink700 },
  pinInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    color: colors.ink900,
    fontSize: font.size.md,
    paddingHorizontal: space(3),
    paddingVertical: space(2.5),
  },
  roleList: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, overflow: 'hidden' },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(3),
    paddingVertical: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    backgroundColor: colors.white,
  },
  rolePressed: { backgroundColor: colors.ink50 },
  roleLabel: { fontSize: font.size.md, fontWeight: font.weight.medium, color: colors.ink900 },
  demoFoot: { fontSize: font.size.xs, lineHeight: 16, color: colors.ink400 },

  serverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingVertical: space(2),
    paddingHorizontal: space(1),
  },
  serverText: { flex: 1, fontSize: font.size.sm, fontWeight: font.weight.medium, color: colors.ink600 },
  version: { fontSize: font.size.xs, color: colors.ink400, textAlign: 'center', marginTop: space(1) },
});
