# 🍱 Food Tracker — Telegram Mini App (Build Spec)

> Personal app to track how many days each friend/colleague received food from me.
> Runs **inside Telegram**, hosted on **Telegram Serverless** (no VPS).
> Platform facts below were checked against https://core.telegram.org/bots/serverless/ on **7 Dec 2026** (CLI 0.2.0). If the live docs disagree with this file, **the docs win** — and note the change in `BUILD_NOTES.md`.

---

## 0. How to use this file

1. Create the project folder, save this file as `BUILD.md` in it.
2. Put my existing app in `legacy/` (ZIP unpacked).
3. Give the AI agent this kickoff prompt:

```text
You are a senior full-stack dev. Read BUILD.md fully, then docs/tgcloud-sdk.md and AGENTS.md
(created by the tgcloud scaffold — they are ground truth for the platform).
STEP 1 ONLY: inspect legacy/ and write MIGRATION_PLAN.md (what exists, what to keep,
what to drop, how users/credentials map to invites). Do NOT change code until I approve it.
Then build phase by phase (Section 12), stopping after each phase for my review.
Keep it small, fast, friendly. No extra libraries unless justified in writing.
```

---

## 1. What we're building (TL;DR)

| | |
|---|---|
| **Who** | 1 admin (me) + friends/colleagues (users) |
| **What** | Record who got food on which day. Show totals, this month, last month, history |
| **Where** | Telegram Mini App, opened from my bot |
| **Auth** | Telegram identity (no passwords, no login screen) |
| **Backend** | Telegram Serverless endpoints + built-in SQLite |
| **Frontend** | Vite + vanilla JS, tiny, mobile-first, friendly + funny |
| **Cost goal** | ₹0 / $0 |

**Killer feature:** the admin **Today** screen — a list of people, **one tap = marked for today**. Everything else supports that.

---

## 2. Platform facts & rules (verified)

| # | Rule | Why it matters |
|---|---|---|
| 1 | Backend = plain JS modules in `tgcloud/`. **No npm packages at runtime**, no filesystem. Only `sdk` + own modules | No zod, no dayjs, no uuid. Write tiny helpers in `lib/` |
| 2 | Imports are **relative with `.js`** (`'../lib/auth.js'`). SDK: `'sdk'`, `'sdk/db'` | Missing `.js` = deploy breaks |
| 3 | `handlers/` and `endpoints/` are **flat** (no subfolders). `lib/` may nest | Layout |
| 4 | Endpoint = `export default async function (input, ctx)`. Verified user is `ctx.initData.user` | **Never** accept a user id/role from the client |
| 5 | Invalid/missing initData is rejected with `401` **before** your code runs | No login system to build |
| 6 | Refuse with `throw new EndpointError(msg, { code })`; any other throw becomes a generic error | Put a `code` in `parameters` so the UI can react |
| 7 | **No foreign keys** (`.references()` throws). Enforce integrity in code | Insert parents first, soft-delete instead of cascading |
| 8 | Every `db` call is **async** → always `await` | |
| 9 | `push` deploys code only. **Schema changes need `npx tgcloud migrate`** (confirm each risky change) | Two-step deploy |
| 10 | Removing a column/table = mark `.deprecated('reason')`, never just delete | Safe migrations |
| 11 | Raw SQL results are **not** type-converted (booleans = 0/1, timestamps = numbers). Builder results are | Prefer the builder |
| 12 | `push` **never runs your build**. Use `npm run deploy` (build → push) | Otherwise you ship the old UI |
| 13 | Mini App is served at `https://app<app_id>.tgcloud.ai/` (printed by `push`). Don't set `X-Frame-Options` / restrictive `frame-ancestors` | Telegram Web uses an iframe |
| 14 | Frontend calls backend with `Telegram.WebApp.Serverless.call(name, input, cb)`; `err.type` = `'ENDPOINT_ERROR'` or `'UNAUTHORIZED'` etc. | |
| 15 | Endpoint names: letters, digits, `_`, not starting with a digit | `adminToggleDay` ✅ |
| 16 | Only a handler file that exists and is non-empty receives updates | Keep only `handlers/message.js` |

