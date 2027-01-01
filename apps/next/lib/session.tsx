'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Role, SessionUser, Wallet } from '@salonpro/shared';
import { ApiError, authApi, signOutLocal } from './api';
import { readStored, writeStored } from './storage';

export type LoginRole = 'super_admin' | 'salon_owner' | 'customer';

interface StoredSession {
  token: string;
  user: SessionUser;
  wallet: Wallet | null;
}

interface Remembered {
  role: LoginRole;
  phone: string;
  name: string;
}

interface SessionValue {
  ready: boolean;
  session: StoredSession | null;
  remembered: Remembered | null;
  guideOn: boolean;
  signIn: (input: { role: LoginRole; phone: string; name?: string }) => Promise<StoredSession>;
  registerSalon: (input: {
    name: string;
    address: string;
    contact?: string | null;
    ownerName: string;
    ownerPhone: string;
    branchName?: string;
  }) => Promise<StoredSession>;
  signOut: () => Promise<void>;
  forgetRemembered: () => void;
  refreshSession: () => Promise<void>;
  setGuide: (value: boolean) => void;
}

const SessionCtx = createContext<SessionValue | null>(null);
const SESSION_KEY = 'salonpro.web.session.v1';
const REMEMBER_KEY = 'salonpro.web.remember.v1';
const GUIDE_KEY = 'salonpro.web.guide.v1';

const read = readStored;
const write = writeStored;

function workspaceOf(user: SessionUser): 'platform' | 'vendor' | 'client' {
  if (user.role === 'super_admin') return 'platform';
  if (user.role === 'customer') return 'client';
  return 'vendor';
}

export function workspaceHome(user: SessionUser): string {
  const ws = workspaceOf(user);
  return ws === 'platform' ? '/admin' : ws === 'vendor' ? '/salon' : '/client';
}

export function workspaceOfUser(user: SessionUser) {
  return workspaceOf(user);
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);
  const [remembered, setRemembered] = useState<Remembered | null>(null);
  const [guideOn, setGuideOn] = useState(false);

  /* On the first load: remember the last account (even after Sign out) and
     restore it directly, so an admin never types the number again. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = read<StoredSession>(SESSION_KEY);
      const memo = read<Remembered>(REMEMBER_KEY);
      const guide = read<boolean>(GUIDE_KEY);
      if (cancelled) return;
      if (memo) setRemembered(memo);
      if (typeof guide === 'boolean') setGuideOn(guide);

      const restoreRemembered = async (): Promise<StoredSession | null> => {
        if (!memo) return null;
        try {
          const res = await authApi.localLogin({ role: memo.role, phone: memo.phone, name: memo.name || undefined });
          const next = { token: res.token, user: res.user, wallet: res.wallet };
          write(SESSION_KEY, next);
          if (!cancelled) setRemembered({ role: memo.role, phone: res.user.phone, name: res.user.name });
          return next;
        } catch {
          return null;
        }
      };

      let restored: StoredSession | null = null;
      if (stored?.user) {
        try {
          const fresh = await authApi.me();
          restored = { token: stored.token, user: fresh.user, wallet: fresh.wallet ?? stored.wallet };
          if (!cancelled) write(SESSION_KEY, restored);
        } catch {
          // The engine session no longer matches the stored one; drop it and
          // fall back to the remembered account instead of showing a dead login.
          write(SESSION_KEY, null);
          restored = await restoreRemembered();
        }
      } else {
        restored = await restoreRemembered();
      }
      if (!cancelled && restored) setSession(restored);
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applySession = useCallback((res: StoredSession, rememberInput?: Remembered) => {
    write(SESSION_KEY, res);
    setSession(res);
    const memo: Remembered =
      rememberInput ?? {
        role: (res.user.role === 'customer' ? 'customer' : res.user.role === 'super_admin' ? 'super_admin' : 'salon_owner') as LoginRole,
        phone: res.user.phone,
        name: res.user.name,
      };
    write(REMEMBER_KEY, memo);
    setRemembered(memo);
    return res;
  }, []);

  const signIn = useCallback<SessionValue['signIn']>(
    async (input) => {
      const name = input.name?.trim() || undefined;
      const res = await authApi.localLogin({ role: input.role, phone: input.phone, name });
      return applySession(
        { token: res.token, user: res.user, wallet: res.wallet },
        { role: input.role, phone: res.user.phone, name: res.user.name },
      );
    },
    [applySession],
  );

  const registerSalon = useCallback<SessionValue['registerSalon']>(
    async (input) => {
      const res = await authApi.registerSalon(input);
      const rememberedPhone = (input.ownerPhone ?? '').replace(/\D/g, '').slice(-10);
      // A signed-in owner adding a salon for another owner stays themselves.
      const current = read<StoredSession>(SESSION_KEY);
      const currentOwnerPhone = current?.user.phone;
      const sameOwner = current?.user.role === 'salon_owner' && currentOwnerPhone === rememberedPhone;
      const next = { token: res.token, user: res.user, wallet: res.wallet };
      if (current?.user.role === 'salon_owner' && !sameOwner && res.user.id === current.user.id) {
        // Keep the remembered account as the signed-in owner.
        write(SESSION_KEY, next);
        setSession(next);
        return next;
      }
      return applySession(next, {
        role: 'salon_owner',
        phone: res.user.phone,
        name: res.user.name,
      });
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    try {
      await signOutLocal();
    } catch {
      /* ignore */
    }
    write(SESSION_KEY, null);
    setSession(null);
    // REMEMBER_KEY is kept on purpose: the next visit opens the same account.
  }, []);

  const forgetRemembered = useCallback(() => {
    write(REMEMBER_KEY, null);
    setRemembered(null);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const fresh = await authApi.me();
      setSession((prev) => {
        if (!prev) return prev;
        const next = { ...prev, user: fresh.user, wallet: fresh.wallet ?? prev.wallet };
        write(SESSION_KEY, next);
        return next;
      });
    } catch {
      /* ignore */
    }
  }, []);

  const setGuide = useCallback((value: boolean) => {
    setGuideOn(value);
    write(GUIDE_KEY, value);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      ready,
      session,
      remembered,
      guideOn,
      signIn,
      registerSalon,
      signOut,
      forgetRemembered,
      refreshSession,
      setGuide,
    }),
    [ready, session, remembered, guideOn, signIn, registerSalon, signOut, forgetRemembered, refreshSession, setGuide],
  );

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionCtx);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

export function isNoSalonError(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'no_salon';
}

export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Try again.';
}
