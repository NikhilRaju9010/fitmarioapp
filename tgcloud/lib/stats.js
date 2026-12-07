import { db } from 'sdk';
import { sql } from 'sdk/db';
import { monthRange, prevMonth, shiftDate, todayIST } from './dates.js';

const received = sql`status = 'RECEIVED' AND deleted_at IS NULL`;

export async function userStats(userId, today = todayIST()) {
  const month = today.slice(0, 7);
  const current = monthRange(month);
  const previous = monthRange(prevMonth(month));
  return await db.get(sql`
    SELECT count(DISTINCT order_date) AS total,
      count(DISTINCT CASE WHEN order_date BETWEEN ${current.from} AND ${current.to} THEN order_date END) AS thisMonth,
      count(DISTINCT CASE WHEN order_date BETWEEN ${previous.from} AND ${previous.to} THEN order_date END) AS lastMonth,
      max(order_date) AS lastFoodDate
    FROM food_orders
    WHERE user_id = ${userId} AND ${received}
  `);
}

export async function dashboard(month, today = todayIST()) {
  month ??= today.slice(0, 7);
  const { from, to } = monthRange(month);
  const [totals, leaderboard, counts] = await Promise.all([
    db.get(sql`
      WITH days AS (
        SELECT user_id, order_date FROM food_orders WHERE ${received} GROUP BY user_id, order_date
      )
      SELECT
        (SELECT count(*) FROM users WHERE role = 'USER') AS people,
        (SELECT count(*) FROM food_orders WHERE deleted_at IS NULL) AS records,
        count(*) AS foodDays,
        count(CASE WHEN order_date = ${today} THEN 1 END) AS todayCount,
        count(CASE WHEN order_date BETWEEN ${from} AND ${to} THEN 1 END) AS monthCount
      FROM days
    `),
    db.all(sql`
      SELECT p.id, p.name, count(DISTINCT o.order_date) AS total
      FROM food_orders o JOIN users p ON p.id = o.user_id
      WHERE o.status = 'RECEIVED' AND o.deleted_at IS NULL AND o.order_date BETWEEN ${from} AND ${to}
      GROUP BY p.id
      ORDER BY total DESC, p.name COLLATE NOCASE, p.id
      LIMIT 10
    `),
    db.all(sql`
      SELECT order_date AS date, count(DISTINCT user_id) AS count
      FROM food_orders
      WHERE ${received} AND order_date BETWEEN ${from} AND ${to}
      GROUP BY order_date
    `),
  ]);
  const countByDay = new Map(counts.map(({ date, count }) => [date, count]));
  const perDay = Array.from({ length: Number(to.slice(-2)) }, (_, i) => {
    const date = shiftDate(from, i);
    return { date, count: countByDay.get(date) ?? 0 };
  });
  return { month, ...totals, topEaters: leaderboard, perDay };
}