### ⚠️ Not stated in the docs — verify, don't assume
- **Pricing / quotas / limits** for Serverless are not on the page I read. Check BotFather → your bot → Serverless. Treat "free" as *unconfirmed* until you see it there.
- **Env vars / secrets**: none documented. The bot token is never needed (the SDK handles Bot API). Keep config as constants in `lib/config.js` (Telegram IDs aren't secret).
- **Scheduled jobs / cron**: none documented → no auto-reminders. Backups are manual (Section 15).
- **Transactions**: not documented → don't rely on them; keep writes idempotent.
- **`crypto.getRandomValues`, `TextEncoder`**: not documented → test with `npx tgcloud run` before relying on them.
- **`tgcloud run` probably hits the live database** (docs don't say it's a sandbox). Use a clearly-named test user and clean up.

---

## 3. Architecture

```
Telegram bot ──(menu button / "Open" button)──▶ Mini App (static, app<id>.tgcloud.ai)
                                                  │  Telegram.WebApp.Serverless.call()
                                                  ▼
                                      tgcloud/endpoints/*.js   (initData verified by platform)
                                                  │
                                       tgcloud/lib/*.js  ──▶  SQLite (db)
Telegram bot ──▶ tgcloud/handlers/message.js  (/start invite linking, /help)
```

---

## 4. Project layout

```
food-tracker/
├─ BUILD.md  MIGRATION_PLAN.md  BUILD_NOTES.md  AGENTS.md  docs/tgcloud-sdk.md
├─ legacy/                    # old app, read-only reference
├─ index.html
├─ src/
│  ├─ main.js                 # boot, state, tab routing
│  ├─ api.js                  # ONE wrapper around Serverless.call (+ mock mode)
│  ├─ copy.js                 # all funny/friendly text in one place
│  ├─ ui.js                   # tiny helpers: el(), toast(), skeleton(), confirm()
│  ├─ screens/                # user-home, user-history, admin-today, admin-people,
│  │                          # admin-orders, admin-stats, admin-more, blocked
│  └─ styles.css              # Telegram theme variables, ~3 KB
├─ tgcloud/
│  ├─ schema.js
│  ├─ handlers/message.js
│  ├─ endpoints/*.js          # see Section 8
│  └─ lib/ config.js auth.js dates.js validate.js stats.js
├─ tgcloud.jsonc
└─ package.json
```

**Keep `lib/dates.js`, `validate.js` free of `sdk` imports** so they can be unit-tested locally with `node --test`.

`tgcloud.jsonc`:
```jsonc
{
  "$schema": "./node_modules/@tgcloud/cli/schema/tgcloud.json",
  "static": { "source": "dist", "spa": true, "immutable": ["/assets/*"] }
}
```

---

## 5. Roles, auth & security

**Admin** = the Telegram ID in `lib/config.js` (`ADMIN_TG_ID`). Checked on **every** admin endpoint. Clients can't change it.
**User** = a row in `users` whose `tg_id` matches `ctx.initData.user.id` and `status = 'ACTIVE'`.

### Invite flow (replaces credentials; one tap for friends)
1. Admin → **People → Add person** (name, optional note). Backend creates the row with a random single-use `invite_code`.
2. App shows a share link: `https://t.me/<BOT_USERNAME>?start=<invite_code>` + a **Share** button (`tg.openTelegramLink` / copy).
3. Friend taps it → bot gets `/start <code>` → `handlers/message.js` links `message.from.id` to that row, **clears the code**, replies with an **Open Food Tracker** web_app button.
4. From then on: tap the menu button → straight to their dashboard. No passwords.

### Security rules (non-negotiable)
- User endpoints take **no** `userId` input. Identity always comes from `ctx.initData.user.id`.
- Admin endpoints call `requireAdmin(ctx)` as the **first line**.
- Validate every input server-side (types, lengths, date format, ids are integers, `limit` capped).
- Inactive user → every user endpoint returns `INACTIVE`. Unknown Telegram ID → `NOT_REGISTERED`.
- One Telegram account can link to only one row (`tg_id` is `unique`); handle the conflict politely.
- Frontend renders user text with `textContent` (never `innerHTML`) → no XSS from names/notes.
- Errors to the client: short friendly message + `code`. Never leak stack traces (platform already hides them).
- Invite codes: ≥ 10 chars from `A-Z2-9` (no look-alikes), single-use. Prefer `crypto.getRandomValues` if it exists in the runtime, else `Math.random` (acceptable: single-use, admin-created, claimable only via the bot).

---

## 6. Database (`tgcloud/schema.js`)

```js
import { table, integer, text, boolean, index, sql } from 'sdk/db';

const now = () => integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`);

