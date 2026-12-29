import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../shared/auth';
import { colors } from '../shared/theme';
import { OverviewScreen } from '../screens/vendor/OverviewScreen';
import { AppointmentsScreen, AppointmentDetailScreen } from '../screens/vendor/AppointmentsScreen';
import { CustomersScreen, CustomerDetailScreen } from '../screens/vendor/CustomersScreen';
import { MoneyScreen } from '../screens/vendor/MoneyScreen';
import { MoreScreen } from '../screens/vendor/MoreScreen';
import { AnalyticsScreen } from '../screens/vendor/AnalyticsScreen';
import { StaffScreen } from '../screens/vendor/StaffScreen';
import { ServicesScreen } from '../screens/vendor/ServicesScreen';
import { RemindersScreen } from '../screens/vendor/RemindersScreen';
import { OffersScreen } from '../screens/vendor/OffersScreen';
import { ReviewsScreen } from '../screens/vendor/ReviewsScreen';
import { SettingsScreen } from '../screens/vendor/SettingsScreen';
import { WalkInScreen } from '../screens/vendor/WalkInScreen';
import { ServerSettingsScreen } from '../screens/ServerSettingsScreen';
import { AddSalonScreen } from '../screens/AddSalonScreen';
import { GlobalTabItem, WorkspaceShell, useWorkspaceTab } from './GlobalTabBar';
import { allows, type VendorStackParamList, type VendorTabParamList } from './types';

const Stack = createNativeStackNavigator<VendorStackParamList>();
const Tabs = createBottomTabNavigator<VendorTabParamList>();

const TAB_ICONS: Record<keyof VendorTabParamList, string> = {
  Today: 'insights',
  Schedule: 'event-note',
  Customers: 'groups',
  Money: 'payments',
  More: 'apps',
};

/** Detail screens keep a sensible tab highlighted while the global bar stays visible. */
const DETAIL_TABS: Record<string, keyof VendorTabParamList> = {
  AppointmentDetail: 'Schedule',
  WalkIn: 'Schedule',
  CustomerDetail: 'Customers',
  Analytics: 'More',
  Staff: 'More',
  Services: 'More',
  Reminders: 'More',
  Offers: 'More',
  Reviews: 'More',
  Settings: 'More',
  ServerSettings: 'More',
  AddSalon: 'More',
};

function useVendorTabs() {
  const { user } = useAuth();
  const permissions = user?.permissions;

  const showToday = allows(permissions, 'salon.report.read');
  const showSchedule = allows(permissions, 'salon.appointment.read');
  const showCustomers = allows(permissions, 'salon.customer.read');
  const showMoney = allows(permissions, 'salon.payment.read') || allows(permissions, 'salon.payment.refund');

  const items: GlobalTabItem[] = [
    ...(showToday ? [{ name: 'Today', label: 'Today', icon: TAB_ICONS.Today }] : []),
    ...(showSchedule ? [{ name: 'Schedule', label: 'Schedule', icon: TAB_ICONS.Schedule }] : []),
    ...(showCustomers ? [{ name: 'Customers', label: 'Customers', icon: TAB_ICONS.Customers }] : []),
    ...(showMoney ? [{ name: 'Money', label: 'Money', icon: TAB_ICONS.Money }] : []),
    { name: 'More', label: 'More', icon: TAB_ICONS.More },
  ];

  const initialRouteName = (items[0]?.name ?? 'More') as keyof VendorTabParamList;

  return { showToday, showSchedule, showCustomers, showMoney, items, initialRouteName };
}

function MainTabs() {
  const { showToday, showSchedule, showCustomers, showMoney, initialRouteName } = useVendorTabs();
  const { setActive } = useWorkspaceTab();

  return (
    <Tabs.Navigator
      initialRouteName={initialRouteName}
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.canvas },
      }}
      screenListeners={({ route }) => ({
        focus: () => setActive(route.name),
        tabPress: () => setActive(route.name),
      })}
    >
      {showToday ? <Tabs.Screen name="Today" component={OverviewScreen} /> : null}
      {showSchedule ? <Tabs.Screen name="Schedule" component={AppointmentsScreen} /> : null}
      {showCustomers ? <Tabs.Screen name="Customers" component={CustomersScreen} /> : null}
      {showMoney ? <Tabs.Screen name="Money" component={MoneyScreen} /> : null}
      <Tabs.Screen name="More" component={MoreScreen} />
    </Tabs.Navigator>
  );
}

export function VendorNavigator() {
  const { items, initialRouteName } = useVendorTabs();

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.canvas },
        animation: 'slide_from_right',
      }}
      layout={({ children, state, navigation }) => (
        <WorkspaceShell
          state={state}
          navigation={navigation}
          items={items}
          detailTabs={DETAIL_TABS}
          initialTab={initialRouteName}
          workspace="vendor"
        >
          {children}
        </WorkspaceShell>
      )}
    >
      <Stack.Screen name="Main" component={MainTabs} options={{ animation: 'fade' }} />
      <Stack.Screen name="AppointmentDetail" component={AppointmentDetailScreen} />
      <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} />
      <Stack.Screen name="WalkIn" component={WalkInScreen} />
      <Stack.Screen name="Analytics" component={AnalyticsScreen} />
      <Stack.Screen name="Staff" component={StaffScreen} />
      <Stack.Screen name="Services" component={ServicesScreen} />
      <Stack.Screen name="Reminders" component={RemindersScreen} />
      <Stack.Screen name="Offers" component={OffersScreen} />
      <Stack.Screen name="Reviews" component={ReviewsScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="ServerSettings" component={ServerSettingsScreen} />
      <Stack.Screen name="AddSalon" component={AddSalonScreen} />
    </Stack.Navigator>
  );
}
