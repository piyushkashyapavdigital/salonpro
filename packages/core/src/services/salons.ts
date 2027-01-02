import crypto from 'node:crypto';
import { one, run } from '../db';

/**
 * Salon helpers shared by the PIN login, the join-code flow and the admin API.
 *
 * Every salon has a short join code (shown as a QR link in the app) and an
 * optional login PIN. The PIN is stored as a scrypt hash and never returned.
 */

const JOIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeJoinCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += JOIN_ALPHABET[crypto.randomInt(0, JOIN_ALPHABET.length)];
  }
  return out;
}

/** Return the salon's join code, generating and saving one the first time. */
export async function ensureJoinCode(salonId: string): Promise<string> {
  const row = await one<{ joinCode: string | null }>('SELECT joinCode FROM salons WHERE id = ?', salonId);
  if (!row) throw new Error('Salon not found.');
  if (row.joinCode) return row.joinCode;
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = makeJoinCode();
    const clash = await one('SELECT 1 AS x FROM salons WHERE UPPER(joinCode) = ?', code);
    if (clash) continue;
    await run('UPDATE salons SET joinCode = ? WHERE id = ?', code, salonId);
    return code;
  }
  throw new Error('Could not create a join code.');
}

export interface AccountSalon {
  id: string;
  name: string;
  status: string;
  timezone: string;
  joinCode: string | null;
  loginPinHash: string | null;
}

/**
 * Resolve the salon an account belongs to, mirroring `buildSessionUser`.
 * Returns null for platform admins and for accounts with no salon link.
 */
export async function salonAccountFor(userId: string, role: string): Promise<AccountSalon | null> {
  if (role === 'super_admin') return null;
  if (role === 'salon_owner') {
    return (
      (await one<AccountSalon>(
        'SELECT id, name, status, timezone, joinCode, loginPinHash FROM salons WHERE ownerId = ? ORDER BY createdAt LIMIT 1',
        userId,
      )) ?? null
    );
  }
  if (role === 'customer') {
    return (
      (await one<AccountSalon>(
        `SELECT s.id, s.name, s.status, s.timezone, s.joinCode, s.loginPinHash
           FROM customer_profiles cp JOIN salons s ON s.id = cp.salonId
          WHERE cp.customerId = ? LIMIT 1`,
        userId,
      )) ?? null
    );
  }
  const staff = await one<AccountSalon>(
    `SELECT s.id, s.name, s.status, s.timezone, s.joinCode, s.loginPinHash
       FROM staff st JOIN salons s ON s.id = st.salonId
      WHERE st.userId = ? AND st.status = 'active' LIMIT 1`,
    userId,
  );
  if (staff) return staff;
  return (
    (await one<AccountSalon>(
      `SELECT s.id, s.name, s.status, s.timezone, s.joinCode, s.loginPinHash
         FROM user_branches ub
         JOIN branches b ON b.id = ub.branchId
         JOIN salons s ON s.id = b.salonId
        WHERE ub.userId = ? ORDER BY s.createdAt LIMIT 1`,
      userId,
    )) ?? null
  );
}

/** Strip the PIN hash before a salon row goes to a client. */
export function publicSalon<T extends Record<string, any>>(row: T | null | undefined): (T & { joinCode?: string | null; loginPinSet?: boolean }) | null {
  if (!row) return null;
  const { loginPinHash, ...rest } = row as Record<string, any>;
  return { ...(rest as T), loginPinSet: Boolean(loginPinHash) };
}