export const users = table('users', {
  id:         integer('id').primaryKey({ autoIncrement: true }),
  name:       text('name').notNull(),
  tgId:       integer('tg_id').unique(),            // null until invite claimed
  username:   text('username'),
  role:       text('role').notNull().default('USER'),     // ADMIN | USER
  status:     text('status').notNull().default('ACTIVE'), // ACTIVE | INACTIVE
  inviteCode: text('invite_code').unique(),         // single-use, cleared on claim
  note:       text('note'),
  createdAt:  now(),
});

export const foods = table('foods', {               // admin's pick-list
  id:        integer('id').primaryKey({ autoIncrement: true }),
  name:      text('name').notNull().unique(),
  emoji:     text('emoji').default('🍱'),
  isActive:  boolean('is_active').default(true),
  sortOrder: integer('sort_order').default(0),
});

export const foodOrders = table('food_orders', {
  id:        integer('id').primaryKey({ autoIncrement: true }),
  userId:    integer('user_id').notNull(),          // plain column, NO foreign key
  foodName:  text('food_name').notNull(),           // snapshot: renaming a food never rewrites history
  foodEmoji: text('food_emoji').default('🍱'),
  orderDate: text('order_date').notNull(),          // 'YYYY-MM-DD' in Asia/Kolkata
  status:    text('status').notNull().default('RECEIVED'), // RECEIVED | SKIPPED (only RECEIVED counts)
  notes:     text('notes'),
  deletedAt: integer('deleted_at', { mode: 'timestamp' }), // soft delete → history is preserved
  createdAt: now(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  byUserDate: index('idx_orders_user_date').on(t.userId, t.orderDate),
  byDate:     index('idx_orders_date').on(t.orderDate),
}));
```

Notes
- `order_date` is **text** on purpose: no timezone bugs, trivial range queries (`between('2026-12-01','2026-12-31')`).
- Duplicates: app-level check (same `user_id` + `order_date`, not deleted). Admin can pass `force: true` to allow a second entry. **Days are always counted with `count(distinct order_date)`**, so a forced duplicate never inflates totals.
- Deleting = set `deleted_at` (undo possible). Real deletes only via an explicit "purge" action (out of scope for v1).
- Chunk bulk inserts (SQLite variable limit = rows × columns).

---

## 7. Business rules

1. One admin; users join only through admin-created invites.
2. Every user sees only their own data — enforced in the backend, not the UI.
3. Only the admin creates/edits/deletes food records.
4. No accidental duplicates per user per date (override with `force`).
5. All business dates use **Asia/Kolkata** (UTC+5:30, no DST): `todayIST = new Date(Date.now() + 19800000).toISOString().slice(0,10)`.
6. Totals = `count(distinct order_date)` where `status='RECEIVED'` and `deleted_at IS NULL`.
7. Deactivated users are locked out but their history stays.
8. History is never silently destroyed.

---

## 8. Endpoints (`tgcloud/endpoints/`)

All return JSON. `A` = admin only (`requireAdmin`), `U` = active user (`requireActiveUser`), `—` = any Telegram user.

| Endpoint | Role | Input | Returns |
|---|---|---|---|
| `me` | — | `{}` | `{ state: 'ADMIN' \| 'USER' \| 'NOT_REGISTERED' \| 'INACTIVE', name, stats? }` — the app's first call; decides which screen to show. Auto-creates the admin row on first run |
| `myStats` | U | `{}` | `{ total, thisMonth, lastMonth, lastFoodDate }` |
| `myOrders` | U | `{ month?: 'YYYY-MM', limit?, offset? }` | `{ items[], hasMore }` newest first |
| `adminTodayBoard` | A | `{ date? }` | people list with `marked: true/false` for that date |
| `adminToggleDay` | A | `{ userId, date?, foodName?, force? }` | `{ marked, order?, undoId? }` — the one-tap action |
| `adminUndo` | A | `{ orderId }` | restores a soft-deleted record |
| `adminDashboard` | A | `{ month? }` | totals: people, records, food-days, today count, month count, top eaters, per-day bars |
| `adminListUsers` | A | `{ q?, status? }` | users + each one's total & this-month |
| `adminCreateUser` | A | `{ name, note? }` | `{ user, inviteLink }` |
| `adminUpdateUser` | A | `{ userId, name?, note?, status? }` | updated user |
| `adminRegenInvite` | A | `{ userId }` | `{ inviteLink }` (only if not yet claimed) |
| `adminUserDetail` | A | `{ userId, month?, limit?, offset? }` | user + stats + orders |
| `adminListOrders` | A | `{ from?, to?, userId?, q?, limit?, offset? }` | filtered history |
| `adminSaveOrder` | A | `{ orderId?, userId, orderDate, foodName, status?, notes?, force? }` | create/edit; duplicate → `DUPLICATE` error unless `force` |
| `adminDeleteOrder` | A | `{ orderId }` | soft delete, returns `{ undoId }` |
| `adminFoods` | A | `{}` | foods list |
| `adminSaveFood` | A | `{ foodId?, name, emoji?, isActive?, sortOrder? }` | food |
| `adminExport` | A | `{ from?, to? }` | sends a CSV to the admin's Telegram chat (backup) |

Error codes the UI must handle: `FORBIDDEN`, `NOT_REGISTERED`, `INACTIVE`, `BAD_INPUT`, `NOT_FOUND`, `DUPLICATE`.

Pagination default 30, hard cap 100. Never return unbounded lists.

---

## 9. Reference code (follow this pattern for the rest)

### `tgcloud/lib/config.js`
```js
export const ADMIN_TG_ID = 0;                 // TODO: my numeric Telegram ID (e.g. from @userinfobot)
export const BOT_USERNAME = 'your_bot';       // without @
export const MINI_APP_URL = 'https://app<app_id>.tgcloud.ai/'; // printed by `npx tgcloud push`
export const PAGE_SIZE = 30;
export const MAX_PAGE = 100;
```

### `tgcloud/lib/dates.js` (pure — unit-testable)
```js
const IST_MS = 5.5 * 60 * 60 * 1000;
export const todayIST = (now = Date.now()) => new Date(now + IST_MS).toISOString().slice(0, 10);
export const monthIST = (now = Date.now()) => todayIST(now).slice(0, 7);
export const prevMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};
export const monthRange = (ym) => ({ from: `${ym}-01`, to: `${ym}-31` }); // string compare is safe
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const isMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
```

### `tgcloud/lib/auth.js`
```js
import { db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';
import { ADMIN_TG_ID } from './config.js';

export function requireAdmin(ctx) {
  if (ctx.initData.user.id !== ADMIN_TG_ID) throw new EndpointError('Admins only 🔒', { code: 'FORBIDDEN' });
}

export async function requireActiveUser(ctx) {
  const row = await db.select().from(users).where(eq(users.tgId, ctx.initData.user.id)).get();
  if (!row) throw new EndpointError('Not on the list yet', { code: 'NOT_REGISTERED' });
  if (row.status !== 'ACTIVE') throw new EndpointError('Account paused', { code: 'INACTIVE' });
  return row;
}
```

### `tgcloud/lib/stats.js`
```js
import { db } from 'sdk';
import { and, eq, isNull, between, sql } from 'sdk/db';
import { foodOrders } from '../schema.js';
import { monthIST, prevMonth, monthRange } from './dates.js';

const days = (userId, from, to) =>
  db.select({ n: sql`count(distinct ${foodOrders.orderDate})` }).from(foodOrders)
    .where(and(
      eq(foodOrders.userId, userId), eq(foodOrders.status, 'RECEIVED'),
      isNull(foodOrders.deletedAt), between(foodOrders.orderDate, from, to),
    )).get();

export async function userStats(userId, now = Date.now()) {
  const m = monthIST(now), p = prevMonth(m);
  const [all, cur, prev] = await Promise.all([
    days(userId, '0000-01-01', '9999-12-31'),
    days(userId, monthRange(m).from, monthRange(m).to),
    days(userId, monthRange(p).from, monthRange(p).to),
  ]);
  return { total: all.n, thisMonth: cur.n, lastMonth: prev.n };
}
```

### `tgcloud/endpoints/me.js`
```js
import { db } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';
import { ADMIN_TG_ID } from '../lib/config.js';
import { userStats } from '../lib/stats.js';

export default async function (_input, ctx) {
  const tg = ctx.initData.user;
  if (tg.id === ADMIN_TG_ID) {
    await db.insert(users)
      .values({ name: tg.first_name ?? 'Admin', tgId: tg.id, username: tg.username ?? null, role: 'ADMIN' })
      .onConflictDoNothing().run();     // verify onConflictDoNothing exists; else select-then-insert
    return { state: 'ADMIN', name: tg.first_name };
  }
  const row = await db.select().from(users).where(eq(users.tgId, tg.id)).get();
  if (!row) return { state: 'NOT_REGISTERED' };
  if (row.status !== 'ACTIVE') return { state: 'INACTIVE', name: row.name };
  return { state: 'USER', name: row.name, stats: await userStats(row.id) };
}
```

### `tgcloud/endpoints/adminToggleDay.js`
```js
import { db, EndpointError } from 'sdk';
import { and, eq, isNull } from 'sdk/db';
import { users, foodOrders } from '../schema.js';
import { requireAdmin } from '../lib/auth.js';
import { todayIST, isDate } from '../lib/dates.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const date = input.date ?? todayIST();
  const userId = Number(input.userId);
  if (!isDate(date) || !Number.isInteger(userId)) throw new EndpointError('Bad input', { code: 'BAD_INPUT' });

  const person = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!person) throw new EndpointError('Person not found', { code: 'NOT_FOUND' });
  if (person.status !== 'ACTIVE') throw new EndpointError('Activate them first', { code: 'INACTIVE' });

  const live = and(eq(foodOrders.userId, userId), eq(foodOrders.orderDate, date), isNull(foodOrders.deletedAt));
  const existing = await db.select().from(foodOrders).where(live).get();

  if (existing) {                                   // tap again = unmark (soft delete, undoable)
    await db.update(foodOrders).set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(foodOrders.id, existing.id)).run();
    return { marked: false, undoId: existing.id };
  }
  const foodName = String(input.foodName ?? 'Lunch').trim().slice(0, 60) || 'Lunch';
  const [order] = await db.insert(foodOrders)
    .values({ userId, orderDate: date, foodName }).returning().run();
  return { marked: true, order };
}
```

### `tgcloud/handlers/message.js` (bot: invite linking)
```js
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { users } from '../schema.js';
import { MINI_APP_URL } from '../lib/config.js';

