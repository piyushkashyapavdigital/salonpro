/**
 * Today — the floor screen. It answers one question: who is in the chair now,
 * who is next, and what needs a decision. Analytics live under Reports.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { admin } from '../../shared/endpoints';
import { errorMessage, useAsync } from '../../shared/hooks';
import { Badge, Banner, Button, Card, Empty, Loading, SectionTitle } from '../../shared/components';
import { colors, font, radius, space, statusColors, STATUS_LABEL } from '../../shared/theme';
import { formatDate, formatMoney, formatTime12, isoDate } from '../../core';
import type { Appointment } from '../../core';

function greetingNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function nextStepFor(status: string): { label: string; next: string } | null {
  if (status === 'booked') return { label: 'Confirm booking', next: 'confirmed' };
  if (status === 'confirmed') return { label: 'Check in', next: 'checked_in' };
  if (status === 'checked_in') return { label: 'Start service', next: 'in_progress' };
  return null;
}

export function OverviewScreen() {
  const navigation = useNavigation<any>();
  const [today] = useState(() => isoDate());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const me = useAsync(() => admin.me(), []);
  const list = useAsync(() => admin.appointments({ date: today }), [today]);

  const rows = useMemo(
    () =>
      [...(list.data?.appointments ?? [])].sort((a, b) =>
        (a.date + a.startTime).localeCompare(b.date + b.startTime),
      ),
    [list.data],
  );

  const live = rows.filter((a) => a.status === 'in_progress' || a.status === 'checked_in');
  const upcoming = rows.filter(
    (a) => a.status === 'booked' || a.status === 'confirmed' || a.status === 'checked_in' || a.status === 'in_progress',
  );
  const focus: Appointment | undefined = live[0] ?? upcoming[0];
  const focusIsNow = focus ? focus.status === 'in_progress' || focus.status === 'checked_in' : false;

  const needsAttention = useMemo(() => {
    const unpaid = rows.filter(
      (a) => a.status === 'completed' && a.paymentStatus !== 'paid' && a.paidAmount < a.totalAmount,
    );
    const unconfirmed = rows.filter((a) => a.status === 'booked');
    return [
      ...unpaid.slice(0, 3).map((a) => ({ appointment: a, kind: 'unpaid' as const })),
      ...unconfirmed.slice(0, 3).map((a) => ({ appointment: a, kind: 'booked' as const })),
    ];
  }, [rows]);

  const firstName = me.data?.user?.name?.trim().split(/\s+/)[0] ?? 'there';
  const salonName = me.data?.salon?.name ?? '';
  const visitsLabel = `${rows.length} visit${rows.length === 1 ? '' : 's'} today`;

  const changeStatus = async (appointment: Appointment, next: string, doneText: string) => {
    setBusyId(appointment.id);
    setNotice(null);
    try {
      await admin.setAppointmentStatus(appointment.id, { status: next });
      setNotice({ tone: 'success', text: doneText });
      await list.reload();
    } catch (e) {
      setNotice({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusyId(null);
    }
  };

  const focusStep = focus ? nextStepFor(focus.status) : null;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={() => {
              me.refresh();
              list.refresh();
            }}
            tintColor={colors.brand500}
          />
        }
      >
        {/* Page head */}
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>{greetingNow()}</Text>
            <Text style={styles.title}>{firstName}.</Text>
            <Text style={styles.sub}>
              {formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}
              {salonName ? ` · ${salonName}` : ''} · {visitsLabel}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => navigation.navigate('WalkIn')}
            style={({ pressed }) => [styles.primaryPill, pressed && styles.pressed]}
          >
            <MaterialIcons name="add" size={18} color={colors.canvas} />
            <Text style={styles.primaryPillText}>Add walk-in</Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('Schedule')}
            style={({ pressed }) => [styles.outlinePill, pressed && styles.pressed]}
          >
            <Text style={styles.outlinePillText}>Schedule</Text>
          </Pressable>
        </View>

        {notice ? (
          <Banner
            tone={notice.tone}
            message={notice.text}
            action="Dismiss"
            onAction={() => setNotice(null)}
          />
        ) : null}
        {list.error ? (
          <Banner tone="error" message={list.error} action="Try again" onAction={list.reload} />
        ) : null}

        {list.loading && !list.data ? (
          <Loading label="Loading today…" />
        ) : (
          <>
            {/* Focus card */}
            {focus ? (
              <View style={styles.focus}>
                <View style={styles.focusTop}>
                  <Text style={styles.focusKicker}>{focusIsNow ? 'In the chair now' : 'Next up today'}</Text>
                  <Badge label={STATUS_LABEL[focus.status] ?? focus.status} {...statusColors(focus.status)} />
                </View>
                <Text style={styles.focusTime}>{formatTime12(focus.startTime)}</Text>
                <Text style={styles.focusUntil}>
                  until {formatTime12(focus.endTime)} · {focus.durationMinutes} min
                </Text>
                <Text style={styles.focusName}>{focus.customerName}</Text>
                <Text style={styles.focusServices} numberOfLines={2}>
                  {focus.services.map((s) => s.name).join(', ')}
                  {focus.staffName ? ` · with ${focus.staffName}` : ''}
                </Text>
                <View style={styles.focusFoot}>
                  <Text style={styles.focusAmount}>{formatMoney(focus.totalAmount)}</Text>
                  <Text style={styles.focusPay}>
                    {focus.paymentStatus === 'paid' ? 'Paid' : `${formatMoney(focus.paidAmount)} paid`}
                  </Text>
                </View>
                <View style={styles.focusActions}>
                  {focusStep ? (
                    <Pressable
                      disabled={busyId === focus.id}
                      onPress={() =>
                        changeStatus(
                          focus,
                          focusStep.next,
                          `${focus.customerName} → ${STATUS_LABEL[focusStep.next] ?? focusStep.next}.`,
                        )
                      }
                      style={({ pressed }) => [
                        styles.focusPrimary,
                        pressed && styles.pressed,
                        busyId === focus.id && styles.dim,
                      ]}
                    >
                      <Text style={styles.focusPrimaryText}>
                        {busyId === focus.id ? 'Saving…' : focusStep.label}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => navigation.navigate('AppointmentDetail', { id: focus.id })}
                    style={({ pressed }) => [styles.focusGhost, pressed && styles.pressed]}
                  >
                    <Text style={styles.focusGhostText}>Open visit</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Card>
                <Empty
                  icon="✂️"
                  title="No visits booked today"
                  message="Add a walk-in when someone walks through the door, or open the calendar to plan ahead."
                  action="Add a walk-in"
                  onAction={() => navigation.navigate('WalkIn')}
                />
              </Card>
            )}

            {/* Needs attention */}
            {needsAttention.length > 0 ? (
              <>
                <SectionTitle title="Needs attention" />
                <Card padded={false}>
                  {needsAttention.map(({ appointment, kind }, index) => (
                    <View key={`${kind}-${appointment.id}`} style={[styles.attRow, index > 0 && styles.dividerTop]}>
                      <Pressable
                        style={{ flex: 1 }}
                        onPress={() => navigation.navigate('AppointmentDetail', { id: appointment.id })}
                      >
                        <Text style={styles.attTitle}>
                          {kind === 'unpaid'
                            ? `${appointment.customerName} has ${formatMoney(appointment.totalAmount - appointment.paidAmount)} due`
                            : `${appointment.customerName} has not confirmed yet`}
                        </Text>
                        <Text style={styles.attSub}>
                          {formatTime12(appointment.startTime)} · {appointment.services.map((s) => s.name).join(', ')}
                        </Text>
                      </Pressable>
                      {kind === 'booked' ? (
                        <Pressable
                          disabled={busyId === appointment.id}
                          onPress={() => changeStatus(appointment, 'confirmed', `${appointment.customerName} is confirmed.`)}
                          style={({ pressed }) => [styles.smallPill, pressed && styles.pressed]}
                        >
                          <Text style={styles.smallPillText}>
                            {busyId === appointment.id ? '…' : 'Confirm'}
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={() => navigation.navigate('AppointmentDetail', { id: appointment.id })}
                          style={({ pressed }) => [styles.smallPill, pressed && styles.pressed]}
                        >
                          <Text style={styles.smallPillText}>Collect</Text>
                        </Pressable>
                      )}
                    </View>
                  ))}
                </Card>
              </>
            ) : null}

            {/* Today's line-up */}
            <SectionTitle title="Today's line-up" action={`${rows.length} total`} />
            {rows.length === 0 ? (
              <Card>
                <Empty icon="📅" title="Line-up is clear" message="Bookings for today will list here in time order." />
              </Card>
            ) : (
              <Card padded={false}>
                {rows.map((appointment, index) => {
                  const paid = appointment.paymentStatus === 'paid';
                  return (
                    <Pressable
                      key={appointment.id}
                      onPress={() => navigation.navigate('AppointmentDetail', { id: appointment.id })}
                      style={({ pressed }) => [styles.lineRow, index > 0 && styles.dividerTop, pressed && styles.rowPressed]}
                    >
                      <View style={styles.timeCol}>
                        <Text style={styles.timeMain} numberOfLines={1}>
                          {formatTime12(appointment.startTime)}
                        </Text>
                        <Text style={styles.timeSub}>{appointment.durationMinutes} min</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.lineHead}>
                          <Text style={styles.lineName} numberOfLines={1}>
                            {appointment.customerName}
                          </Text>
                          <Badge
                            label={STATUS_LABEL[appointment.status] ?? appointment.status}
                            {...statusColors(appointment.status)}
                          />
                        </View>
                        <Text style={styles.lineMeta} numberOfLines={1}>
                          {appointment.services.map((s) => s.name).join(', ')}
                          {appointment.staffName ? ` · ${appointment.staffName}` : ''}
                        </Text>
                      </View>
                      <View style={styles.amountCol}>
                        <Text style={styles.lineAmount}>{formatMoney(appointment.totalAmount)}</Text>
                        <Text style={[styles.linePay, { color: paid ? colors.mint : colors.amber }]}>
                          {paid ? 'Paid' : 'Due'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </Card>
            )}

            {/* Quick actions */}
            <SectionTitle title="Quick actions" />
            <Card padded={false}>
              {[
                { icon: 'person-add', title: 'Add walk-in', hint: 'Seat someone without a booking', go: () => navigation.navigate('WalkIn') },
                { icon: 'event-available', title: 'Today’s calendar', hint: 'See and manage every visit', go: () => navigation.navigate('Schedule') },
                { icon: 'content-cut', title: 'Services', hint: 'Prices, durations and menu', go: () => navigation.navigate('Services') },
                { icon: 'insights', title: 'Reports', hint: 'Revenue, trends and team numbers', go: () => navigation.navigate('Analytics') },
                { icon: 'payments', title: 'Money', hint: 'Payments, dues and salon cash', go: () => navigation.navigate('Money') },
              ].map((item, index) => (
                <Pressable
                  key={item.title}
                  onPress={item.go}
                  style={({ pressed }) => [styles.quickRow, index > 0 && styles.dividerTop, pressed && styles.rowPressed]}
                >
                  <View style={styles.quickIcon}>
                    <MaterialIcons name={item.icon} size={19} color={colors.brand700} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.quickTitle}>{item.title}</Text>
                    <Text style={styles.quickHint}>{item.hint}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color={colors.ink300} />
                </Pressable>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: space(5), paddingBottom: space(10), gap: space(3) },
  head: { flexDirection: 'row', alignItems: 'flex-start' },
  greeting: { fontFamily: font.family.bodyMedium, fontSize: 13, color: colors.ink500 },
  title: {
    fontFamily: font.family.display,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.1,
    color: colors.ink900,
    marginTop: 2,
  },
  sub: { fontFamily: font.family.body, fontSize: 13, color: colors.ink500, marginTop: 6, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: space(2), marginTop: space(1) },
  primaryPill: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.ink900,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryPillText: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.canvas },
  outlinePill: {
    height: 44,
    paddingHorizontal: space(5),
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlinePillText: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  dim: { opacity: 0.55 },

  focus: {
    backgroundColor: colors.ink900,
    borderRadius: radius.xl,
    padding: space(5),
    marginTop: space(1),
  },
  focusTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  focusKicker: {
    fontFamily: font.family.bodyMedium,
    fontSize: 12,
    color: colors.brand200,
  },
  focusTime: {
    fontFamily: font.family.display,
    fontSize: 54,
    lineHeight: 56,
    letterSpacing: -1.6,
    color: colors.canvas,
    marginTop: space(3),
  },
  focusUntil: { fontFamily: font.family.body, fontSize: 13, color: 'rgba(242,243,240,0.62)', marginTop: 2 },
  focusName: {
    fontFamily: font.family.bodyBold,
    fontSize: 19,
    color: colors.canvas,
    marginTop: space(4),
  },
  focusServices: {
    fontFamily: font.family.body,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(242,243,240,0.72)',
    marginTop: 3,
  },
  focusFoot: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: space(3) },
  focusAmount: { fontFamily: font.family.display, fontSize: 20, color: colors.canvas, letterSpacing: -0.3 },
  focusPay: { fontFamily: font.family.bodyMedium, fontSize: 12, color: 'rgba(242,243,240,0.62)' },
  focusActions: { flexDirection: 'row', gap: space(2), marginTop: space(4) },
  focusPrimary: {
    height: 42,
    paddingHorizontal: space(5),
    borderRadius: radius.pill,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusPrimaryText: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },
  focusGhost: {
    height: 42,
    paddingHorizontal: space(4),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(242,243,240,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusGhostText: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.canvas },

  dividerTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  rowPressed: { backgroundColor: colors.ink50 },

  attRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3.5) },
  attTitle: { fontFamily: font.family.bodyMedium, fontSize: 14, color: colors.ink900, lineHeight: 19 },
  attSub: { fontFamily: font.family.body, fontSize: 12, color: colors.ink500, marginTop: 2 },
  smallPill: {
    height: 34,
    paddingHorizontal: space(4),
    borderRadius: radius.pill,
    backgroundColor: colors.ink900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPillText: { fontFamily: font.family.bodyBold, fontSize: 12, color: colors.canvas },

  lineRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3.5) },
  timeCol: { width: 68 },
  timeMain: { fontFamily: font.family.display, fontSize: 15, letterSpacing: -0.2, color: colors.ink900 },
  timeSub: { fontFamily: font.family.body, fontSize: 11, color: colors.ink500, marginTop: 2 },
  lineHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  lineName: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900, flexShrink: 1 },
  lineMeta: { fontFamily: font.family.body, fontSize: 12, color: colors.ink500, marginTop: 2 },
  amountCol: { alignItems: 'flex-end' },
  lineAmount: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },
  linePay: { fontFamily: font.family.bodyMedium, fontSize: 11, marginTop: 2 },

  quickRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3.5) },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: { fontFamily: font.family.bodyBold, fontSize: 14, color: colors.ink900 },
  quickHint: { fontFamily: font.family.body, fontSize: 12, color: colors.ink500, marginTop: 1 },
});
