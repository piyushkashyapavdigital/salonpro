/**
 * The wallet: what is in it, how to top up, and every movement of money.
 *
 * Recharge goes through the server's order endpoint and is only reported as paid
 * after the server verifies the payment (or, on a simulated server, after the
 * simulated signature passes the very same verification).
 */
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from '../../shared/components';
import { customer, payments } from '../../shared/endpoints';
import { isLocalMode } from '../../shared/api';
import { startCheckout } from '../../shared/checkout';
import { errorMessage, useAsync } from '../../shared/hooks';
import { useAuth } from '../../shared/auth';
import { AppSheet, Badge, Banner, Button, Card, Empty, Field, Loading, SectionTitle, StatTile, type SheetRequest } from '../../shared/components';
import { colors, font, gradients, label, radius, shadow, space } from '../../shared/theme';
import { formatDateTime, formatMoney, formatMoneyShort, rupeesToPaise } from '../../core';

export function WalletScreen() {
  const { refresh } = useAuth();
  const wallet = useAsync(() => customer.wallet(), []);
  const [busyOffer, setBusyOffer] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [sheet, setSheet] = useState<SheetRequest | null>(null);

  /**
   * Top up the wallet.
   *
   * The `offerId` is what makes the server add the bonus: both the amount to pay
   * and the bonus come from the salon's offer on the server, never from the app.
   * A custom top-up (no offer) adds exactly the amount that was paid.
   */
  const recharge = async (params: { key: string; amount: number; bonus: number; label: string; offerId?: string }) => {
    setBusyOffer(params.key);
    setMessage(null);
    try {
      const order = await payments.createOrder({
        purpose: 'wallet_recharge',
        amount: params.amount,
        ...(params.offerId ? { offerId: params.offerId } : {}),
      });
      const outcome = await startCheckout(order);
      if (outcome.status === 'paid') {
        const total = params.amount + params.bonus;
        setMessage({
          tone: 'success',
          text:
            params.bonus > 0
              ? `Added ${formatMoney(total)} — ${formatMoney(params.amount)} paid + ${formatMoney(params.bonus)} bonus (${params.label}). ${outcome.message}`
              : `Added ${formatMoney(total)} to your wallet (${params.label}). ${outcome.message}`,
        });
        await wallet.reload();
        await refresh();
      } else {
        setMessage({ tone: outcome.status === 'cancelled' ? 'info' : 'error', text: outcome.message });
      }
    } catch (err) {
      setMessage({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusyOffer(null);
    }
  };

  /** A customer-chosen top-up, with no bonus attached. */
  const rechargeCustom = () => {
    const rupees = Number(customAmount.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(rupees) || rupees < 100) {
      setMessage({ tone: 'error', text: 'Enter an amount of ₹100 or more.' });
      return;
    }
    void recharge({ key: 'custom', amount: rupeesToPaise(rupees), bonus: 0, label: 'Custom top-up' });
  };

  const explain = () => {
    const data = wallet.data;
    setSheet({
      tone: 'info',
      title: 'How your wallet works',
      message:
        data?.terms?.join('\n\n') ??
        'Bonus value is spent before purchased value unless the salon has configured otherwise. Purchased value never expires.',
    });
  };

  if (wallet.loading && !wallet.data) return <Loading label="Opening your wallet…" />;

  const data = wallet.data;
  const balance = data?.wallet;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={wallet.refreshing} onRefresh={wallet.refresh} tintColor={colors.brand500} />}
      >
        <LinearGradient colors={gradients.header as unknown as string[]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Text style={styles.heroLabel}>Salon wallet</Text>
          <Text style={styles.heroValue}>{formatMoney(balance?.totalBalance ?? 0)}</Text>
          <View style={styles.heroSplit}>
            <View>
              <Text style={styles.splitLabel}>Purchased</Text>
              <Text style={styles.splitValue}>{formatMoney(balance?.cashBalance ?? 0)}</Text>
            </View>
            <View>
              <Text style={styles.splitLabel}>Bonus</Text>
              <Text style={styles.splitValue}>{formatMoney(balance?.bonusBalance ?? 0)}</Text>
            </View>
            <Pressable onPress={explain} style={styles.infoButton} hitSlop={8}>
              <MaterialIcons name="info-outline" size={18} color={colors.white} />
            </Pressable>
          </View>
        </LinearGradient>

        <View style={styles.stack}>
          {wallet.error ? <Banner tone="error" message={wallet.error} action="Try again" onAction={wallet.reload} /> : null}
          {message ? <Banner tone={message.tone === 'info' ? 'info' : message.tone} message={message.text} /> : null}

          {data?.spendingOrder?.length ? (
            <Banner
              tone="info"
              message={`Spending order at this salon: ${data.spendingOrder.map((type) => (type === 'bonus' ? 'bonus first' : 'purchased value')).join(', then ')}.`}
            />
          ) : null}

          <SectionTitle title="Top up & get more" />
          {(data?.offers.length ?? 0) === 0 ? (
            <Card>
              <Empty icon="🎁" title="No recharge offers" message="This salon has not published any top-up offers right now." />
            </Card>
          ) : (
            <View style={styles.offerList}>
              {data!.offers.map((offer) => (
                <View key={offer.id} style={styles.offerCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.offerLabel}>{offer.label}</Text>
                    <Text style={styles.offerTotal}>Pay {formatMoney(offer.payAmount)}</Text>
                    <Text style={styles.offerBonus}>
                      + {formatMoney(offer.bonusAmount)} bonus · worth {formatMoney(offer.totalValue)}
                    </Text>
                  </View>
                  <Button
                    label={busyOffer === offer.id ? 'Adding…' : `Pay ${formatMoney(offer.payAmount)}`}
                    size="sm"
                    onPress={() =>
                      void recharge({
                        key: offer.id,
                        amount: offer.payAmount,
                        bonus: offer.bonusAmount,
                        label: offer.label,
                        offerId: offer.id,
                      })
                    }
                    loading={busyOffer === offer.id}
                    disabled={!!busyOffer && busyOffer !== offer.id}
                  />
                </View>
              ))}
            </View>
          )}

          <Card>
            <View style={styles.customHead}>
              <MaterialIcons name="add-card" size={18} color={colors.brand700} />
              <Text style={styles.customTitle}>Add your own amount</Text>
            </View>
            <Text style={styles.customNote}>
              Top up any amount from ₹100. The offers above add bonus value; a custom top-up adds exactly what you pay.
            </Text>
            <Field
              label="Amount (₹)"
              value={customAmount}
              onChangeText={(text) => setCustomAmount(text.replace(/[^\d]/g, '').slice(0, 7))}
              keyboardType="number-pad"
              placeholder="500"
              hint="Minimum ₹100."
            />
            <Button
              label={busyOffer === 'custom' ? 'Opening…' : 'Add money to wallet'}
              onPress={rechargeCustom}
              loading={busyOffer === 'custom'}
              disabled={!!busyOffer && busyOffer !== 'custom'}
              style={{ marginTop: space(3) }}
            />
          </Card>

          {balance ? (
            <Card>
              <View style={styles.statsRow}>
                <StatTile label="Visits paid" value={String(data?.transactions.filter((t) => t.type === 'spend').length ?? 0)} />
                <StatTile label="Bonus earned" value={formatMoneyShort(data?.wallet.bonusBalance ?? 0)} tone={colors.mint} />
                <StatTile
                  label="Expiry"
                  value={data?.bonusExpiryDays ? `${data.bonusExpiryDays} days` : 'None'}
                  sub="Purchased value never expires"
                />
              </View>
            </Card>
          ) : null}

          <SectionTitle title="Recent activity" />
          {(data?.transactions.length ?? 0) === 0 ? (
            <Card>
              <Empty icon="🧾" title="No wallet activity yet" message="Recharges, salon payments and referral rewards appear here." />
            </Card>
          ) : (
            <Card>
              {data!.transactions.map((transaction, index) => (
                <View key={transaction.id} style={[styles.txRow, index > 0 && styles.txRowBorder]}>
                  <View style={[styles.txIcon, { backgroundColor: transaction.amount >= 0 ? colors.mintSoft : colors.brand50 }]}>
                    <MaterialIcons
                      name={transaction.amount >= 0 ? 'south-west' : 'north-east'}
                      size={16}
                      color={transaction.amount >= 0 ? colors.mint : colors.brand700}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>{transaction.reason ?? transaction.type.replace(/_/g, ' ')}</Text>
                    <Text style={styles.txMeta}>
                      {formatDateTime(transaction.createdAt)} · {transaction.balanceType === 'bonus' ? 'bonus' : 'purchased'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: space(1) }}>
                    <Text style={[styles.txAmount, { color: transaction.amount >= 0 ? colors.mint : colors.ink800 }]}>
                      {transaction.amount >= 0 ? '+' : '−'}
                      {formatMoney(Math.abs(transaction.amount))}
                    </Text>
                    {transaction.status !== 'posted' ? (
                      <Badge
                        label={transaction.status}
                        bg={transaction.status === 'pending' ? colors.amberSoft : colors.ink100}
                        fg={transaction.status === 'pending' ? colors.amber : colors.ink600}
                      />
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
          )}

          <Text style={styles.footnote}>
            {isLocalMode()
              ? 'Balances are worked out from the wallet records saved on this phone: every line above is a recorded movement, never an edited number.'
              : 'Balances are derived from an append-only ledger on the server: every line above is a recorded movement, never an edited number.'}
          </Text>
        </View>
      </ScrollView>
      <AppSheet request={sheet} onClose={() => setSheet(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  body: { paddingBottom: space(12) },
  hero: {
    marginHorizontal: space(3),
    marginTop: space(2),
    padding: space(5),
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  heroLabel: { ...label('light'), fontSize: 8, letterSpacing: 1.9 },
  heroValue: {
    color: colors.paper,
    fontFamily: font.family.display,
    fontSize: 46,
    lineHeight: 48,
    letterSpacing: -1.2,
    marginTop: space(2),
  },
  heroSplit: {
    flexDirection: 'row',
    gap: space(8),
    marginTop: space(5),
    paddingTop: space(4),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(251,248,242,0.16)',
    alignItems: 'flex-end',
  },
  splitLabel: { ...label('light'), fontSize: 7.5, letterSpacing: 1.3 },
  splitValue: {
    color: colors.paper,
    fontFamily: font.family.display,
    fontSize: 20,
    lineHeight: 22,
    marginTop: 2,
  },
  infoButton: {
    marginLeft: 'auto',
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(251,248,242,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stack: { padding: space(4), gap: space(3) },
  offerList: { gap: space(2) },
  offerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: space(4),
    ...shadow.card,
  },
  offerLabel: { fontSize: font.size.xs, fontWeight: font.weight.bold, color: colors.brand600, textTransform: 'uppercase', letterSpacing: 0.6 },
  offerTotal: { fontSize: font.size.md, fontWeight: font.weight.bold, color: colors.ink900, marginTop: space(1) },
  offerBonus: { fontSize: font.size.sm, color: colors.mint, fontWeight: font.weight.semibold, marginTop: 2 },
  customHead: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  customTitle: { fontSize: font.size.md, fontWeight: font.weight.bold, color: colors.ink900 },
  customNote: { fontSize: font.size.xs, color: colors.ink500, marginTop: space(1), marginBottom: space(3), lineHeight: 18 },
  statsRow: { flexDirection: 'row', gap: space(3) },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  txRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.ink100 },
  txIcon: { width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: font.size.sm, fontWeight: font.weight.semibold, color: colors.ink800 },
  txMeta: { fontSize: font.size.xs, color: colors.ink400, marginTop: 2 },
  txAmount: { fontSize: font.size.md, fontWeight: font.weight.bold },
  footnote: { fontSize: font.size.xs, color: colors.ink400, lineHeight: 18 },
});
