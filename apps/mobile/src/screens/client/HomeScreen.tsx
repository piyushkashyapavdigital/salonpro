/**
 * Customer home. One call (`GET /customer/home`) feeds the whole screen:
 * next visit, wallet, loyalty, popular services and live offers.
 */
import React, { useCallback } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../shared/auth';
import { customer } from '../../shared/endpoints';
import { useAsync } from '../../shared/hooks';
import { Badge, Banner, Button, Card, Empty, Loading, SectionTitle } from '../../shared/components';
import { colors, font, radius, space, statusColors, STATUS_LABEL } from '../../shared/theme';
import { formatDate, formatMoney, formatTime12 } from '../../core';

function greetingNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomeScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const home = useAsync(() => customer.home(), []);
  const homeData = home.data;
  const refresh = useCallback(() => home.refresh(), [home]);

  if (home.loading && !homeData) return <Loading label="Loading your salon…" />;

  const firstName = (user?.name ?? homeData?.profile.name ?? 'there').trim().split(/\s+/)[0];
  const wallet = homeData?.wallet;
  const next = homeData?.upcoming?.[0];
  const offers = homeData?.offers ?? [];
  const popular = homeData?.popular ?? [];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={home.refreshing} onRefresh={refresh} tintColor={colors.brand500} />}
      >
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>{greetingNow()},</Text>
            <Text style={styles.title}>{firstName}.</Text>
            <Text style={styles.sub}>
              {homeData?.visitsThisMonth
                ? `${homeData.visitsThisMonth} ${homeData.visitsThisMonth === 1 ? 'visit' : 'visits'} this month`
                : 'Ready for a fresh look?'}
            </Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
            hitSlop={8}
          >
            <MaterialIcons name="notifications-none" size={20} color={colors.ink900} />
          </Pressable>
        </View>

        {home.error ? <Banner tone="error" title="Could not load" message={home.error} action="Try again" onAction={refresh} /> : null}
        {homeData?.birthdayReward ? (
          <Banner tone="success" title="Happy birthday!" message="A birthday reward is waiting in your wallet." />
        ) : null}

        {/* Next visit */}
        {next ? (
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <Text style={styles.heroKicker}>Your next visit</Text>
              <Badge label={STATUS_LABEL[next.status] ?? next.status} {...statusColors(next.status)} />
            </View>
            <Text style={styles.heroDay}>{formatDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            <Text style={styles.heroTime}>
              {formatTime12(next.startTime)} – {formatTime12(next.endTime)}
            </Text>
            <View style={styles.heroDivider} />
            {next.services.map((service) => (
              <View key={service.serviceId} style={styles.serviceLine}>
                <Text style={styles.heroService} numberOfLines={1}>
                  {service.name}
                </Text>
                <Text style={styles.heroPrice}>{formatMoney(service.price)}</Text>
              </View>
            ))}
            {next.staffName ? <Text style={styles.heroStaff}>with {next.staffName}</Text> : null}
            <View style={styles.heroFoot}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroTotal}>{formatMoney(next.totalAmount)}</Text>
                <Text style={styles.heroPay}>
                  {next.paymentStatus === 'paid' ? 'Paid' : `${formatMoney(next.paidAmount)} paid`}
                </Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate('VisitDetail', { id: next.id })}
                style={({ pressed }) => [styles.heroBtn, pressed && styles.pressed]}
              >
                <Text style={styles.heroBtnText}>Open visit</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Card>
            <View style={styles.emptyWrap}>
              <View style={styles.emptyIcon}>
                <MaterialIcons name="event-available" size={22} color={colors.brand700} />
              </View>
              <Text style={styles.emptyTitle}>Nothing booked yet.</Text>
              <Text style={styles.emptyText}>Pick a service and a time that suits you. It takes a few taps.</Text>
              <Button label="Book a visit" onPress={() => navigation.navigate('Book')} style={{ marginTop: space(3), alignSelf: 'stretch' }} />
            </View>
          </Card>
        )}

        {/* Wallet */}
        <Pressable
          onPress={() => navigation.navigate('Wallet')}
          style={({ pressed }) => [styles.wallet, pressed && styles.pressed]}
        >
          <View style={styles.walletHead}>
            <Text style={styles.walletLabel}>Wallet</Text>
            <View style={styles.topUp}>
              <MaterialIcons name="add" size={14} color={colors.brand700} />
              <Text style={styles.topUpText}>Top up</Text>
            </View>
          </View>
          <Text style={styles.walletValue}>{formatMoney(wallet?.totalBalance ?? 0)}</Text>
          <Text style={styles.walletSplit}>
            {formatMoney(wallet?.cashBalance ?? 0)} purchased · {formatMoney(wallet?.bonusBalance ?? 0)} bonus
          </Text>
          {homeData?.loyaltyEnabled ? (
            <View style={styles.loyalty}>
              <MaterialIcons name="stars" size={14} color={colors.amber} />
              <Text style={styles.loyaltyText}>
                {homeData.loyalty.points} loyalty points
                {homeData.loyalty.lifetimePoints ? ` · ${homeData.loyalty.lifetimePoints} earned so far` : ''}
              </Text>
            </View>
          ) : null}
        </Pressable>

        {/* Popular services */}
        <SectionTitle title="Popular services" action="All services" onAction={() => navigation.navigate('Book')} />
        {popular.length === 0 ? (
          <Card>
            <Empty icon="✂️" title="No services yet" message="The salon menu will appear here." action="Open booking" onAction={() => navigation.navigate('Book')} />
          </Card>
        ) : (
          <Card padded={false}>
            {popular.map((service, index) => (
              <Pressable
                key={service.id}
                onPress={() => navigation.navigate('Book', { serviceId: service.id })}
                style={({ pressed }) => [styles.row, index > 0 && styles.dividerTop, pressed && styles.rowPressed]}
              >
                <View style={styles.rowIcon}>
                  <MaterialIcons name="content-cut" size={17} color={colors.brand700} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {service.name}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {service.durationMinutes} min
                    {service.bookings ? ` · ${service.bookings} booked` : ''}
                  </Text>
                </View>
                <Text style={styles.rowPrice}>{formatMoney(service.price)}</Text>
                <MaterialIcons name="chevron-right" size={18} color={colors.ink300} />
              </Pressable>
            ))}
          </Card>
        )}

        {/* Offers */}
        {offers.length > 0 ? (
          <>
            <SectionTitle title="Offers for you" action="See all" onAction={() => navigation.navigate('Offers')} />
            <Card padded={false}>
              {offers.slice(0, 3).map((coupon, index) => (
                <View key={coupon.id} style={[styles.offerRow, index > 0 && styles.dividerTop]}>
                  <View style={styles.codeChip}>
                    <Text style={styles.codeText}>{coupon.code}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.offerTitle}>
                      {coupon.type === 'percent' ? `${coupon.value}% off` : `${formatMoney(coupon.value)} off`}
                    </Text>
                    <Text style={styles.offerSub} numberOfLines={2}>
                      {coupon.description}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: space(5), paddingBottom: space(10), gap: space(3) },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3) },
  greeting: { fontFamily: font.family.bodyMedium, fontSize: 13, color: colors.ink500 },
  title: {
    fontFamily: font.family.display,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.1,
    color: colors.ink900,
    marginTop: 2,
  },
  sub: { fontFamily: font.family.body, fontSize: 13, color: colors.ink500, marginTop: 6 },
  bell: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.94 },

  hero: { backgroundColor: colors.ink900, borderRadius: radius.xl, padding: space(5), marginTop: space(1) },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroKicker: { fontFamily: font.family.bodyMedium, fontSize: 12, color: colors.brand200 },
  heroDay: {
    fontFamily: font.family.display,
    fontSize: 28,
    lineHeight: 30,
    letterSpacing: -0.7,
    color: colors.canvas,
    marginTop: space(3),
  },
  heroTime: { fontFamily: font.family.bodyMedium, fontSize: 15, color: 'rgba(242,243,240,0.82)', marginTop: 4 },
  heroDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(242,243,240,0.14)', marginVertical: space(3) },
  serviceLine: { flexDirection: 'row', justifyContent: 'space-between', gap: space(3), marginBottom: 6 },
  heroService: { fontFamily: font.family.body, fontSize: 14, color: 'rgba(242,243,240,0.86)', flex: 1 },
  heroPrice: { fontFamily: font.family.bodyMedium, fontSize: 14, color: colors.canvas },
  heroStaff: { fontFamily: font.family.body, fontSize: 12, color: 'rgba(242,243,240,0.58)', marginTop: 2 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: space(3), marginTop: space(4) },
  heroTotal: { fontFamily: font.family.display, fontSize: 22, letterSpacing: -0.4, color: colors.canvas },
  heroPay: { fontFamily: font.family.body, fontSize: 12, color: 'rgba(242,243,240,0.6)', marginTop: 2 },
  heroBtn: {
    height: 42,
    paddingHorizontal: space(5),
    borderRadius: radius.pill,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBtnText: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },

  emptyWrap: { alignItems: 'center', paddingVertical: space(3) },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(2),
  },
  emptyTitle: { fontFamily: font.family.display, fontSize: 24, letterSpacing: -0.5, color: colors.ink900 },
  emptyText: {
    fontFamily: font.family.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink500,
    textAlign: 'center',
    marginTop: 4,
  },

  wallet: {
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space(4),
    marginTop: space(1),
  },
  walletHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  walletLabel: { fontFamily: font.family.bodyMedium, fontSize: 12, color: colors.ink500 },
  topUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.brand50,
    borderRadius: radius.pill,
    paddingHorizontal: space(2.5),
    paddingVertical: 4,
  },
  topUpText: { fontFamily: font.family.bodyBold, fontSize: 12, color: colors.brand700 },
  walletValue: {
    fontFamily: font.family.display,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -0.8,
    color: colors.ink900,
    marginTop: space(2),
  },
  walletSplit: { fontFamily: font.family.body, fontSize: 12, color: colors.ink500, marginTop: 4 },
  loyalty: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: space(3) },
  loyaltyText: { fontFamily: font.family.bodyMedium, fontSize: 12, color: colors.ink700 },

  dividerTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  rowPressed: { backgroundColor: colors.ink50 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3.5) },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: font.family.bodyMedium, fontSize: 14, color: colors.ink900 },
  rowMeta: { fontFamily: font.family.body, fontSize: 12, color: colors.ink500, marginTop: 2 },
  rowPrice: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },

  offerRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3.5) },
  codeChip: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.brand300,
    backgroundColor: colors.brand50,
    paddingHorizontal: space(2.5),
    paddingVertical: space(1.5),
  },
  codeText: { fontFamily: font.family.mono, fontSize: 11, color: colors.brand700 },
  offerTitle: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },
  offerSub: { fontFamily: font.family.body, fontSize: 12, lineHeight: 17, color: colors.ink500, marginTop: 2 },
});
