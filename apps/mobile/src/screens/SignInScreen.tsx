/**
 * Sign-in — mobile number and the salon PIN.
 *
 * No role picker: the server reads the account and opens the right workspace.
 * New clients join a salon with its join code (from the salon's QR).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Linking } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../shared/auth';
import { auth } from '../shared/endpoints';
import { errorMessage } from '../shared/hooks';
import { Banner, Button, Card, Field } from '../shared/components';
import { colors, font, radius, space } from '../shared/theme';
import { APP_VERSION } from '../config';

/** Pull a salon join code out of `salonpro://join/CODE` or a `.../join/CODE` link. */
export function parseJoinCode(url: string | null | undefined): string | null {
  if (!url) return null;
  const match =
    /join\/([A-Za-z0-9]{4,12})/i.exec(url) ?? /[?&]code=([A-Za-z0-9]{4,12})/i.exec(url);
  return match ? match[1]!.toUpperCase() : null;
}

export function SignInScreen() {
  const { signIn } = useAuth();
  const navigation = useNavigation<any>();

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const cleanPhone = phone.replace(/\D/g, '').slice(-10);

  const showError = (text: string | null) => {
    setError(text);
    if (text) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  useEffect(() => {
    const openJoin = (url: string | null | undefined) => {
      const code = parseJoinCode(url);
      if (code) navigation.navigate('JoinSalon', { code });
    };
    void Linking.getInitialURL().then(openJoin).catch(() => undefined);
    const sub = Linking.addEventListener('url', (event) => openJoin(event.url));
    return () => sub.remove();
  }, [navigation]);

  const submit = async () => {
    showError(null);
    if (cleanPhone.length !== 10) {
      showError('Enter a 10 digit mobile number.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      showError('Enter the 4 to 8 digit salon PIN.');
      return;
    }
    setBusy(true);
    try {
      const session = await auth.pinLogin({ phone: cleanPhone, pin });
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
              <Text style={styles.wordmark}>
                SalonPro<Text style={styles.wordmarkDot}>.</Text>
              </Text>
            </View>

            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>Sign in with your mobile number and your salon PIN.</Text>

            {error ? <Banner tone="error" message={error} /> : null}

            <Card style={styles.panel}>
              <Field
                label="Mobile number"
                value={phone}
                onChangeText={(text) => setPhone(text.replace(/[^\d+\s]/g, ''))}
                placeholder="98765 43210"
                keyboardType="phone-pad"
                maxLength={14}
              />
              <Field
                label="Salon PIN"
                value={pin}
                onChangeText={(text) => setPin(text.replace(/\D/g, '').slice(0, 8))}
                placeholder="4 to 8 digits"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={8}
              />
              <Button
                label={busy ? 'Signing in…' : 'Sign in'}
                onPress={() => void submit()}
                loading={busy}
                size="lg"
                style={{ marginTop: space(2) }}
              />
              <Text style={styles.hint}>
                The salon sets one PIN for its staff and clients. Ask the front desk if you do not know it.
              </Text>
            </Card>

            <Pressable
              onPress={() => navigation.navigate('JoinSalon')}
              style={styles.joinCard}
              accessibilityRole="button"
            >
              <View style={styles.joinIcon}>
                <MaterialIcons name="qr-code-2" size={22} color={colors.brand600} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.joinTitle}>New here? Join a salon</Text>
                <Text style={styles.joinHint}>Scan the salon's QR code or enter its join code.</Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={colors.ink300} />
            </Pressable>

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

  panel: { padding: space(4), gap: space(3) },
  hint: { fontFamily: font.family.body, fontSize: font.size.xs, lineHeight: 17, color: colors.ink400 },

  joinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space(3.5),
  },
  joinIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinTitle: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },
  joinHint: { fontFamily: font.family.body, fontSize: font.size.xs, color: colors.ink500, marginTop: 2 },

  version: { fontSize: font.size.xs, color: colors.ink400, textAlign: 'center', marginTop: space(1) },
});
