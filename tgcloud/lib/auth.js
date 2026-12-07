import { db } from 'sdk';
import { sql } from 'sdk/db';
import { ADMIN_TG_ID } from './config.js';
import { fail } from './errors.js';

export function telegramUser(ctx) {
  const user = ctx?.initData?.user;
  if (!Number.isSafeInteger(user?.id) || user.id < 1) fail('FORBIDDEN', 'Open Food Tracker from Telegram.');
  return user;
}

export function requireAdmin(ctx) {
  if (telegramUser(ctx).id !== ADMIN_TG_ID) fail('FORBIDDEN', 'Admins only 🔒');
}

export async function findTelegramUser(telegramId) {
  return await db.get(sql`
    SELECT id, name, status FROM users WHERE tg_id = ${telegramId}
  `);
}

export async function requireActiveUser(ctx) {
  const row = await findTelegramUser(telegramUser(ctx).id);
  if (!row) fail('NOT_REGISTERED', 'You’re not on the food list yet.');
  if (row.status !== 'ACTIVE') fail('INACTIVE', 'Your account is taking a snack break.');
  return row;
}