const open = { inline_keyboard: [[{ text: '🍱 Open Food Tracker', web_app: { url: MINI_APP_URL } }]] };
const say = (chat_id, text, reply_markup) => api.sendMessage({ chat_id, text, reply_markup });

export default async function (message) {
  if (message.chat.type !== 'private' || !message.text) return;
  const chat = message.chat.id;
  const [cmd, code] = message.text.trim().split(/\s+/);

  if (cmd === '/start' && code) {
    const row = await db.select().from(users).where(eq(users.inviteCode, code)).get();
    if (!row) return say(chat, "That invite doesn't ring a bell 🔔 Ask for a fresh link.");
    const taken = await db.select().from(users).where(eq(users.tgId, message.from.id)).get();
    if (taken && taken.id !== row.id) return say(chat, 'This Telegram account is already linked to someone 🤔');
    await db.update(users)
      .set({ tgId: message.from.id, username: message.from.username ?? null, inviteCode: null })
      .where(eq(users.id, row.id)).run();
    return say(chat, `You're in, ${row.name}! 🎉 Your food days live here:`, open);
  }
  return say(chat, 'Hungry for stats? 🍽️ Tap below.', open);   // /start, /help, anything else
}
```

---

## 10. Frontend (UX that's light, friendly, fast)

### Stack
Vite + **vanilla JS** (no framework). System fonts. Inline-SVG icons and tiny SVG bar charts. No chart/UI libraries. Load `telegram-web-app.js` from Telegram in `index.html`.
**Targets:** JS+CSS < 50 KB gzipped, first paint on mobile data < 1 s, every tap gives feedback < 100 ms.

### Boot
```
Telegram.WebApp.ready(); expand();  → api('me') → route by state:
ADMIN → admin tabs   USER → user tabs   NOT_REGISTERED / INACTIVE → friendly blocked screen
```
Use Telegram theme variables (`--tg-theme-bg-color`, `-text-color`, `-hint-color`, `-button-color`, `-button-text-color`, `-secondary-bg-color`) → light/dark works for free.

### Screens
**User** (bottom tabs: Home · History)
- **Home:** giant total ("17 food days 🍱"), two cards (this month / last month), "last time: Tue 2 Dec".
- **History:** grouped by month, one card per record (date, emoji, food, note). "Load more" button (30 at a time).

**Admin** (bottom tabs: Today · People · History · Stats · More)
- **Today (home):** date switcher (◀ today ▶), search, list of active people as big tappable rows; tap = ✅ marked (haptic + toast with **Undo**). Food chip at top sets the food for taps. Counter: "7 of 12 fed today".
- **People:** list with total + this month, search, status filter; **＋ Add person** → name → shows invite link + Share/Copy; tap a person → detail (stats, history, edit, pause/activate, regenerate invite).
- **History:** all records, filters (date range, person, search), edit/delete via bottom sheet; **＋ Add record** (person, food, date, notes).
- **Stats:** totals (people, records, food-days), today, this month, top eaters, per-day bar strip for the month (inline SVG), month picker.
- **More:** Foods (pick-list), **Export CSV to my Telegram**, about/version.

### UX rules
- Mobile-first, thumb-reachable actions, **44 px min tap targets**.
- Use Telegram native bits: `BackButton`, `MainButton` (primary action on forms), `HapticFeedback`, `showConfirm` for destructive actions.
- **Optimistic UI** for Today taps; roll back + toast on error.
- **Skeleton placeholders**, never blank screens. Cache the last response in memory so tab switches are instant.
- Debounce search (250 ms). Paginate everything.
- No heavy animation — only 150 ms fades/press scale. Respect `prefers-reduced-motion`.
- All dates shown as "Tue, 2 Dec" and treated as IST.
- Every empty state, error, and success has a friendly line (Section 11).
- Accessibility: real `<button>`s, labels, contrast follows the Telegram theme.

### `src/api.js` (single seam — also enables mock mode)
```js
const tg = window.Telegram.WebApp;
const MOCK = import.meta.env.VITE_MOCK === '1';

