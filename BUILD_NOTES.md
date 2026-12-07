# Build notes

- Used the official `@tgcloud/create-bot` scaffold with Telegram Serverless CLI 0.2.0 and Vite's vanilla JavaScript build.
- The official SDK supports `onConflictDoNothing`, raw bound SQL and `RETURNING`. The backend uses SQLite statements that apply duplicate, invite, and deletion conditions during writes. Admin identity comes from verified Telegram init data.
- The Today endpoint supports an optional desired `marked` state, so retrying a tap after a lost response does not reverse it. Undo receipts let the app restore the exact deletion batch.
- If `BOT_USERNAME` is blank, the backend resolves the username through Telegram's Bot API. The app still requires a configured numeric admin ID and its Serverless app URL.
- The browser demo runs without a Telegram account. Its data stays in memory and its build is separate from the Telegram deployment folder.
- [Telegram Serverless documentation](https://core.telegram.org/bots/serverless/) documents the SQLite and Mini App APIs, but the project has yet to be linked to a bot. Verify pricing, quotas, migrations, and Telegram device behavior on the connected bot before relying on them.
