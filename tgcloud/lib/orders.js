import { db } from 'sdk';
import { sql } from 'sdk/db';
import { DEFAULT_EMOJI } from './config.js';
import { fail, duplicate } from './errors.js';
import { page } from './page.js';
import { randomToken } from './token.js';

const selected = sql`
  o.id, o.user_id AS userId, p.name AS userName, o.food_name AS foodName,
  o.food_emoji AS foodEmoji, o.order_date AS orderDate, o.status, o.notes
`;
const returned = sql`
  id, user_id AS userId, (SELECT p.name FROM users p WHERE p.id = user_id) AS userName,
  food_name AS foodName, food_emoji AS foodEmoji, order_date AS orderDate, status, notes
`;

export async function listOrders({ userId, from = '0001-01-01', to = '9999-12-31', q, limit, offset }) {
  const search = q ? sql`
    AND (
      instr(lower(o.food_name), lower(${q})) > 0
      OR instr(lower(coalesce(o.notes, '')), lower(${q})) > 0
      OR instr(lower(p.name), lower(${q})) > 0
    )
  ` : sql``;
  const rows = await db.all(sql`
    SELECT ${selected}
    FROM food_orders o JOIN users p ON p.id = o.user_id
    WHERE o.deleted_at IS NULL AND o.order_date BETWEEN ${from} AND ${to}
      ${userId === undefined ? sql`` : sql`AND o.user_id = ${userId}`}
      ${search}
    ORDER BY o.order_date DESC, o.id DESC
    LIMIT ${limit + 1} OFFSET ${offset}
  `);
  return page(rows, limit);
}

function pickEmoji(name) {
  return sql`coalesce((SELECT emoji FROM foods WHERE name = ${name} AND is_active = 1), ${DEFAULT_EMOJI})`;
}

async function requireRecipient(userId, allowPaused = false) {
  const row = await db.get(sql`SELECT status FROM users WHERE id = ${userId} AND role = 'USER'`);
  if (!row) fail('NOT_FOUND', 'That person could not be found.');
  if (!allowPaused && row.status !== 'ACTIVE') fail('INACTIVE', 'Activate this person first.');
}

async function createOrder({ userId, orderDate, foodName, status, notes, force }) {
  const { rows } = await db.run(sql`
    INSERT INTO food_orders (user_id, order_date, food_name, food_emoji, status, notes, is_forced)
    SELECT ${userId}, ${orderDate}, ${foodName}, ${pickEmoji(foodName)}, ${status}, ${notes}, ${force}
    WHERE EXISTS (
      SELECT 1 FROM users WHERE id = ${userId} AND role = 'USER' AND status = 'ACTIVE'
    ) AND (${force} OR NOT EXISTS (
      SELECT 1 FROM food_orders WHERE user_id = ${userId} AND order_date = ${orderDate} AND deleted_at IS NULL
    ))
    RETURNING ${returned}
  `);
  return rows[0];
}

export async function saveOrder({ orderId, userId, orderDate, foodName, status, notes, force }) {
  if (orderId === undefined) {
    const order = await createOrder({
      userId, orderDate, foodName, status: status ?? 'RECEIVED', notes: notes ?? null, force,
    });
    if (order) return order;
    await requireRecipient(userId);
    return duplicate();
  }

  const { rows } = await db.run(sql`
    UPDATE food_orders
    SET user_id = ${userId}, order_date = ${orderDate},
      food_name = ${foodName},
      food_emoji = CASE WHEN food_name = ${foodName} THEN food_emoji ELSE ${pickEmoji(foodName)} END,
      status = coalesce(${status ?? null}, status),
      notes = CASE WHEN ${notes !== undefined} THEN ${notes ?? null} ELSE notes END,
      is_forced = CASE
        WHEN user_id = ${userId} AND order_date = ${orderDate} THEN is_forced
        ELSE ${force}
      END,
      undo_token = NULL, previous_food_name = NULL, previous_food_emoji = NULL,
      updated_at = unixepoch()
    WHERE id = ${orderId} AND deleted_at IS NULL
      AND EXISTS (
        SELECT 1 FROM users p WHERE p.id = ${userId} AND p.role = 'USER'
          AND (p.status = 'ACTIVE' OR p.id = food_orders.user_id)
      )
      AND (${force} OR (user_id = ${userId} AND order_date = ${orderDate}) OR NOT EXISTS (
        SELECT 1 FROM food_orders existing
        WHERE existing.user_id = ${userId} AND existing.order_date = ${orderDate}
          AND existing.deleted_at IS NULL AND existing.id <> ${orderId}
      ))
    RETURNING ${returned}
  `);
  if (rows.length) return rows[0];
  const current = await db.get(sql`SELECT user_id AS userId FROM food_orders WHERE id = ${orderId} AND deleted_at IS NULL`);
  if (!current) fail('NOT_FOUND', 'That record could not be found.');
  await requireRecipient(userId, userId === current.userId);
  return duplicate();
}

async function receivedOrder(userId, date) {
  return await db.get(sql`
    SELECT id FROM food_orders
    WHERE user_id = ${userId} AND order_date = ${date} AND status = 'RECEIVED' AND deleted_at IS NULL
    LIMIT 1
  `);
}

