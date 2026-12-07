import { boolean, index, integer, sql, table, text } from 'sdk/db';

const timestamp = (name) => integer(name, { mode: 'timestamp' }).default(sql`(unixepoch())`);

export const users = table('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  tgId: integer('tg_id').unique(),
  username: text('username'),
  role: text('role').notNull().default('USER'),
  status: text('status').notNull().default('ACTIVE'),
  inviteCode: text('invite_code').unique(),
  note: text('note'),
  createdAt: timestamp('created_at'),
});

export const foods = table('foods', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(),
  emoji: text('emoji').notNull().default('🍱'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const foodOrders = table('food_orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  foodName: text('food_name').notNull(),
  foodEmoji: text('food_emoji').notNull().default('🍱'),
  orderDate: text('order_date').notNull(),
  status: text('status').notNull().default('RECEIVED'),
  notes: text('notes'),
  isForced: boolean('is_forced').notNull().default(false),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }),
  undoToken: text('undo_token'),
  previousFoodName: text('previous_food_name'),
  previousFoodEmoji: text('previous_food_emoji'),
  createdAt: timestamp('created_at'),
  updatedAt: timestamp('updated_at'),
}, (orders) => ({
  byUserDate: index('idx_orders_user_date').on(orders.userId, orders.orderDate),
  byDate: index('idx_orders_date').on(orders.orderDate),
  byUndoToken: index('idx_orders_undo_token').on(orders.undoToken),
}));
