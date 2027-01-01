/**
 * Sign-in — three roles only: Admin, Salon, Client.
 *
 * Offline (default): pick a role, enter your name and mobile number, and sign
 * in. Data stays on this phone. No password, no code, no demo shortcuts.
 *
 * Server mode (an optional server address is set): the server sends a one-time
 * code to the mobile number, as before.
 */
import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../shared/auth';
import { ApiError, isLocalMode } from '../shared/api';
import { auth } from '../shared/endpoints';
import { errorMessage } from '../shared/hooks';
import { ServerCard } from '../shared/ServerCard';
import { Banner, Button, Card, Field } from '../shared/components';
import { colors, font, radius, shadow, space } from '../shared/theme';
import { APP_VERSION } from '../config';
import type { Role } from '../core';

const ROLE_OPTIONS: { role: Role; label: string; hint: string; icon: string }[] = [
  { role: 'super_admin', label: 'Admin', hint: 'All salons', icon: 'admin-panel-settings' },
  { role: 'salon_owner', label: 'Salon', hint: 'Run a salon', icon: 'storefront' },
  { role: 'customer', label: 'Client', hint: 'Book visits', icon: 'person' },
];

export function SignInScreen() {
  const { signIn } = useAuth();
  const navigation = useNavigation<any>();

  const [, setModeTick] = useState(0);
  const local = isLocalMode();
  const [role, setRole] = useState<Role>('salon_owner');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showServer, setShowServer] = useState(false);

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const showError = (text: string | null) => {
    setError(text);
    if (text) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const signInLocal = async () => {
    showError(null);
    if (cleanPhone.length !== 10) {
      showError('Enter a 10 digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const session = await auth.localLogin({ role, phone: cleanPhone, name: name.trim() || undefined });
      await signIn(session);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'no_salon') {
        navigation.navigate('AddSalonAuth', { ownerName: name.trim(), ownerPhone: cleanPhone });
        return;
      }
      showError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const requestCode = async () => {
    showError(null);
    if (cleanPhone.length !== 10) {
      showError('Enter a 10 digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const res = await auth.requestOtp(cleanPhone);
      setStage('code');
      setIsNew(res.isNewUser);
      setNotice(res.notice ?? null);
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    showError(null);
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
              <Text style={styles.wordmark}>SalonPro<Text style={styles.wordmarkDot}>.</Text></Text>
            </View>

            <Text style={styles.title}>{local ? 'Welcome' : stage === 'phone' ? 'Sign in' : 'Enter your code'}</Text>
            <Text style={styles.subtitle}>
              {local
                ? 'Choose how you want to continue. Everything is saved on this phone.'
                : stage === 'phone'
                  ? 'We send a one-time code to your mobile number. No password to remember.'
                  : `We sent a code to ${cleanPhone}. It expires in five minutes.`}
            </Text>

            {error ? <Banner tone="error" message={error} /> : null}

            {local ? (
              <>
                <View style={styles.roles}>
                  {ROLE_OPTIONS.map((option) => {
                    const active = role === option.role;
                    return (
                      <Pressable
                        key={option.role}
                        onPress={() => setRole(option.role)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.roleCard, active && styles.roleCardActive]}
                      >
                        <View style={[styles.roleIcon, active && styles.roleIconActive]}>
                          <MaterialIcons name={option.icon} size={22} color={active ? colors.brand200 : colors.ink500} />
                        </View>
                        <Text style={[styles.roleLabel, active && styles.roleLabelActive]}>{option.label}</Text>
                        <Text style={[styles.roleHint, active && styles.roleHintActive]}>{option.hint}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Card style={styles.panel}>
                  <Field
                    label="Your name"
                    value={name}
                    onChangeText={setName}
                    placeholder={role === 'super_admin' ? 'Admin' : role === 'salon_owner' ? 'Salon owner' : 'Your name'}
                    autoCapitalize="words"
                  />
                  <Field
                    label="Mobile number"
                    value={phone}
                    onChangeText={(text) => setPhone(text.replace(/[^\d+\s]/g, ''))}
                    placeholder="98765 43210"
                    keyboardType="phone-pad"
                    maxLength={14}
                  />
                  <Button
                    label={busy ? 'Signing in…' : `Continue as ${ROLE_OPTIONS.find((o) => o.role === role)?.label ?? ''}`}
                    onPress={() => void signInLocal()}
                    loading={busy}
                    size="lg"
                    style={{ marginTop: space(2) }}
                  />
                  <Pressable onPress={() => navigation.navigate('AddSalon')} hitSlop={8} style={styles.addSalon}>
                    <MaterialIcons name="add-business" size={18} color={colors.brand500} />
                    <Text style={styles.addSalonText}>Add your salon</Text>
                  </Pressable>
                </Card>
              </>
            ) : (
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
                      style={{ marginTop: space(2) }}
                    />
                  </>
                ) : (
                  <>
                    {notice ? <Banner tone="info" message={notice} /> : null}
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
                      onPress={() => void verifyCode()}
                      loading={busy}
                      size="lg"
                      style={{ marginTop: space(2) }}
                    />
                    <Pressable
                      onPress={() => {
                        setStage('phone');
                        setCode('');
                        setName('');
                        setIsNew(false);
                        setNotice(null);
                        setError(null);
                      }}
                      hitSlop={8}
                      style={styles.addSalon}
                    >
                      <Text style={styles.link}>Use a different number</Text>
                    </Pressable>
                  </>
                )}
              </Card>
            )}

            <Pressable onPress={() => setShowServer((value) => !value)} style={styles.serverRow}>
              <MaterialIcons name="dns" size={16} color={colors.ink500} />
              <Text style={styles.serverText}>
                {local ? 'Salon server address (optional)' : 'Salon server address'}
              </Text>
              <MaterialIcons name={showServer ? 'expand-less' : 'expand-more'} size={20} color={colors.ink400} />
            </Pressable>

            {showServer ? (
              <ServerCard
                onSaved={() => {
                  // The mode may have changed (offline ↔ server): start the form clean.
                  setStage('phone');
                  setCode('');
                  setError(null);
                  setNotice(null);
                  setModeTick((value) => value + 1);
                }}
              />
            ) : null}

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
  content: { paddingHorizontal: space(4), paddingTop: space(4), gap: space(3) },

  brandRow: { flexDirection: 'row', alignItems: 'center', gap: space(2.5), marginTop: space(2) },
  wordmark: {
    fontFamily: font.family.display,
    fontSize: 26,
    fontWeight: font.weight.semibold,
    color: colors.ink900,
    letterSpacing: -0.6,
  },
  wordmarkDot: { color: colors.brand500 },

  title: {
    fontFamily: font.family.display,
    fontSize: 36,
    lineHeight: 38,
    fontWeight: font.weight.semibold,
    color: colors.ink900,
    letterSpacing: -1.0,
    marginTop: space(6),
  },
  subtitle: { fontFamily: font.family.body, fontSize: 14, lineHeight: 21, color: colors.ink500, marginTop: -space(1) },

  roles: { flexDirection: 'row', gap: space(2), marginTop: space(1) },
  roleCard: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: space(3.5),
    paddingHorizontal: space(1),
    borderRadius: radius.lg,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
  },
  roleCardActive: { borderColor: colors.ink900, backgroundColor: colors.ink900 },
  roleIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.ink100,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(1),
  },
  roleIconActive: { backgroundColor: 'rgba(242,243,240,0.14)' },
  roleLabel: { fontFamily: font.family.bodyBold, fontSize: 13.5, color: colors.ink800 },
  roleLabelActive: { color: colors.canvas },
  roleHint: { fontFamily: font.family.body, fontSize: 10, color: colors.ink500 },
  roleHintActive: { color: 'rgba(242,243,240,0.62)' },

  panel: { padding: space(4), gap: space(3) },
  codeInput: { fontFamily: font.family.display, fontSize: 26, letterSpacing: 8, textAlign: 'center' },
  addSalon: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(1.5), paddingVertical: space(1) },
  addSalonText: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.brand600 },
  link: { fontFamily: font.family.bodyMedium, fontSize: font.size.sm, color: colors.ink500 },

  serverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingVertical: space(2),
    paddingHorizontal: space(1),
  },
  serverText: { flex: 1, fontFamily: font.family.bodyMedium, fontSize: font.size.sm, color: colors.ink600 },
  version: { fontSize: font.size.xs, color: colors.ink400, textAlign: 'center', marginTop: space(1) },
});
