/**
 * Guide mode: a step-by-step tour of every screen.
 *
 * When the switch is turned on (in the settings / account area of each
 * workspace) each screen shows a small card above the tab bar that explains its
 * elements one by one, with Back, Skip and Continue. The switch and the
 * "seen" marks live in AsyncStorage on this phone.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { colors, font, radius, shadow, space } from '../shared/theme';

const GUIDE_KEY = 'salonpro.guide.v1';

export type GuideStep = { icon: string; title: string; body: string };

interface GuideStored {
  enabled: boolean;
  seen: Record<string, boolean>;
}

interface GuideValue {
  ready: boolean;
  enabled: boolean;
  seen: Record<string, boolean>;
  setEnabled: (value: boolean) => void;
  markSeen: (key: string) => void;
  restart: () => void;
}

const GuideContext = createContext<GuideValue | null>(null);

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabledState] = useState(false);
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const loaded = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(GUIDE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<GuideStored>;
          setEnabledState(Boolean(parsed.enabled));
          setSeen(parsed.seen && typeof parsed.seen === 'object' ? parsed.seen : {});
        }
      } catch {
        /* no saved guide settings yet */
      } finally {
        loaded.current = true;
        setReady(true);
      }
    })();
  }, []);

  const save = useCallback((nextEnabled: boolean, nextSeen: Record<string, boolean>) => {
    AsyncStorage.setItem(GUIDE_KEY, JSON.stringify({ enabled: nextEnabled, seen: nextSeen })).catch(() => {
      /* storage unavailable — the tour still works for this session */
    });
  }, []);

  const setEnabled = useCallback(
    (value: boolean) => {
      setEnabledState(value);
      // Turning guide mode on starts the tour from the first screen again.
      const nextSeen = value ? {} : seen;
      if (value) setSeen({});
      save(value, nextSeen);
    },
    [save, seen],
  );

  const markSeen = useCallback(
    (key: string) => {
      setSeen((current) => {
        if (current[key]) return current;
        const next = { ...current, [key]: true };
        save(enabled, next);
        return next;
      });
    },
    [enabled, save],
  );

  const restart = useCallback(() => {
    setSeen({});
    save(enabled, {});
  }, [enabled, save]);

  const value = useMemo<GuideValue>(
    () => ({ ready, enabled, seen, setEnabled, markSeen, restart }),
    [ready, enabled, seen, setEnabled, markSeen, restart],
  );

  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}

export function useGuide(): GuideValue {
  const value = useContext(GuideContext);
  if (!value) throw new Error('useGuide must be used inside <GuideProvider>');
  return value;
}

/* ------------------------------------------------------------------ */
/* Tour card                                                           */
/* ------------------------------------------------------------------ */

