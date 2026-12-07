import { db } from 'sdk';
import { sql } from 'sdk/db';
import { DEFAULT_EMOJI } from './config.js';
import { fail } from './errors.js';
import { page } from './page.js';

const columns = sql`id, name, emoji, is_active AS isActive, sort_order AS sortOrder`;
const food = (row) => ({ ...row, isActive: Boolean(row.isActive) });

export async function listFoods({ limit, offset }) {
  const rows = await db.all(sql`
    SELECT ${columns} FROM foods
    ORDER BY sort_order, name COLLATE NOCASE, id
    LIMIT ${limit + 1} OFFSET ${offset}
  `);
  return page(rows.map(food), limit);
}

export async function saveFood({ foodId, name, emoji, isActive, sortOrder }) {
  const result = foodId
    ? await db.run(sql`
      UPDATE foods
      SET name = ${name}, emoji = coalesce(${emoji ?? null}, emoji),
        is_active = coalesce(${isActive ?? null}, is_active), sort_order = coalesce(${sortOrder ?? null}, sort_order)
      WHERE id = ${foodId}
        AND NOT EXISTS (SELECT 1 FROM foods existing WHERE existing.name = ${name} AND existing.id <> ${foodId})
      RETURNING ${columns}
    `)
    : await db.run(sql`
      INSERT INTO foods (name, emoji, is_active, sort_order)
      VALUES (${name}, ${emoji ?? DEFAULT_EMOJI}, ${isActive ?? true}, ${sortOrder ?? 0})
      ON CONFLICT (name) DO NOTHING
      RETURNING ${columns}
    `);
  if (result.rows.length) return food(result.rows[0]);
  if (foodId && !await db.get(sql`SELECT id FROM foods WHERE id = ${foodId}`)) {
    fail('NOT_FOUND', 'That food could not be found.');
  }
  fail('DUPLICATE', 'That food is already on the pick-list.');
}
