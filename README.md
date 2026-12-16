# SUBSCOPE — Subscription Intelligence Platform

A free, local-first subscription and recurring-expense intelligence app. No build step, no paid services, no accounts. Everything runs in the browser and data is stored only on this device.

## Live app

https://newarmedhaansh-hash.github.io/Subscope/

## Run it

```bash
python3 -m http.server 8791
```

Then open http://localhost:8791. (ES modules need http://, so opening the file directly won't work.)

Engine tests: http://localhost:8791/tests/index.html (60 tests: billing schedules, leap years, money maths, FX, analytics, detection, savings, CSV import, advisor, tax/discounts/refunds, goals, encryption, calendar export, PDF reports, encrypted receipts, translations, provider directory, appearance, keyboard shortcuts).

## Sign-in

- **Profiles (default, no setup):** on first open you type your name and a profile is created. Several people can share one device; each profile has its own data, and the "Who's using SUBSCOPE?" screen lets you switch. Protect a profile with a passcode in Settings → Account, which also encrypts it.
- **Google (optional, advanced):** Settings → Account → Advanced. Needs a free OAuth client ID from your own Google Cloud project, with your site added as an authorised JavaScript origin. Once set up, a Google button appears on the sign-in screen.
- There is no server, so profiles and data stay on the device. Use a passcode-protected backup to move data to another device.
- **Everything is free:** there are no plans, paywalls or locked features.

## Security, offline use and install

- **Passcode lock (Settings → Account):** encrypts everything stored for the account with PBKDF2-SHA-256 (310k rounds) and AES-256-GCM via the browser's Web Crypto API. It auto-locks after inactivity (5 minutes to 1 hour, or never). A forgotten passcode can't be recovered; the only option is to erase the account's data.
- **Offline & install:** a service worker caches the app, so it opens without internet once it has loaded. In Chrome or Edge use the install icon in the address bar; on iPhone use Share → Add to Home Screen.

## Receipts, PDF reports and languages

- **Receipts (open a subscription → Receipts):** attach a photo or PDF of a bill. Photos are shrunk to save space, stored only on this device (IndexedDB) and encrypted when the passcode lock is on. Backup files don't include receipt files.
- **PDF reports (Reports → Download PDF):** a real PDF file with the total, a chart and the full table, made in the browser. PDFs use the standard Western character set, so symbols like ₹ are written as "Rs" and non-Latin text as "?".
- **Languages (Settings → Profile → Language):** English, Spanish, French, German, Portuguese and Hindi. Menus, buttons, headings and labels are translated; longer explanations stay in English.

## Reminders and moving devices

- **Add to my calendar (Calendar page):** downloads an .ics file with every upcoming payment, trial end and cancellation deadline, with reminders (on the day, 1, 3 or 7 days before). Import it into Apple Calendar, Google Calendar or Outlook for reminders that arrive even when SUBSCOPE is closed.
- **Device notifications (Settings → Notifications):** browser notifications for payments due within 3 days, shown when SUBSCOPE is opened or while it's open. Background push isn't possible without a push server.
- **Passcode-protected backup (Settings → Data & privacy):** an encrypted backup file to move your data to another device. Restoring it asks for the passcode.

## What's included

| Module | Notes |
|---|---|
| Overview | KPIs, 12-month trend, category donut, upcoming payments, insights. All figures come from your records. |
| Subscriptions | Add, edit, pause, cancel, reactivate, archive, delete. Search, filter, sort, pagination, history. |
| Calendar | Day, week and month views. Payment status (paid/failed/overdue/unconfirmed), trials, deadlines, 7d–12m forecasts. |
| Analytics | Category/provider/method/frequency breakdowns, annual comparison, period comparison, click-to-inspect charts. |
| Price Intelligence | Price history with source labels, % and annual impact, plan comparison from prices you enter. |
| Usage Intelligence | Manual usage, cost per use, review flags. Never labels something unused without data. |
| Savings Centre | Opportunities, duplicate/overlap detection with confidence, simulator, achieved-savings tracker. |
| Household | Members, roles, ownership, shared/private visibility, "view as" permission model. |
| AI Advisor | On-device analyst. Answers from your data, shows the working, flags missing info. No paid AI API. |
| Reports | 9 report types, date range, category filter, CSV export, PDF download, print. |
| Import | CSV statements → validation → recurring-payment detection → confirm matches. Runs in the browser. |
| Settings | Account & passcode, profile & language, notifications, custom categories, exchange rates, data export/restore/delete, audit log. |

## Design decisions

- **Money** is stored as integer minor units plus an ISO currency code. Different currencies are never summed without a rate. Converted totals are marked "≈".
- **Exchange rates** come from ECB reference rates via the free, key-less Frankfurter API. Currencies the ECB doesn't publish (about 125 more, e.g. AED, NGN, KES, PKR) are filled from the free, key-less open-source currency-api, and each rate is labelled with its source.
- **Tax changes and discounts** apply from the day they're made, so past spending is never rewritten.
- **Billing dates** derive from the first billing date, so month-end and Feb 29 anchors never drift.
- **Provider directory** (250+ services) holds name, website and category only. No fabricated prices, plans or logos; monograms are used instead of logos.
- **Light & dark themes**: Settings → Profile → Appearance (Match device, Dark or Light), or press `D`.
- **Keyboard shortcuts**: `N` add, `/` search, `G` then a letter to jump between pages, `?` for the full list.
- **Undo delete**: a deleted subscription can be restored from the toast for 10 seconds, payments and receipts included.
- **Duplicate warning**: adding a subscription you already pay for (same provider or name) asks before saving.
- **Bulk actions**: in Table view, tick several subscriptions to pause, archive, reactivate or delete them together (delete can be undone).
- **Data safety**: SUBSCOPE asks the browser to protect its storage from automatic clearing, shows the status and last backup date in Settings → Data, and reminds you to back up (after a week with no backup, then every 30 days).
- **Left out on purpose** (they need a paid service or a server): bank connections, email/push notifications, cloud sync, automatic provider price monitoring and Apple sign-in. The app doesn't show placeholders for them.
- `supabase/schema.sql` is a full relational schema with row-level security, ready for an optional free-tier Supabase backend later.
