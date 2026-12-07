import { api, db, InputFile } from 'sdk';
import { sql } from 'sdk/db';
import { todayIST } from './dates.js';
import { fail } from './errors.js';

const MAX_BYTES = 50_000_000;
const BATCH_SIZE = 100;

function csvField(value) {
  const text = String(value ?? '');
  const risky = /^[\s\u0000-\u001f]*[=+\-@]/u.test(text) || /^[\t\r\n]/.test(text);
  return `"${risky ? "'" : ''}${text.replaceAll('"', '""')}"`;
}

// Some platform isolates don't expose the browser's TextEncoder.
function utf8(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text);
  const bytes = new Uint8Array(text.length * 3);
  let i = 0;
  for (const character of text) {
    let point = character.codePointAt(0);
    if (point >= 0xd800 && point <= 0xdfff) point = 0xfffd;
    if (point < 0x80) {
      bytes[i++] = point;
    } else if (point < 0x800) {
      bytes[i++] = 0xc0 | (point >> 6);
      bytes[i++] = 0x80 | (point & 0x3f);
    } else if (point < 0x10000) {
      bytes[i++] = 0xe0 | (point >> 12);
      bytes[i++] = 0x80 | ((point >> 6) & 0x3f);
      bytes[i++] = 0x80 | (point & 0x3f);
    } else {
      bytes[i++] = 0xf0 | (point >> 18);
      bytes[i++] = 0x80 | ((point >> 12) & 0x3f);
      bytes[i++] = 0x80 | ((point >> 6) & 0x3f);
      bytes[i++] = 0x80 | (point & 0x3f);
    }
  }
  return bytes.subarray(0, i);
}

export async function sendExport(chatId, { from = '0001-01-01', to = '9999-12-31' }) {
  const { lastId } = await db.get(sql`SELECT coalesce(max(id), 0) AS lastId FROM food_orders`);
  const header = utf8('\ufeffname,date,food,status,notes\r\n');
  const chunks = [header];
  let cursor = 0;
  let size = header.length;
  let records = 0;

  while (cursor < lastId) {
    const rows = await db.all(sql`
      SELECT o.id, p.name, o.order_date AS date, o.food_name AS food, o.status, o.notes
      FROM food_orders o JOIN users p ON p.id = o.user_id
      WHERE o.id > ${cursor} AND o.id <= ${lastId}
        AND o.deleted_at IS NULL AND o.order_date BETWEEN ${from} AND ${to}
      ORDER BY o.id
      LIMIT ${BATCH_SIZE}
    `);
    if (!rows.length) break;

    const chunk = utf8(rows.map(({ name, date, food, status, notes }) => {
      return [name, date, food, status, notes].map(csvField).join(',');
    }).join('\r\n') + '\r\n');
    size += chunk.length;
    if (size > MAX_BYTES) fail('BAD_INPUT', 'Choose a smaller date range for this backup.');
    chunks.push(chunk);
    records += rows.length;
    cursor = rows.at(-1).id;
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }

  try {
    await api.sendDocument({
      chat_id: chatId,
      document: new InputFile(bytes, `food-${todayIST()}.csv`, { type: 'text/csv' }),
    });
  } catch (error) {
    if (error?.code === 400 || error?.code === 403) {
      fail('BAD_INPUT', 'Open a chat with the bot and tap Start, then try the backup again.');
    }
    throw error;
  }
  return { sent: true, records };
}