async function markSkippedOrder(userId, date, foodName) {
  const undoToken = randomToken();
  const { rows } = await db.run(sql`
    UPDATE food_orders
    SET status = 'RECEIVED', food_name = ${foodName}, food_emoji = ${pickEmoji(foodName)},
      previous_food_name = food_name, previous_food_emoji = food_emoji, undo_token = ${undoToken},
      updated_at = unixepoch()
    WHERE id = (
      SELECT id FROM food_orders
      WHERE user_id = ${userId} AND order_date = ${date}
        AND status = 'SKIPPED' AND deleted_at IS NULL ORDER BY id DESC LIMIT 1
    )
      AND EXISTS (
        SELECT 1 FROM users WHERE id = ${userId} AND role = 'USER' AND status = 'ACTIVE'
      )
      AND NOT EXISTS (
        SELECT 1 FROM food_orders
        WHERE user_id = ${userId} AND order_date = ${date} AND status = 'RECEIVED' AND deleted_at IS NULL
      )
    RETURNING ${returned}
  `);
  if (rows.length) return { order: rows[0], undoId: rows[0].id, undoToken };
  return null;
}

export async function toggleDay({ userId, date, foodName, force, marked }) {
  const desired = marked ?? (force || !await receivedOrder(userId, date));
  if (desired) {
    const order = await createOrder({
      userId, orderDate: date, foodName, status: 'RECEIVED', notes: null, force,
    });
    if (order) return { marked: true, order };
    const conversion = await markSkippedOrder(userId, date, foodName);
    if (conversion) return { marked: true, ...conversion };
    await requireRecipient(userId);
    return { marked: Boolean(await receivedOrder(userId, date)) };
  }

  const undoToken = randomToken();
  const { rows } = await db.run(sql`
    UPDATE food_orders
    SET deleted_at = unixepoch(), updated_at = unixepoch(), undo_token = ${undoToken},
      previous_food_name = NULL, previous_food_emoji = NULL
    WHERE user_id = ${userId} AND order_date = ${date} AND status = 'RECEIVED' AND deleted_at IS NULL
      AND EXISTS (
        SELECT 1 FROM users WHERE id = ${userId} AND role = 'USER' AND status = 'ACTIVE'
      )
    RETURNING id
  `);
  if (!rows.length) {
    await requireRecipient(userId);
    return { marked: false };
  }
  return { marked: false, undoId: rows[0].id, undoToken };
}

export async function deleteOrder(orderId) {
  const undoToken = randomToken();
  const { rows } = await db.run(sql`
    UPDATE food_orders SET deleted_at = unixepoch(), updated_at = unixepoch(), undo_token = ${undoToken},
      previous_food_name = NULL, previous_food_emoji = NULL
    WHERE id = ${orderId} AND deleted_at IS NULL
    RETURNING id
  `);
  if (rows.length) return { undoId: orderId, undoToken };
  const previous = await db.get(sql`SELECT undo_token AS undoToken FROM food_orders WHERE id = ${orderId}`);
  if (!previous) fail('NOT_FOUND', 'That record could not be found.');
  return { undoId: orderId, undoToken: previous.undoToken ?? undefined };
}

export async function undoOrder(orderId, undoToken) {
  const record = await db.get(sql`
    SELECT deleted_at AS deletedAt, undo_token AS undoToken, previous_food_name AS previousFoodName
    FROM food_orders WHERE id = ${orderId}
  `);
  if (!record) fail('NOT_FOUND', 'That record could not be found.');
  if (record.deletedAt === null && record.previousFoodName === null) return { restored: true };
  if (undoToken && undoToken !== record.undoToken) fail('NOT_FOUND', 'That undo action has expired.');

  if (record.deletedAt === null) {
    const result = await db.run(sql`
      UPDATE food_orders
      SET status = 'SKIPPED', food_name = previous_food_name, food_emoji = previous_food_emoji,
        previous_food_name = NULL, previous_food_emoji = NULL, undo_token = NULL, updated_at = unixepoch()
      WHERE id = ${orderId} AND deleted_at IS NULL AND undo_token = ${record.undoToken}
    `);
    if (!result.rowsAffected) fail('NOT_FOUND', 'That undo action has expired.');
    return { restored: true };
  }

  // A Today unmark can delete several receipts. Restore that entire batch in one statement.
  const targets = record.undoToken ? sql`undo_token = ${record.undoToken}` : sql`id = ${orderId}`;
  const { rows } = await db.run(sql`
    WITH restore_targets AS MATERIALIZED (
      SELECT id, user_id, order_date, is_forced FROM food_orders WHERE deleted_at IS NOT NULL AND ${targets}
    )
    UPDATE food_orders
    SET deleted_at = NULL, undo_token = NULL, updated_at = unixepoch()
    WHERE id IN (SELECT id FROM restore_targets)
      AND NOT EXISTS (
        SELECT 1 FROM restore_targets saved
        JOIN food_orders current ON current.user_id = saved.user_id AND current.order_date = saved.order_date
        WHERE saved.is_forced = 0 AND current.is_forced = 0 AND current.deleted_at IS NULL
          AND current.id NOT IN (SELECT id FROM restore_targets)
      )
    RETURNING id
  `);
  if (rows.length) return { restored: true };
  const current = await db.get(sql`
    SELECT deleted_at AS deletedAt, undo_token AS undoToken FROM food_orders WHERE id = ${orderId}
  `);
  if (current?.deletedAt === null) return { restored: true };
  if (current?.undoToken !== record.undoToken) fail('NOT_FOUND', 'That undo action has expired.');
  return duplicate();
}
