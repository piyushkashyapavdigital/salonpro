/**
 * Add a salon. Reachable from the sign-in screen ("Add your salon"), from the
 * salon owner's More screen, and (as "New salon") from the Admin workspace.
 *
 * On this phone it creates the salon, a first branch with opening hours, the
 * owner login and the standard wallet top-up offers, then signs the owner in.
 */
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useAuth } from '../shared/auth';
import { auth } from '../shared/endpoints';
import { errorMessage } from '../shared/hooks';
import { Banner, Button, Card, Field } from '../shared/components';
import { colors, font, space } from '../shared/theme';
import type { AuthStackParamList } from '../navigation';

export function AddSalonScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<AuthStackParamList, 'AddSalonAuth'>>();
  const { user, signIn } = useAuth();
  const signedIn = Boolean(user);

  const [salonName, setSalonName] = useState('');
  const [address, setAddress] = useState('');
  const [contact, setContact] = useState('');
  const [branchName, setBranchName] = useState('');
  const [ownerName, setOwnerName] = useState(route.params?.ownerName || (signedIn ? user?.name ?? '' : ''));
  const [ownerPhone, setOwnerPhone] = useState(route.params?.ownerPhone || (signedIn ? user?.phone ?? '' : ''));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    if (salonName.trim().length < 2) {
      setError('Enter the salon name.');
      return;
    }
    if (address.trim().length < 4) {
      setError('Enter the salon address.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setError('Enter the owner name.');
      return;
    }
    const phone = ownerPhone.replace(/\D/g, '').slice(-10);
    if (phone.length !== 10) {
      setError('Enter the owner’s 10 digit mobile number.');
      return;
    }
    setBusy(true);
    try {
      const session = await auth.registerSalon({
        name: salonName.trim(),
        address: address.trim(),
        contact: contact.trim() || null,
        ownerName: ownerName.trim(),
        ownerPhone: phone,
        branchName: branchName.trim() || undefined,
      });
      await signIn(session);
      if (signedIn) {
        const notice = (session as { notice?: string }).notice ?? 'The new salon is ready on this phone.';
        Alert.alert('Salon added', notice, [{ text: 'OK', onPress: () => navigation.goBack() }]);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <SafeAreaView edges={['top']} style={styles.content}>
            <View style={styles.head}>
              <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
                <MaterialIcons name="arrow-back" size={24} color={colors.brand500} />
              </Pressable>
              <Text style={styles.headTitle}>Add salon</Text>
            </View>

            <Text style={styles.title}>Set up your salon</Text>
            <Text style={styles.subtitle}>
              {signedIn
                ? 'Add another salon. With your own mobile number, this Salon login opens the new salon. With another owner’s number, that owner gets a new login.'
                : 'Create your salon and sign in as its owner. Everything is saved on this phone.'}
            </Text>

            {error ? <Banner tone="error" message={error} /> : null}

            <Card style={styles.panel}>
              <Text style={styles.section}>Salon</Text>
              <Field label="Salon name" value={salonName} onChangeText={setSalonName} placeholder="Glow Studio" autoCapitalize="words" />
              <Field
                label="Address"
                value={address}
                onChangeText={setAddress}
                placeholder="12 MG Road, Bengaluru"
                multiline
                numberOfLines={2}
              />
              <Field label="Phone or email (optional)" value={contact} onChangeText={setContact} placeholder="080 4567 8900" />
              <Field
                label="First branch name (optional)"
                value={branchName}
                onChangeText={setBranchName}
                placeholder="Main branch"
              />
            </Card>

            <Card style={styles.panel}>
              <Text style={styles.section}>Owner login</Text>
              <Field label="Owner name" value={ownerName} onChangeText={setOwnerName} placeholder="Nisha Rao" autoCapitalize="words" />
              <Field
                label="Owner mobile number"
                value={ownerPhone}
                onChangeText={(text) => setOwnerPhone(text.replace(/[^\d+\s]/g, ''))}
                placeholder="98765 43210"
                keyboardType="phone-pad"
                maxLength={14}
                hint="Sign in as Salon with this number."
              />
              <Button
                label={busy ? 'Creating salon…' : 'Add salon and continue'}
                onPress={() => void save()}
                loading={busy}
                size="lg"
                style={{ marginTop: space(2) }}
              />
            </Card>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  scroll: { paddingBottom: space(12) },
  content: { paddingHorizontal: space(4), paddingTop: space(2), gap: space(3) },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: space(2) },
  back: { padding: space(1) },
  headTitle: { fontSize: font.size.lg, fontWeight: font.weight.semibold, color: colors.ink900 },
  title: { fontSize: 30, fontWeight: font.weight.bold, color: colors.ink900, letterSpacing: -0.6, marginTop: space(2) },
  subtitle: { fontSize: font.size.md, lineHeight: 22, color: colors.ink500, marginTop: -space(1) },
  panel: { padding: space(4), gap: space(3) },
  section: { fontSize: font.size.sm, fontWeight: font.weight.bold, color: colors.ink500, textTransform: 'uppercase', letterSpacing: 0.6 },
});
