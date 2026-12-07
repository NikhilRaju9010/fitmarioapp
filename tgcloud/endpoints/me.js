import { db } from 'sdk';
import { sql } from 'sdk/db';
import { findTelegramUser, telegramUser } from '../lib/auth.js';
import { ADMIN_TG_ID } from '../lib/config.js';
import { readInput } from '../lib/errors.js';
import { userStats } from '../lib/stats.js';

export default async function (input, ctx) {
  const caller = telegramUser(ctx);
  readInput(input);
  if (caller.id === ADMIN_TG_ID) {
    const name = caller.first_name || 'Admin';
    await db.run(sql`
      INSERT INTO users (name, tg_id, username, role)
      VALUES (${name}, ${caller.id}, ${caller.username ?? null}, 'ADMIN')
      ON CONFLICT (tg_id) DO NOTHING
    `);
    return { state: 'ADMIN', name };
  }

  const person = await findTelegramUser(caller.id);
  if (!person) return { state: 'NOT_REGISTERED' };
  if (person.status !== 'ACTIVE') return { state: 'INACTIVE', name: person.name };
  return { state: 'USER', name: person.name, stats: await userStats(person.id) };
}
