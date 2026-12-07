import { api, db } from 'sdk';
import { sql } from 'sdk/db';
import { ADMIN_TG_ID, MINI_APP_URL } from '../lib/config.js';
import { isInviteCode } from '../lib/token.js';

function say(chatId, text, open = false) {
  const reply = { chat_id: chatId, text };
  if (open && MINI_APP_URL.startsWith('https://')) {
    reply.reply_markup = {
      inline_keyboard: [[{ text: '🍱 Open Food Tracker', web_app: { url: MINI_APP_URL } }]],
    };
  }
  return api.sendMessage(reply);
}

export default async function (message) {
  if (message?.chat?.type !== 'private' || typeof message.text !== 'string' || !message.from) return;
  const chatId = message.chat.id;
  const caller = message.from;
  if (caller.is_bot || !Number.isSafeInteger(caller.id) || caller.id < 1) return;
  const [command, code] = message.text.trim().split(/\s+/);

  if (/^\/start(?:@\w+)?$/i.test(command) && code) {
    if (!isInviteCode(code)) return await say(chatId, 'That invite didn’t ring a bell 🔔 Ask for a fresh link.');
    if (caller.id === ADMIN_TG_ID) return await say(chatId, 'You’re already the food admin. 👋', true);

    const { rows } = await db.run(sql`
      UPDATE users SET tg_id = ${caller.id}, username = ${caller.username ?? null}, invite_code = NULL
      WHERE invite_code = ${code} AND role = 'USER' AND status = 'ACTIVE' AND tg_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM users existing WHERE existing.tg_id = ${caller.id})
      RETURNING name
    `);
    if (rows.length) return await say(chatId, `You’re in, ${rows[0].name}! 🎉 Your food days live here.`, true);

    const linked = await db.get(sql`SELECT id FROM users WHERE tg_id = ${caller.id}`);
    if (linked) return await say(chatId, 'This Telegram account is already linked. 👋', true);
    const invite = await db.get(sql`SELECT status FROM users WHERE invite_code = ${code}`);
    if (invite?.status === 'INACTIVE') return await say(chatId, 'That account is taking a snack break. Ask the admin to activate it. 😴');
    return await say(chatId, 'That invite didn’t ring a bell 🔔 Ask for a fresh link.');
  }

  return await say(chatId, 'Hungry for stats? 🍽️ Open Food Tracker from the bot menu.', true);
}