export const api = (name, input = {}) =>
  MOCK ? import('./mock.js').then((m) => m.call(name, input))
       : new Promise((resolve, reject) =>
           tg.Serverless.call(name, input, (err, res) => (err ? reject(err) : resolve(res))));
```
Errors: `err.type === 'ENDPOINT_ERROR'` → read `err.parameters.code`; anything else → generic friendly "network hiccup" toast with Retry.

---

## 11. Friendly & funny copy (put all in `src/copy.js`)

Tone: warm, a little silly, never mean, never about anyone's body or eating habits.

| Moment | Text |
|---|---|
| Loading | "Warming things up… 🔥" / "Counting plates… 🍽️" |
| User, 0 days | "No food days yet. The kitchen is warming up 🍳" |
| User, milestone (10/25/50/100) | "50 food days! You're basically family now 🎉" |
| Marked (admin) | "Fed! ✅ {name}" + **Undo** |
| Unmarked | "Plate taken back 🫳 Undo?" |
| Empty Today | "Nobody added yet. Tap ＋ and recruit some hungry friends 😋" |
| Empty history | "Nothing here yet. Suspiciously clean plate ✨" |
| Duplicate | "{name} already got food that day. Add another anyway?" |
| Not registered | "You're not on the list yet 🙈 Ask your food hero for an invite link." |
| Paused | "Your account is taking a snack break 😴 Ping the admin." |
| Invite created | "Invite ready! Send it to {name} 🚀" |
| Error | "Oops, the hamster fell off the wheel 🐹 Try again?" |
| Offline | "Looks like the internet went out for lunch 🥪" |
| Export sent | "Backup sent to your Telegram chat 📦" |
| Delete confirm | "Remove this record? You can undo right after." |

---

## 12. Build phases (stop for review after each)

**Phase 0 — Inspect (no code changes)**
- [ ] Read `legacy/`: stack, data store, auth, features, bugs.
- [ ] `MIGRATION_PLAN.md`: keep / drop / rewrite; map legacy users & credentials → `users` rows + invite codes; map legacy records → `food_orders`.
- [ ] Confirm nothing in this spec conflicts with Section 2.

**Phase 1 — Skeleton & data**
- [ ] `npm create vite@latest` (vanilla) → `npm create @tgcloud/bot .`
- [ ] `schema.js`, `lib/*`, `me`, `handlers/message.js`
- [ ] Unit tests for `dates.js`, `validate.js` (`node --test`)

**Phase 2 — Admin core**
- [ ] `adminTodayBoard`, `adminToggleDay`, `adminUndo`
- [ ] People: list/create/update/invite/regenerate/detail
- [ ] Foods + records CRUD with duplicate protection

**Phase 3 — User side & stats**
- [ ] `myStats`, `myOrders`, `adminDashboard`, `adminUserDetail`
- [ ] User Home + History screens, blocked screens

**Phase 4 — Polish**
- [ ] Copy pass, skeletons, haptics, light/dark check, bundle-size check
- [ ] `adminExport` (CSV → Telegram), import of legacy data

**Phase 5 — Ship**
- [ ] Section 14 steps, real-account test, security checklist (Section 13)

---

## 13. Testing

**Unit (local):** IST date maths (incl. 31 Dec/1 Jan boundaries, 23:59 vs 00:01 IST), month ranges, validators.

**Endpoint (via CLI, remember it may touch live data — use a test person and clean up):**
```bash
npx tgcloud run endpoints/me '{}' --ctx '{ initData: { user: { id: 111, first_name: "Test" } } }'
npx tgcloud run endpoints/adminToggleDay '{ userId: 2 }' --ctx '{ initData: { user: { id: <ADMIN_TG_ID> } } }'
npx tgcloud run handlers/message '{ chat: { id: 1, type: "private" }, from: { id: 111 }, text: "/start CODE" }'
```

**Security checklist (all must pass):**
- [ ] Non-admin id calling any `admin*` endpoint → `FORBIDDEN`
- [ ] User A cannot read user B (there is no input that could even ask for it)
- [ ] Inactive user → `INACTIVE` on every user endpoint
- [ ] Unknown Telegram id → `NOT_REGISTERED`
- [ ] Invite code works once, then fails; code can't relink an already-linked row
- [ ] Duplicate same-day entry blocked; `force` allows it; totals still count the day once
- [ ] Soft-deleted records vanish from totals and return on Undo
- [ ] Bad dates/ids/huge strings/huge `limit` rejected
- [ ] Names containing `<script>` render as text
- [ ] No secrets in the frontend bundle (there are none to leak — verify `dist/`)

**Manual on a real phone (Android + iOS if possible, light + dark):** admin flow, user flow, deactivated flow, slow-network load, Telegram Web (iframe) opens fine.

---

## 14. Deployment (Telegram Serverless)

```bash
# 1. BotFather → your bot → Serverless → turn ON  (access must be approved for your bot)
# 2. BotFather → Serverless → CLI Access → copy token  (form: app<id>:<secret>; NOT the bot API token)

npm create vite@latest food-tracker -- --template vanilla
cd food-tracker
npm create @tgcloud/bot .       # adds tgcloud/, tgcloud.jsonc, AGENTS.md, docs/, `deploy` script
npx tgcloud login               # paste CLI token (interactive terminal only)

# ...build the app, then:
npx tgcloud push                # uploads code (+ dist/ if built) → prints https://app<id>.tgcloud.ai/
npx tgcloud migrate             # creates/updates tables (review + confirm)
npm run deploy                  # from now on: build + push in one go
npx tgcloud webhook             # should say "in sync"
```

3. Put the printed URL into `lib/config.js` (`MINI_APP_URL`), set `ADMIN_TG_ID` and `BOT_USERNAME`, run `npm run deploy` again.
4. BotFather → your bot → set the **Menu Button / Mini App URL** to the same URL.
5. Open the bot as admin → `me` creates the admin row → add a test person → open the invite link from a second Telegram account → verify end to end.

CI (optional): set `TGCLOUD_TOKEN` as an environment variable; never commit `.tgcloud/`.

---

## 15. Backup & export

- **Export CSV** (Admin → More): backend builds a CSV (`name, date, food, status, notes`) and sends it to the admin's own chat with `api.sendDocument({ chat_id, document: new InputFile(bytes, 'food-YYYY-MM-DD.csv', { type: 'text/csv' }) })`. Bot upload limit is 50 MB — far beyond our needs.
- Verify `TextEncoder` exists in the runtime; if not, build the `Uint8Array` manually.
- Habit: export on the 1st of each month (no scheduler is documented, so it stays manual).
- Schema/code live in git; data lives in the Serverless DB → the CSV is the data backup.

---

## 16. While waiting for Telegram approval

The backend can't run anywhere else, but **UI work isn't blocked**:
- Set `VITE_MOCK=1` → `src/mock.js` implements every endpoint in memory with fake people/orders (same shapes as Section 8). Build and polish all screens against it.
- Keep **all** business logic in `tgcloud/lib/` (pure functions + small DB helpers) so it ports easily if I ever need Supabase/Cloudflare as a plan B.
- Mock mode also lets me demo the UI in a normal browser (stub `window.Telegram.WebApp` with theme colors).
- Don't add Supabase/Vercel dependencies unless approval is rejected.

---

## 17. Definition of done

- [ ] Admin can add people, share invites, mark today in one tap, edit/delete/undo records, see stats, export CSV
- [ ] Users see only their own totals, this/last month, and full history
- [ ] Deactivated and unregistered people get friendly blocked screens
- [ ] All dates/totals correct in IST; no duplicate-day inflation
- [ ] Security checklist (Section 13) fully ticked
- [ ] Works in light/dark, Android/iOS, Telegram Web; loads fast; bundle < 50 KB gz
- [ ] Deployed at `app<id>.tgcloud.ai`, wired to the bot's menu button
- [ ] `README` with: setup, deploy, add-a-person, export, restore-from-CSV notes

## 18. Out of scope (v1)

Payments, delivery/ordering by users, multi-admin, push reminders/scheduling, photos, real (hard) deletes, public API, any server outside Telegram.
