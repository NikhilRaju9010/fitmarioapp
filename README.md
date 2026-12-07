# Food Tracker

A Telegram Mini App for keeping track of how many days each friend or colleague received food. The admin marks someone with one tap. Each invited person can view their own totals and history.

## Run the browser demo

Install Node.js 22.15 or newer and run:

```sh
npm ci
npm run dev:mock
```

Open the local URL printed by Vite. The default view is the admin's Today board. Append `?view=user`, `?view=inactive`, or `?view=unregistered` to see the other account states. The demo uses sample data and resets on reload. CSV export downloads a sample file in the browser.

```sh
npm test            # Date, validation, endpoint and SQLite tests
npm run build       # Production output in dist/
npm run build:mock  # Browser demo output in dist-mock/
```

## Connect a Telegram bot

1. In [BotFather](https://t.me/BotFather), open your bot, enable **Serverless**, and open **CLI Access**. Check the limits and pricing displayed for your bot.
2. From the project folder, run `npx tgcloud login` and enter the Serverless CLI token in that terminal when prompted.
3. In `tgcloud/lib/config.js`, set `ADMIN_TG_ID` to your numeric Telegram user ID and `MINI_APP_URL` to `https://app<id>.tgcloud.ai/`, using the app ID from CLI Access. You can set `BOT_USERNAME` without a leading `@` or let the bot look it up.
4. Run the following commands. Review the migration before applying it. Confirm the URL printed by the deploy command matches your config.

   ```sh
   npm run deploy
   npx tgcloud migrate
   npx tgcloud webhook
   ```

5. In BotFather, set the bot's menu button to **Open Food Tracker** and enter the same Mini App URL. Open the bot in your own Telegram account and send `/start` so it can send CSV backups to your private chat.
6. Add a test person and claim their invite from a second Telegram account. Mark them on Today, verify their History, pause them and verify the blocked screen. Also try Telegram Web and mobile light and dark modes.

See the [Telegram Serverless documentation](https://core.telegram.org/bots/serverless/) for CLI details. Run `npm run deploy` for subsequent app updates and `npx tgcloud migrate` when the schema changes.

## Add someone and record food

1. In **People**, tap **Add person**, enter their name, and share the invite link.
2. They open the link and press **Start** in the bot, then tap **Open Food Tracker**. Each invite links to one Telegram account.
3. In **Today**, choose the date and food, then tap the person's row to mark it. Tap the row again to take the mark back. **History** lets you add, filter, edit, or remove individual records.
4. In **People**, open a person's details to edit their name or note, pause or reactivate their account, or regenerate an unclaimed invite.

All business dates use Asia/Kolkata. A day counts once per person if they have at least one received record. Skipped and removed records contribute zero days.

## Export and restore

In **More**, tap **Export CSV**. The bot sends a CSV with `name,date,food,status,notes` to the admin's Telegram chat. Keep a private copy. The export contains visible records, including skipped entries.

To restore a small backup, create or match each person in **People** first. Resolve people with the same display name against your records before restoring. Add CSV rows in **History** with their original dates and status. Confirm deliberate duplicates individually, then compare a month against the CSV by counting distinct received dates per person. Send fresh invites to restore account access. The CSV stores food history. Telegram account links, paused states, menu items and removed records must be recovered separately if needed.

See [MIGRATION_PLAN.md](MIGRATION_PLAN.md) for how to handle an older app or larger dataset.
