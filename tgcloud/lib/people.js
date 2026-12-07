import { api, db } from 'sdk';
import { sql } from 'sdk/db';
import { BOT_USERNAME } from './config.js';
import { monthIST, monthRange } from './dates.js';
import { fail } from './errors.js';
import { page } from './page.js';
import { randomToken } from './token.js';

const personColumns = sql`p.id, p.name, p.note, p.status, p.tg_id IS NOT NULL AS linked, p.invite_code AS inviteCode`;
const peopleOnly = sql`p.role = 'USER'`;
const activePeople = sql`${peopleOnly} AND p.status = 'ACTIVE'`;
let usernamePromise;

async function username() {
  if (BOT_USERNAME) return BOT_USERNAME;
  usernamePromise ??= api.getMe().then((bot) => bot.username).catch((error) => {
    usernamePromise = undefined;
    throw error;
  });
  return await usernamePromise;
}

function inviteLink(bot, code) {
  return `https://t.me/${bot}?start=${code}`;
}

async function withLinks(rows) {
  const bot = rows.some((row) => row.inviteCode) ? await username() : null;
  return rows.map(({ inviteCode, linked, ...person }) => ({
    ...person,
    linked: Boolean(linked),
    ...(inviteCode ? { inviteLink: inviteLink(bot, inviteCode) } : {}),
  }));
}

export async function getPerson(userId) {
  const row = await db.get(sql`
    SELECT ${personColumns}
    FROM users p
    WHERE ${peopleOnly} AND p.id = ${userId}
  `);
  if (!row) fail('NOT_FOUND', 'That person could not be found.');
  const [person] = await withLinks([row]);
  return person;
}

function dayStats(month = monthIST()) {
  const { from, to } = monthRange(month);
  return sql`
    count(DISTINCT order_date) AS total,
    count(DISTINCT CASE WHEN order_date BETWEEN ${from} AND ${to} THEN order_date END) AS thisMonth
  `;
}

function nameMatches(q) {
  return q ? sql`AND instr(lower(p.name), lower(${q})) > 0` : sql``;
}

export async function listPeople({ q, status, limit, offset }) {
  const rows = await db.all(sql`
    WITH matching AS (
      SELECT p.* FROM users p
      WHERE ${peopleOnly} ${status ? sql`AND p.status = ${status}` : sql``} ${nameMatches(q)}
      ORDER BY p.name COLLATE NOCASE, p.id
      LIMIT ${limit + 1} OFFSET ${offset}
    )
    SELECT ${personColumns}, ${dayStats()}
    FROM matching p
    LEFT JOIN food_orders o ON o.user_id = p.id AND o.status = 'RECEIVED' AND o.deleted_at IS NULL
    GROUP BY p.id
    ORDER BY p.name COLLATE NOCASE, p.id
  `);
  const result = page(rows, limit);
  return { ...result, items: await withLinks(result.items) };
}

export async function todayBoard({ date, q, limit, offset }) {
  const [rows, counts] = await Promise.all([
    db.all(sql`
      WITH matching AS (
        SELECT p.id, p.name FROM users p
        WHERE ${activePeople} ${nameMatches(q)}
        ORDER BY p.name COLLATE NOCASE, p.id
        LIMIT ${limit + 1} OFFSET ${offset}
      )
      SELECT p.id, p.name, max(CASE WHEN o.order_date = ${date} THEN 1 ELSE 0 END) AS marked,
        max(o.order_date) AS lastReceivedDate, count(DISTINCT o.order_date) AS total,
        (SELECT food_name FROM food_orders last
          WHERE last.user_id = p.id AND last.order_date = ${date}
            AND last.status = 'RECEIVED' AND last.deleted_at IS NULL ORDER BY last.id DESC LIMIT 1) AS foodName,
        (SELECT food_emoji FROM food_orders last
          WHERE last.user_id = p.id AND last.order_date = ${date}
            AND last.status = 'RECEIVED' AND last.deleted_at IS NULL ORDER BY last.id DESC LIMIT 1) AS foodEmoji
      FROM matching p
      LEFT JOIN food_orders o ON o.user_id = p.id AND o.status = 'RECEIVED' AND o.deleted_at IS NULL
      GROUP BY p.id
      ORDER BY p.name COLLATE NOCASE, p.id
    `),
    db.get(sql`
      SELECT count(*) AS total,
        coalesce(sum(EXISTS (
          SELECT 1 FROM food_orders o
          WHERE o.user_id = p.id AND o.order_date = ${date}
            AND o.status = 'RECEIVED' AND o.deleted_at IS NULL
        )), 0) AS markedCount
      FROM users p
      WHERE ${activePeople}
    `),
  ]);
  const result = page(rows, limit);
  return {
    date,
    ...counts,
    ...result,
    items: result.items.map((person) => ({ ...person, marked: Boolean(person.marked) })),
  };
}

export async function createPerson({ name, note }) {
  const bot = await username();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomToken();
    const { rows } = await db.run(sql`
      INSERT INTO users (name, note, invite_code) VALUES (${name}, ${note}, ${code})
      ON CONFLICT (invite_code) DO NOTHING
      RETURNING id, name, note, status
    `);
    if (rows.length) {
      const link = inviteLink(bot, code);
      return { user: { ...rows[0], linked: false, total: 0, thisMonth: 0, inviteLink: link }, inviteLink: link };
    }
  }
  fail('BAD_INPUT', 'Could not create an invite. Please try again.');
}

export async function updatePerson({ userId, name, note, status }) {
  const { rows } = await db.run(sql`
    UPDATE users
    SET name = coalesce(${name ?? null}, name), status = coalesce(${status ?? null}, status),
      note = CASE WHEN ${note !== undefined} THEN ${note ?? null} ELSE note END
    WHERE role = 'USER' AND id = ${userId}
    RETURNING id, name, note, status, tg_id IS NOT NULL AS linked, invite_code AS inviteCode
  `);
  if (!rows.length) fail('NOT_FOUND', 'That person could not be found.');
  const [person] = await withLinks(rows);
  return person;
}

export async function regenerateInvite(userId) {
  const person = await getPerson(userId);
  if (person.linked) fail('BAD_INPUT', 'This person already linked their Telegram account.');
  const bot = await username();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomToken();
    const { rows } = await db.run(sql`
      UPDATE users SET invite_code = ${code}
      WHERE role = 'USER' AND id = ${userId} AND tg_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM users existing WHERE existing.invite_code = ${code})
      RETURNING id
    `);
    if (rows.length) return { inviteLink: inviteLink(bot, code) };
  }
  if ((await getPerson(userId)).linked) fail('BAD_INPUT', 'This person already linked their Telegram account.');
  fail('BAD_INPUT', 'Could not create an invite. Please try again.');
}
