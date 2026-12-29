/**
 * Where the phone points. Reachable before sign-in (the card is on the sign-in
 * screen) and afterwards from Profile, because "the app cannot reach the salon"
 * is the one problem a customer can actually fix themselves.
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { Card, Screen } from '../shared/components';
import { ServerCard, CurrentServerLine } from '../shared/ServerCard';
import { colors, font, space } from '../shared/theme';
import { isLocalMode } from '../shared/api';

export function ServerSettingsScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const [, setTick] = useState(0);
  return (
    <Screen
      header={
        <View style={styles.head}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
            <MaterialIcons name="arrow-back" size={22} color={colors.ink800} />
          </Pressable>
          <Text style={styles.title}>Server address (optional)</Text>
        </View>
      }
    >
      <Card>
        <CurrentServerLine />
      </Card>
      <ServerCard onSaved={() => setTick((value) => value + 1)} />
      <Card>
        <Text style={styles.heading}>{isLocalMode() ? 'Working offline on this phone' : 'Using a salon server'}</Text>
        <Text style={styles.body}>
          By default the app needs no server: salons, bookings, wallets and payments are saved on this phone. Leave the address
          empty to stay offline.
        </Text>
        <Text style={styles.body}>
          If you have a SalonPro server running on the salon's own computer, enter the address it shows (for example
          192.168.1.34:4000) while the phone is on the same Wi-Fi. A hosted server uses an https:// address.
        </Text>
        <Text style={styles.body}>
          Changing the address only affects this phone.
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  title: { fontSize: font.size.xl, fontWeight: font.weight.bold, color: colors.ink900 },
  heading: { fontSize: font.size.md, fontWeight: font.weight.bold, color: colors.ink900 },
  body: { fontSize: font.size.sm, color: colors.ink500, lineHeight: 20, marginTop: space(2) },
});
