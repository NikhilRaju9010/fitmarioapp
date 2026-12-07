import { ADMIN_TG_ID, BOT_USERNAME, MINI_APP_URL } from '../tgcloud/lib/config.js';

const validAdmin = Number.isSafeInteger(ADMIN_TG_ID) && ADMIN_TG_ID > 0;
const validUrl = /^https:\/\/app\d+\.tgcloud\.ai\/$/.test(MINI_APP_URL);
const validUsername = !BOT_USERNAME || /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(BOT_USERNAME);

if (!validAdmin || !validUrl || !validUsername) {
  console.error('Set ADMIN_TG_ID and MINI_APP_URL in tgcloud/lib/config.js before deploying. BOT_USERNAME is optional and uses no @ prefix.');
  process.exitCode = 1;
}
