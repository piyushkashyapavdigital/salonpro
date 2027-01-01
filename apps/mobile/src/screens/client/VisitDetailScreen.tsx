/**
 * One visit: where, when, with whom, what it costs — plus the two things a
 * customer actually does here (move it, or cancel it).
 *
 * Moving a visit asks the server for real availability first; cancelling warns
 * about the wallet refund policy in the salon's own words when the visit was
 * wallet-funded.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { getApiBase, isLocalMode } from '../../shared/api';
import { catalog, customer } from '../../shared/endpoints';
import { errorMessage, useAsync } from '../../shared/hooks';
import { AppSheet, Badge, Banner, Button, Card, Chip, Empty, Field, Loading, Row, SectionTitle, type SheetRequest } from '../../shared/components';
import { colors, font, radius, shadow, space, statusColors, STATUS_LABEL } from '../../shared/theme';
import { addDays, formatDate, formatDateLong, formatMoney, formatTime12, isoDate } from '../../core';
import type { RootStackParamList } from '../../navigation';

export function VisitDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'VisitDetail'>>();
  const { id } = route.params;

  const visit = useAsync(() => customer.booking(id), [id]);
  const appointment = visit.data?.appointment;

  const [mode, setMode] = useState<'view' | 'move'>('view');
  const [date, setDate] = useState(isoDate());
  const [busy, setBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [reviewDone, setReviewDone] = useState(false);
  const [sheet, setSheet] = useState<SheetRequest | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(isoDate(), i)), []);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  /** Banners live at the top of the screen, so bring them into view. */
  const showNotice = (text: string | null, isError = false) => {
    if (isError) setError(text);
    else setMessage(text);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const availability = useAsync(
    async () => {
      if (mode !== 'move' || !appointment) return null;
      return catalog.availability({
        branchId: appointment.branchId,
        date,
        serviceIds: appointment.services.map((service) => service.serviceId),
      });
    },
    [mode, date, appointment?.id],
  );

  const reviewState = useAsync(
    async () => (isLocalMode() && appointment?.status === 'completed' ? customer.reviewLink(appointment.id) : null),
    [appointment?.id, appointment?.status],
  );
  const alreadyReviewed = reviewDone || Boolean(reviewState.data?.alreadyReviewed);

  const canChange = appointment && ['booked', 'confirmed'].includes(appointment.status);

  const cancel = () => {
    if (!appointment) return;
    setSheet({
      title: 'Cancel this visit?',
      message:
        appointment.paymentStatus === 'paid'
          ? 'The salon will handle any refund according to its published policy, and the wallet is credited only after the salon approves the refund.'
          : 'The slot is released for other customers.',
      cancelLabel: 'Keep it',
      confirmLabel: 'Cancel visit',
      destructive: true,
      onConfirm: async () => {
        setBusy(true);
        setError(null);
        try {
          await customer.cancel(appointment.id, 'Cancelled from the mobile app');
          showNotice('Cancelled. You can book again any time.');
          await visit.reload();
        } catch (err) {
          showNotice(errorMessage(err), true);
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const openReview = async () => {
    if (!appointment) return;
    setReviewBusy(true);
    setError(null);
    setMessage(null);
    try {
      const link = await customer.reviewLink(appointment.id);
      if (link.alreadyReviewed) {
        showNotice('You already reviewed this visit. Thank you for the feedback.');
        return;
      }
      if (!link.path) {
        showNotice('Could not open the review page. Try again.', true);
        return;
      }
      const url = `${getApiBase().replace(/\/+$/, '')}${link.path}`;
      await Linking.openURL(url);
    } catch (err) {
      showNotice(errorMessage(err), true);
    } finally {
      setReviewBusy(false);
    }
  };

  const submitReview = async () => {
    if (!appointment || rating < 1) return;
    setReviewBusy(true);
    setError(null);
    try {
      await customer.submitReview({ appointmentId: appointment.id, rating, message: reviewText.trim() || undefined });
      setReviewDone(true);
      showNotice('Thank you! Your review is saved.');
    } catch (err) {
      showNotice(errorMessage(err), true);
    } finally {
      setReviewBusy(false);
    }
  };

  const move = async (startTime: string, staffId: string) => {
    if (!appointment) return;
    setBusy(true);
    setError(null);
    try {
      await customer.reschedule(appointment.id, { date, startTime, staffId });
      setMessage(`Moved to ${formatDateLong(date)} at ${formatTime12(startTime)}.`);
      setMode('view');
      await visit.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (visit.loading && !appointment) return <Loading label="Loading the visit…" />;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.head}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <MaterialIcons name="arrow-back" size={22} color={colors.ink800} />
        </Pressable>
        <Text style={styles.title}>Visit</Text>
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {visit.error && !appointment ? <Banner tone="error" message={visit.error} action="Try again" onAction={visit.reload} /> : null}
        {error ? <Banner tone="error" title="That did not work" message={error} /> : null}
        {message ? <Banner tone="success" message={message} /> : null}

        {appointment ? (
          <>
            <Card>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.when}>{formatDateLong(appointment.date)}</Text>
                  <Text style={styles.time}>
                    {formatTime12(appointment.startTime)} – {formatTime12(appointment.endTime)} · {appointment.durationMinutes} min
                  </Text>
                </View>
                <Badge label={STATUS_LABEL[appointment.status] ?? appointment.status} {...statusColors(appointment.status)} />
              </View>

              <View style={styles.services}>
                {appointment.services.map((service) => (
                  <View key={service.serviceId} style={styles.serviceRow}>
                    <Text style={styles.serviceName} numberOfLines={1}>
                      {service.name}
                    </Text>
                    <Text style={styles.servicePrice}>{formatMoney(service.price)}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.totals}>
                <Row label="Services" value={formatMoney(appointment.subtotal)} />
                {appointment.discount > 0 ? <Row label="Discount" value={`− ${formatMoney(appointment.discount)}`} /> : null}
                <Row label="Total" value={formatMoney(appointment.totalAmount)} emphasis />
                <Row
                  label="Payment"
                  value={
                    appointment.paymentStatus === 'paid'
                      ? `Paid ${appointment.paymentMethod ? `(${appointment.paymentMethod.replace(/_/g, ' ')})` : ''}`
                      : `${formatMoney(appointment.paidAmount)} paid · ${formatMoney(appointment.totalAmount - appointment.paidAmount)} due`
                  }
                />
              </View>
            </Card>

            <Card>
              <Row label="Stylist" value={appointment.staffName ?? 'To be assigned'} />
              {appointment.couponCode ? <Row label="Coupon" value={appointment.couponCode} /> : null}
              <Row label="Booking reference" value={appointment.id.slice(0, 8).toUpperCase()} />
              {appointment.notes ? <Row label="Your note" value={appointment.notes} /> : null}
            </Card>

            {mode === 'move' ? (
              <>
                <SectionTitle title="Choose a new day" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {days.map((day) => (
                    <Chip key={day} label={formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })} active={day === date} onPress={() => setDate(day)} />
                  ))}
                </ScrollView>

                {availability.loading ? (
                  <Card>
                    <Loading label="Checking the calendar…" />
                  </Card>
                ) : availability.data?.closed ? (
                  <Card>
                    <Empty icon="🏖" title="Closed that day" message={availability.data.reason ?? 'Pick another day.'} />
                  </Card>
                ) : (availability.data?.slots.length ?? 0) === 0 ? (
                  <Card>
                    <Empty icon="⏳" title="No free slots" message="Nothing is free that day — try another." />
                  </Card>
                ) : (
                  <View style={styles.slotGrid}>
                    {availability.data!.slots.map((option) => (
                      <Pressable
                        key={`${option.startTime}-${option.staffId}`}
                        disabled={busy}
                        onPress={() => void move(option.startTime, option.staffId)}
                        style={styles.slot}
                      >
                        <Text style={styles.slotTime}>{formatTime12(option.startTime)}</Text>
                        <Text style={styles.slotStaff} numberOfLines={1}>
                          {option.staffName}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}

                <Button label="Never mind" variant="secondary" onPress={() => setMode('view')} />
              </>
            ) : canChange ? (
              <View style={styles.actions}>
                <Button label="Move this visit" variant="secondary" onPress={() => setMode('move')} style={{ flex: 1 }} />
                <Button label="Cancel visit" variant="danger" onPress={cancel} loading={busy} style={{ flex: 1 }} />
              </View>
            ) : null}

            {appointment.status === 'completed' ? (
              <Card>
                <View style={styles.reviewHead}>
                  <View style={styles.reviewIcon}>
                    <MaterialIcons name="star-outline" size={20} color={colors.brand700} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reviewTitle}>How was your visit?</Text>
                    <Text style={styles.reviewCopy}>
                      Your review is linked to this visit. Only the salon team can see it — it is never shown to other customers.
                    </Text>
                  </View>
                </View>
                {isLocalMode() ? (
                  reviewState.loading && !reviewState.data ? (
                    <Loading label="Checking your review…" />
                  ) : alreadyReviewed ? (
                    <Text style={styles.reviewSaved}>You already reviewed this visit. Thank you for the feedback.</Text>
                  ) : (
                    <>
                      <Text style={styles.reviewLabel}>Tap a star rating</Text>
                      <View style={styles.starRow}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Pressable
                            key={star}
                            onPress={() => setRating(star)}
                            hitSlop={6}
                            accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
                          >
                            <MaterialIcons
                              name={star <= rating ? 'star' : 'star-outline'}
                              size={30}
                              color={star <= rating ? colors.amber : colors.ink300}
                            />
                          </Pressable>
                        ))}
                      </View>
                      {rating > 0 ? <Text style={styles.reviewHint}>{rating} of 5 stars</Text> : null}
                      <Field
                        label="Your note (optional)"
                        value={reviewText}
                        onChangeText={setReviewText}
                        placeholder="Tell the salon about your visit"
                        multiline
                        numberOfLines={3}
                        style={{ minHeight: 76, textAlignVertical: 'top' }}
                      />
                      <Button
                        label={reviewBusy ? 'Saving…' : 'Save review'}
                        onPress={() => void submitReview()}
                        loading={reviewBusy}
                        disabled={rating < 1 || reviewBusy}
                        style={{ marginTop: space(3) }}
                      />
                      {rating < 1 ? <Text style={styles.reviewHint}>Pick 1 to 5 stars first.</Text> : null}
                    </>
                  )
                ) : (
                  <Button label="Review this visit" onPress={openReview} loading={reviewBusy} style={{ marginTop: space(3) }} />
                )}
              </Card>
            ) : null}

            {!canChange ? (
              <Text style={styles.footnote}>
                A visit can only be moved or cancelled while it is still booked or confirmed. Contact the salon for anything else.
              </Text>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      <AppSheet request={sheet} onClose={() => setSheet(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3) },
  title: { fontSize: font.size.xl, fontWeight: font.weight.bold, color: colors.ink900 },
  body: { padding: space(4), gap: space(3), paddingBottom: space(12) },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  when: { fontSize: font.size.lg, fontWeight: font.weight.bold, color: colors.ink900 },
  time: { fontSize: font.size.sm, color: colors.ink500, marginTop: 2 },
  services: { marginTop: space(3), gap: space(1.5) },
  serviceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space(3) },
  serviceName: { flex: 1, fontSize: font.size.sm, color: colors.ink700 },
  servicePrice: { fontSize: font.size.sm, color: colors.ink500 },
  totals: { marginTop: space(3), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.ink100 },
  chipRow: { gap: space(2), paddingVertical: space(1) },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  slot: { width: '31.5%', backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.ink200, paddingVertical: space(2.5), alignItems: 'center', ...shadow.card },
  slotTime: { fontSize: font.size.sm, fontWeight: font.weight.bold, color: colors.ink800 },
  slotStaff: { fontSize: 9, color: colors.ink400 },
  actions: { flexDirection: 'row', gap: space(2) },
  reviewHead: { flexDirection: 'row', gap: space(3), alignItems: 'flex-start' },
  reviewIcon: { width: 38, height: 38, borderRadius: radius.pill, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  reviewTitle: { fontSize: font.size.md, fontWeight: font.weight.bold, color: colors.ink900 },
  reviewCopy: { fontSize: font.size.sm, color: colors.ink500, lineHeight: 20, marginTop: 3 },
  reviewLabel: { fontSize: font.size.sm, fontWeight: font.weight.semibold, color: colors.ink700, marginTop: space(4) },
  starRow: { flexDirection: 'row', gap: space(2), marginTop: space(2) },
  reviewHint: { fontSize: font.size.xs, color: colors.ink400, marginTop: space(2) },
  reviewSaved: { fontSize: font.size.sm, color: colors.mint, fontWeight: font.weight.semibold, marginTop: space(3) },
  footnote: { fontSize: font.size.xs, color: colors.ink400, lineHeight: 18 },
});