export function GuideTour({ guideKey }: { guideKey: string }) {
  const { ready, enabled, seen, markSeen } = useGuide();
  const steps = GUIDE_STEPS[guideKey] ?? FALLBACK_STEPS;
  const active = ready && enabled && !seen[guideKey] && steps.length > 0;
  const [step, setStep] = useState(0);
  const appear = useRef(new Animated.Value(0)).current;
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setStep(0);
    setHidden(false);
  }, [guideKey, enabled]);

  useEffect(() => {
    if (!active || hidden) return;
    appear.setValue(0);
    Animated.spring(appear, { toValue: 1, useNativeDriver: true, ...{ damping: 20, stiffness: 220, mass: 0.8 } }).start();
  }, [active, hidden, step, appear]);

  if (!active || hidden) return null;

  const current = steps[Math.min(step, steps.length - 1)];
  const last = step >= steps.length - 1;

  const finish = () => {
    setHidden(true);
    markSeen(guideKey);
  };

  return (
    <View pointerEvents="box-none" style={styles.host}>
      <Animated.View
        style={[
          styles.card,
          {
            opacity: appear,
            transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.iconBadge}>
            <MaterialIcons name={current.icon} size={18} color={colors.brand500} />
          </View>
          <Text style={styles.stepLabel}>
            GUIDE · {Math.min(step + 1, steps.length)} OF {steps.length}
          </Text>
          <Pressable onPress={finish} hitSlop={10} accessibilityLabel="Skip guide">
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        </View>

        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.body}>{current.body}</Text>

        <View style={styles.progressRow}>
          {steps.map((_, index) => (
            <View key={index} style={[styles.dot, index <= step && styles.dotActive]} />
          ))}
        </View>

        <View style={styles.actions}>
          {step > 0 ? (
            <Pressable onPress={() => setStep((value) => Math.max(0, value - 1))} style={[styles.button, styles.buttonSecondary]} accessibilityRole="button">
              <Text style={styles.buttonSecondaryText}>Back</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => (last ? finish() : setStep((value) => value + 1))}
            style={[styles.button, styles.buttonPrimary, { flex: 1 }]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonPrimaryText}>{last ? 'Done' : 'Continue'}</Text>
            {!last ? <MaterialIcons name="arrow-forward" size={16} color={colors.white} /> : null}
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Settings switch                                                     */
/* ------------------------------------------------------------------ */

export function GuideModeCard() {
  const { enabled, setEnabled, restart } = useGuide();
  return (
    <View style={styles.modeCard}>
      <View style={styles.modeRow}>
        <View style={styles.modeIcon}>
          <MaterialIcons name="tour" size={18} color={colors.brand500} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.modeLabel}>Guide mode</Text>
          <Text style={styles.modeHint}>Shows a tour of every screen and what each button does.</Text>
        </View>
        <Pressable
          onPress={() => setEnabled(!enabled)}
          accessibilityRole="switch"
          accessibilityState={{ checked: enabled }}
          accessibilityLabel="Guide mode"
          hitSlop={8}
        >
          <View style={[styles.switch, enabled && styles.switchOn]}>
            <View style={[styles.knob, enabled && styles.knobOn]} />
          </View>
        </Pressable>
      </View>
      {enabled ? (
        <Pressable onPress={restart} style={styles.restart} hitSlop={8}>
          <MaterialIcons name="replay" size={14} color={colors.brand500} />
          <Text style={styles.restartText}>Start the tour again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function GuideModeRow() {
  const { enabled, setEnabled } = useGuide();
  return (
    <Pressable onPress={() => setEnabled(!enabled)} style={styles.menuRow} accessibilityRole="switch" accessibilityState={{ checked: enabled }}>
      <View style={styles.modeIcon}>
        <MaterialIcons name="tour" size={18} color={colors.brand500} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.modeLabel}>Guide mode</Text>
        <Text style={styles.modeHint}>Shows a tour of every screen and what each button does.</Text>
      </View>
      <View style={[styles.switch, enabled && styles.switchOn]}>
        <View style={[styles.knob, enabled && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Tour text for every screen                                          */
/* ------------------------------------------------------------------ */

const FALLBACK_STEPS: GuideStep[] = [
  {
    icon: 'touch-app',
    title: 'This screen',
    body: 'Tap a card or row to open it. Use the bar at the bottom to move between the main areas.',
  },
];

const GUIDE_STEPS: Record<string, GuideStep[]> = {
  /* ---------------- Client ---------------- */
  'client:Home': [
    { icon: 'waving-hand', title: 'Your home', body: 'At the top you see your name and greeting. Tap the bell to open messages from the salon.' },
    { icon: 'account-balance-wallet', title: 'Wallet card', body: 'Shows your wallet balance: purchased money plus bonus. Tap the card to open your wallet and top up.' },
    { icon: 'event-available', title: 'Your next visit', body: 'Your next booking with date, time and services. Tap it to open the visit, move it or cancel it.' },
    { icon: 'bolt', title: 'Shortcuts', body: 'Book a new visit, open offers, invite a friend, or open your visit history.' },
    { icon: 'grid-view', title: 'Bottom bar', body: 'Home, Book, Visits, Wallet and Profile. Tap any tab to switch. Selected tab turns blue.' },
  ],
  'client:Book': [
    { icon: 'checklist', title: 'Pick services', body: 'Tap one or more services. Each shows, price, duration and a tick when selected.' },
    { icon: 'event', title: 'Pick day and time', body: 'Choose a day, then a free time slot. Each slot shows the stylist who is free.' },
    { icon: 'payments', title: 'Payment', body: 'Choose Pay at the salon or Use wallet balance. Add notes if you need to.' },
    { icon: 'check-circle', title: 'Confirm booking', body: 'Tap the main blue button at the bottom to book. The visit then appears in Visits.' },
  ],
  'client:Visits': [
    { icon: 'view-list', title: 'Upcoming and History', body: 'Switch between Upcoming and History with the two chips at the top.' },
    { icon: 'event-note', title: 'Visit cards', body: 'Each card shows date, time, services, stylist, amount and status. Tap a card for details.' },
    { icon: 'add-circle', title: 'Book again', body: 'When a list is empty, tap Book now to create a new visit.' },
  ],
  'client:Wallet': [
    { icon: 'account-balance-wallet', title: 'Balance', body: 'The blue card shows total balance, purchased value and bonus. Tap the (i) icon to read how the wallet works.' },
    { icon: 'card-giftcard', title: 'Top-up offers', body: 'Each offer shows what you pay and the bonus you get. Tap Add to recharge instantly.' },
    { icon: 'add-card', title: 'Custom amount', body: 'Enter any amount from ₹100 and tap the button to add it to your wallet.' },
    { icon: 'receipt-long', title: 'Transactions', body: 'Below you see every recharge, spend and refund with its date.' },
  ],
  'client:Profile': [
    { icon: 'person', title: 'Your details', body: 'Name, phone and member-since date. Tap the pencil to edit your name and email.' },
    { icon: 'insights', title: 'Salon record', body: 'Visits, lifetime spend, average visit and last visit — kept by your salon.' },
    { icon: 'toggle-on', title: 'Message switches', body: 'Turn WhatsApp messages, app notifications and offers on or off.' },
    { icon: 'tour', title: 'Guide mode', body: 'Turn Guide mode on to see a tour like this on every screen. Turn it off to hide it. Below are your shortcuts, server address and sign out.' },
  ],
  'client:VisitDetail': [
    { icon: 'event-note', title: 'Visit details', body: 'Date, time, branch, stylist, services and payment summary for this visit.' },
    { icon: 'edit-calendar', title: 'Move or cancel', body: 'Tap Move to pick a new day and time, or Cancel visit to release the slot.' },
    { icon: 'star', title: 'Rate your visit', body: 'After a completed visit you can leave a rating and a short note.' },
  ],
  'client:Offers': [
    { icon: 'local-offer', title: 'Coupons', body: 'Every active coupon with its code, discount and minimum spend. Use a code at booking.' },
    { icon: 'card-giftcard', title: 'Top-up offers', body: 'Bonus offers for your wallet. Open Wallet to recharge.' },
  ],
  'client:Referral': [
    { icon: 'card-giftcard', title: 'Your code', body: 'Share your referral code or link with a friend.' },
    { icon: 'groups', title: 'Your referrals', body: 'See who joined with your code and which rewards are credited.' },
  ],
  'client:Notifications': [
    { icon: 'notifications', title: 'Messages', body: 'Reminders and messages from the salon appear here.' },
    { icon: 'refresh', title: 'Retry', body: 'A failed message has a Retry button to try again.' },
  ],
  'client:ProfileEdit': [
    { icon: 'person', title: 'Edit profile', body: 'Change your name, email and birthday, then tap Save.' },
  ],
  'client:ServerSettings': [
    { icon: 'dns', title: 'Server address (optional)', body: 'The app works offline by default. Enter a server address to use a salon server instead.' },
    { icon: 'offline-bolt', title: 'Offline mode', body: 'Tap Use offline mode to go back to data stored on this phone.' },
  ],

  /* ---------------- Vendor ---------------- */
  'vendor:Today': [
    { icon: 'insights', title: 'Today', body: 'The top card shows collected today, visits and pending. The Walk-in button starts a new booking.' },
    { icon: 'grid-view', title: "Today's numbers", body: 'Booked, completed, cancelled, new and returning customers, walk-ins, wallet and direct payments.' },
    { icon: 'bar-chart', title: 'Last 7 days', body: 'Revenue by day. Tap Full reports for detailed analytics.' },
    { icon: 'schedule', title: 'Rest of today', body: 'The next appointments. Tap one to open its details.' },
    { icon: 'stars', title: 'More cards', body: 'Referrals and reminders summary, and your top customers. Scroll down to see all.' },
  ],
  'vendor:Schedule': [
    { icon: 'event-note', title: 'Calendar', body: 'Pick a day and see every appointment in time order. Use the chips to filter by status.' },
    { icon: 'add-circle', title: 'New booking', body: 'Tap the add button or Walk-in to book a customer into a free slot.' },
    { icon: 'touch-app', title: 'Open a visit', body: 'Tap an appointment to check the customer in, complete it or mark a no-show.' },
  ],
  'vendor:Customers': [
    { icon: 'search', title: 'Search', body: 'Type a name or phone number to find a customer.' },
    { icon: 'groups', title: 'Customer list', body: 'Each card shows visits, spend and wallet. Tap it to open the full profile.' },
  ],
  'vendor:Money': [
    { icon: 'payments', title: 'Payments', body: 'Collected, pending and refunds at the top, then every payment order.' },
    { icon: 'account-balance-wallet', title: 'Wallet ledger', body: 'Switch to Wallet ledger to see every wallet transaction and total liabilities.' },
    { icon: 'undo', title: 'Refunds', body: 'Tap Refund on a payment to return money to the customer wallet.' },
  ],
  'vendor:More': [
    { icon: 'person', title: 'Your salon', body: 'Your name, role and salon name at the top.' },
    { icon: 'apps', title: 'Run the salon', body: 'Reports, reviews, schedule, walk-in, customers and money — each row opens that screen.' },
    { icon: 'storefront', title: 'The salon', body: 'Services, staff, offers, reminders and settings.' },
    { icon: 'tour', title: 'Guide mode & device', body: 'Turn Guide mode on to see a tour on every screen. Below are the server address, updates and sign out.' },
  ],
  'vendor:AppointmentDetail': [
    { icon: 'event-note', title: 'Appointment', body: 'Customer, services, staff, time and payment for this booking.' },
    { icon: 'play-circle', title: 'Change status', body: 'Start, complete, cancel or mark a no-show using the buttons. Completing records the sale.' },
  ],
  'vendor:CustomerDetail': [
    { icon: 'person', title: 'Profile', body: 'Contact details, visits, spend and preferred services.' },
    { icon: 'account-balance-wallet', title: 'Wallet', body: 'See the balance and every transaction. Owners can add or subtract wallet money with a reason.' },
    { icon: 'history', title: 'Appointments', body: 'This customer’s visits, newest first.' },
  ],
  'vendor:WalkIn': [
    { icon: 'person-add', title: 'Customer', body: 'Search an existing customer or enter name and phone for a new one.' },
    { icon: 'checklist', title: 'Services', body: 'Pick one or more services for this visit.' },
    { icon: 'schedule', title: 'Date and time', body: 'Pick the day and a free time slot.' },
    { icon: 'check-circle', title: 'Save', body: 'Tap the blue button to create the booking and open its details.' },
  ],
  'vendor:Analytics': [
    { icon: 'date-range', title: 'Time window', body: 'Choose 7, 30, 90 days or this month.' },
    { icon: 'view-list', title: 'Tabs', body: 'Revenue, Retention and Top customers.' },
    { icon: 'bar-chart', title: 'Revenue', body: 'Day-by-day chart, the money story, payment methods and revenue by service.' },
    { icon: 'groups', title: 'Retention & top customers', body: 'Win-back numbers, repeat customers and the customers who spend the most.' },
  ],
  'vendor:Staff': [
    { icon: 'badge', title: 'Team', body: 'Every staff member with role, phone, branch and today’s attendance.' },
    { icon: 'person-add', title: 'Add staff', body: 'Tap the add button to create a staff login with name, phone and role.' },
    { icon: 'event-available', title: 'Attendance', body: 'Mark a staff member present or absent for today.' },
  ],
  'vendor:Services': [
    { icon: 'content-cut', title: 'Service menu', body: 'Every service with category, price, duration and how many times it was booked.' },
    { icon: 'add-circle', title: 'Add or edit', body: 'Use the add button for a new service, or tap Edit on a row to change price, duration or name.' },
  ],
  'vendor:Reminders': [
    { icon: 'notifications-active', title: 'Reminders', body: 'Switch reminders on or off and pick which stages should run.' },
    { icon: 'sms', title: 'Channels', body: 'Pick WhatsApp or push for each reminder.' },
    { icon: 'edit', title: 'Message templates', body: 'Edit the message text used for each reminder.' },
    { icon: 'send', title: 'Run now', body: 'Queue reminders now. On this phone no message leaves the device — the screen tells you so.' },
  ],
  'vendor:Offers': [
    { icon: 'view-list', title: 'Top-up offers, coupons, referrals', body: 'Switch between the three tabs at the top.' },
    { icon: 'add-circle', title: 'Create', body: 'Add a top-up offer or a coupon with its code and discount.' },
    { icon: 'toggle-on', title: 'Turn on or off', body: 'Each offer and coupon has a switch to enable or pause it.' },
  ],
  'vendor:Reviews': [
    { icon: 'star', title: 'Rating summary', body: 'Average rating, total reviews and star breakdown.' },
    { icon: 'rate-review', title: 'Customer reviews', body: 'Every rating and message left by customers, newest first.' },
  ],
  'vendor:Settings': [
    { icon: 'storefront', title: 'Salon tab', body: 'Salon name, address, contact, wallet spending order and loyalty. Google reviews show only when a server is set.' },
    { icon: 'store', title: 'Branches tab', body: 'Add a branch, close it, or mark a holiday date.' },
    { icon: 'manage-accounts', title: 'People & roles tab', body: 'Every user and their role. Owners can change roles and deactivate users.' },
    { icon: 'tour', title: 'Guide mode', body: 'Turn Guide mode on in More (or Profile) to see a tour on every screen.' },
  ],
  'vendor:ServerSettings': [
    { icon: 'dns', title: 'Server address (optional)', body: 'The app works offline by default. Enter a server address to use a salon server instead.' },
    { icon: 'offline-bolt', title: 'Offline mode', body: 'Tap Use offline mode to go back to data stored on this phone.' },
  ],
  'vendor:AddSalon': [
    { icon: 'storefront', title: 'Add a salon', body: 'Enter the salon name, address and contact.' },
    { icon: 'person', title: 'Owner', body: 'Owner name and 10 digit mobile number. Use your own number to open the new salon with your login, or another number to create a login for that owner.' },
    { icon: 'check-circle', title: 'Save', body: 'Tap Add salon and continue. Signed-in owners stay signed in; a new owner is signed in to their salon.' },
  ],

  /* ---------------- Platform ---------------- */
  'platform:Overview': [
    { icon: 'space-dashboard', title: 'Platform console', body: 'Counts of salons, active salons and suspended salons at the top.' },
    { icon: 'insights', title: 'At a glance', body: 'Vendors, clients, appointments and completed value across this phone.' },
    { icon: 'storefront', title: 'Newest salons', body: 'The latest salons. Tap one to open its details, or All salons for the full list.' },
  ],
  'platform:Salons': [
    { icon: 'search', title: 'Search & filter', body: 'Search by salon or owner, and filter by Active or Suspended.' },
    { icon: 'add-circle', title: 'New salon', body: 'Tap New salon to create a salon and its owner login.' },
    { icon: 'storefront', title: 'Salon list', body: 'Each card shows owner, plan, branches, staff and customers. Tap it to manage.' },
  ],
  'platform:SalonDetail': [
    { icon: 'storefront', title: 'Salon', body: 'Owner, contact, plan, branch, staff and customer counts.' },
    { icon: 'toggle-on', title: 'Plan & status', body: 'See the plan and suspend or reactivate the salon.' },
    { icon: 'store', title: 'Branches', body: 'Every branch with its address and status.' },
  ],
  'platform:CreateSalon': [
    { icon: 'storefront', title: 'Salon details', body: 'Name, address, contact and plan.' },
    { icon: 'person', title: 'Owner login', body: 'Owner name and 10 digit mobile number. The owner signs in as Salon with this number.' },
    { icon: 'check-circle', title: 'Create', body: 'Tap the blue button to create the salon.' },
  ],
  'platform:Vendors': [
    { icon: 'search', title: 'Search', body: 'Find a salon owner by name, phone or salon.' },
    { icon: 'badge', title: 'Vendor list', body: 'Each owner with salon, plan, staff and customers.' },
  ],
  'platform:Account': [
    { icon: 'person', title: 'Your account', body: 'Your name, phone, role and workspace.' },
    { icon: 'tour', title: 'Guide mode', body: 'Turn Guide mode on to see a tour on every screen.' },
    { icon: 'dns', title: 'Device', body: 'Server address (optional), app version and sign out.' },
  ],
  'platform:ServerSettings': [
    { icon: 'dns', title: 'Server address (optional)', body: 'The app works offline by default. Enter a server address to use a salon server instead.' },
    { icon: 'offline-bolt', title: 'Offline mode', body: 'Tap Use offline mode to go back to data stored on this phone.' },
  ],
};

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: space(3),
    right: space(3),
    bottom: 78,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: space(4),
    gap: space(1.5),
    ...shadow.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.brand100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { flex: 1, fontSize: 11, fontWeight: font.weight.bold, color: colors.brand500, letterSpacing: 0.6 },
  skip: { fontSize: font.size.sm, fontWeight: font.weight.semibold, color: colors.ink500 },
  title: { fontSize: font.size.lg, fontWeight: font.weight.bold, color: colors.ink900, letterSpacing: -0.2, marginTop: space(1) },
  body: { fontSize: font.size.sm, lineHeight: 20, color: colors.ink600 },
  progressRow: { flexDirection: 'row', gap: 5, marginTop: space(2) },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.ink200 },
  dotActive: { backgroundColor: colors.brand500 },
  actions: { flexDirection: 'row', gap: space(2), marginTop: space(2) },
  button: {
    height: 42,
    borderRadius: radius.md,
    paddingHorizontal: space(4),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space(1.5),
  },
  buttonPrimary: { backgroundColor: colors.brand500 },
  buttonPrimaryText: { color: colors.white, fontSize: font.size.md, fontWeight: font.weight.semibold },
  buttonSecondary: { backgroundColor: colors.ink100 },
  buttonSecondaryText: { color: colors.ink800, fontSize: font.size.md, fontWeight: font.weight.semibold },

  modeCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: space(4),
    ...shadow.card,
  },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  modeIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.brand100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeLabel: { fontSize: font.size.md, fontWeight: font.weight.semibold, color: colors.ink900 },
  modeHint: { fontSize: font.size.xs, color: colors.ink500, marginTop: 2, lineHeight: 16 },
  switch: {
    width: 50,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.ink200,
    padding: 2,
    justifyContent: 'center',
  },
  switchOn: { backgroundColor: '#34C759' },
  knob: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    ...shadow.card,
  },
  knobOn: { alignSelf: 'flex-end' },
  restart: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), marginTop: space(3), alignSelf: 'flex-start' },
  restartText: { fontSize: font.size.sm, fontWeight: font.weight.medium, color: colors.brand500 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.ink100,
  },
});
