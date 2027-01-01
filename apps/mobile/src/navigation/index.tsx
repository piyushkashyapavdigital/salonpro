import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../shared/auth';
import { colors } from '../shared/theme';
import { SignInScreen } from '../screens/SignInScreen';
import { AddSalonScreen } from '../screens/AddSalonScreen';
import { ServerSettingsScreen } from '../screens/ServerSettingsScreen';
import { GuideProvider } from '../guide/GuideMode';
import { ClientNavigator } from './ClientNavigator';
import { VendorNavigator } from './VendorNavigator';
import { PlatformNavigator } from './PlatformNavigator';
import type { AuthStackParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <AuthStack.Screen name="SignIn" component={SignInScreen} options={{ animation: 'fade' }} />
      <AuthStack.Screen name="AddSalonAuth" component={AddSalonScreen} />
      <AuthStack.Screen name="ServerSettings" component={ServerSettingsScreen} />
    </AuthStack.Navigator>
  );
}

/**
 * One binary, three workspaces: Admin (platform), Salon (vendor) and Client.
 * The sign-in role decides the shell; an old server's extra staff roles still
 * fall back to the vendor workspace so nothing breaks.
 */
export function RootNavigator() {
  const { user } = useAuth();

  return (
    <GuideProvider>
      {!user ? (
        <AuthNavigator />
      ) : (user.workspace ?? (user.role === 'super_admin' ? 'platform' : user.role === 'customer' ? 'client' : 'vendor')) === 'platform' ? (
        <PlatformNavigator />
      ) : (user.workspace ?? (user.role === 'super_admin' ? 'platform' : user.role === 'customer' ? 'client' : 'vendor')) === 'vendor' ? (
        <VendorNavigator />
      ) : (
        <ClientNavigator />
      )}
    </GuideProvider>
  );
}

export type {
  AuthStackParamList,
  AddSalonParams,
  ClientStackParamList,
  ClientTabParamList,
  RootStackParamList,
  TabParamList,
  VendorStackParamList,
  VendorTabParamList,
  PlatformStackParamList,
  PlatformTabParamList,
} from './types';
export { HeaderBack, PageHead, TabIcon } from './common';
