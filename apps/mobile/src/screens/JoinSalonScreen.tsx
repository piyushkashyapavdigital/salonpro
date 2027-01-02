/**
 * Join a salon with its join code.
 *
 * The code comes from the salon's QR code (the phone camera opens a page with
 * an "Open SalonPro" link) or is typed from the card at the desk. The new
 * client is created inside that salon only.
 */
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useAuth } from '../shared/auth';
import { auth, catalog } from '../shared/endpoints';
import { errorMessage } from '../shared/hooks';
import { Banner, Button, Card, Field } from '../shared/components';
import { colors, font, space } from '../shared/theme';
import type { AuthStackParamList } from '../navigation';

export function JoinSalonScreen() {
  const { signIn } = useAuth();
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<AuthStackParamList, 'JoinSalon'>>();
  const initialCode = route.params?.code ?? '';

  const [code, setCode] = useState(initialCode.toUpperCase());
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [salonName, setSalonName] = useState<string | null>(null);
  const [salonAddress, setSalonAddress] = useState<string | null>(null);

  const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);

  useEffect(() => {
    if (initialCode) setCode(initialCode.toUpperCase());
  }, [initialCode]);

  /* Show the salon name as soon as the code is valid. */
  useEffect(() => {
    setSalonName(null);
    setSalonAddress(null);
    if (cleanCode.length < 4) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await catalog.lookupSalon(cleanCode);
        if (!cancelled) {
          setSalonName(res.salon.name);
          setSalonAddress(res.salon.address);
        }
      } catch {
        if (!cancelled) {
          setSalonName(null);
          setSalonAddress(null);
        }
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cleanCode]);

  const submit = async () => {
    setError(null);
    if (cleanCode.length < 4) {
      setError('Enter the salon code from the QR or the front desk.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Enter your name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setError('Enter a 10 digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const session = await auth.join({ joinCode: cleanCode, name: name.trim(), phone: cleanPhone });
      await signIn(session);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <SafeAreaView edges={['top']} style={styles.content}>
            <Pressable onPress={() => navigation.goBack()} style={styles.back} hitSlop={10}>
              <MaterialIcons name="arrow-back" size={22} color={colors.ink800} />
              <Text style={styles.backText}>Sign in</Text>
            </Pressable>

            <Text style={styles.title}>Join your salon</Text>
            <Text style={styles.subtitle}>
              Scan the salon's QR code with your phone camera, or type the salon code below.
            </Text>

            {error ? <Banner tone="error" message={error} /> : null}
            {salonName ? (
              <Banner
                tone="success"
                title={salonName}
                message={salonAddress ? `You are joining ${salonName}, ${salonAddress}.` : `You are joining ${salonName}.`}
              />
            ) : null}

            <Card style={styles.panel}>
              <Field
                label="Salon code"
                value={code}
                onChangeText={(text) => setCode(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
                placeholder="ABC123"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
              />
              <Field
                label="Your name"
                value={name}
                onChangeText={setName}
                placeholder="How the salon should greet you"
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
                label={busy ? 'Joining…' : salonName ? `Join ${salonName}` : 'Join salon'}
                onPress={() => void submit()}
                loading={busy}
                size="lg"
                style={{ marginTop: space(2) }}
              />
            </Card>

            <Text style={styles.hint}>
              Already joined? Sign in with your mobile number and the salon PIN.
            </Text>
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
  content: { paddingHorizontal: space(4), paddingTop: space(2), gap: space(3) },
  back: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: space(2) },
  backText: { fontFamily: font.family.bodyMedium, fontSize: font.size.sm, color: colors.ink700 },
  title: {
    fontFamily: font.family.display,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: font.weight.semibold,
    color: colors.ink900,
    letterSpacing: -0.8,
    marginTop: space(2),
  },
  subtitle: { fontFamily: font.family.body, fontSize: 14, lineHeight: 21, color: colors.ink500, marginTop: -space(1) },
  panel: { padding: space(4), gap: space(3) },
  hint: { fontFamily: font.family.body, fontSize: font.size.xs, lineHeight: 17, color: colors.ink400 },
});
