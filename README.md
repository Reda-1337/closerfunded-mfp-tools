# Closer Funded tools for MyFundedPerps (read-only)

Free tools for MyFundedPerps traders, built on the MyFundedPerps API.

**Most traders don't need anything from this repo.** Both tools run in the browser with nothing to install:

- **Risk alert:** https://closerfunded.com/tools/risk-alert
- **Trading journal with one-click MyFundedPerps sync:** https://closerfunded.com/tools/trading-journal

This repo has the same tools as small Node.js scripts, for traders who prefer
to keep everything on their own PC:

- `risk-alert.mjs` watches your accounts and warns you before a limit is hit.
- `mfp-sync.mjs` exports your accounts and trades for the journal.
- `indicator/prop-risk-guard.pine` is a chart indicator for the MyFundedPerps
  Scripts page: max size for your stop and the price where a trade would hit
  your daily limit. See [indicator/README.md](indicator/README.md).

## Risk alert script

Most funded accounts aren't lost to one bad idea. They're lost to the trade
after the trade that should have been the last one of the day. This tool
watches your MyFundedPerps accounts and warns you **before** you reach the
daily loss floor or the max loss floor, while there's still room to stop.

It shows a Windows notification, plays a sound, and prints a live table of every
account's room to each floor. It uses MyFundedPerps' own risk snapshot
(`GET /v1/accounts/{id}`), so the numbers are the firm's numbers, not an
estimate.

- **Read-only by design:** GET requests only, a Read Only key, and requests
  can go only to MyFundedPerps' own API hosts.
- **Your key stays on your PC** in `key.txt`, which is excluded from git.
- **No install:** one file, plain Node.js 18+, no dependencies.
- **Sandbox first:** a `fp_test_` key switches it to the sandbox automatically.

Made by [Closer Funded](https://closerfunded.com), a prop firm trader's site
with free tools, including a private [trading journal](https://closerfunded.com/tools/trading-journal)
that tracks the same limits.

It **cannot trade**. The script only sends GET (read) requests, and you give it
a **Read Only** key, so MyFundedPerps itself blocks any trade request from that key.

## Setup (5 minutes)

1. **Create a Read Only key**
   Open MyFundedPerps → Settings → API Keys → **Create API Key**:
   - Environment: **Live**. To try it first without touching a real account,
     pick **Test (Sandbox)** instead; test keys start with `fp_test_`.
   - Access level: **Read Only**
   - Accounts: all accounts, or only the one you want watched
   Copy the key when it appears; it's shown only once.

2. **Save the key on this computer only**
   Make a file called `key.txt` in this folder and paste the key as the first
   line. Never send it to anyone, including in a chat, and never put it on the
   website. If it ever leaks, revoke it in API Key Settings and make a new one.

3. **Start it**
   Double-click `start.cmd`. You need Node.js 18 or newer; it's already on this PC.
   Leave the window open while you trade. Press Ctrl+C to stop.

## When it alerts

For each active account it tracks two limits: the daily loss limit and the
max loss. "Allowance" is the full limit in dollars. For example, a 3% daily
limit on a $10,000 account is $300.

| Level   | When (defaults)                 | What you get                 |
| ------- | ------------------------------- | ---------------------------- |
| Warning | 50% or less of the allowance left | notification + beep          |
| Danger  | 25% or less left                | red notification + beep      |
| Limit hit | no room left                  | red notification             |
| Status  | account passes or fails         | notification                 |

Each alert fires once when things get worse. It fires again if the account
recovers and then falls back.

Change the levels in `config.json`:

- `warnAtPercentLeft`, `dangerAtPercentLeft`: the two levels above.
- `warnAtDollarsLeft`: also warn below this many dollars left (0 = off).
- `pollSeconds`: how often to check (minimum 5). It slows down on its own
  with many accounts, to stay inside MyFundedPerps' limit of 60 reads a minute.
- `onlyAccounts`: list of account ids or numbers to watch; empty = all.
- `desktopNotifications`, `sound`: true or false.
- `popupBox`: an on-top box that stays until you click OK (or 60 seconds).
  `"danger"` (default) shows it for Danger and Limit hit, `"all"` for every
  alert, `"off"` never.

## Sync your trades into the journal

`mfp-sync.mjs` copies your MyFundedPerps accounts, closed trades, challenge fees
and payouts into the free [Closer Funded trading journal](https://closerfunded.com/tools/trading-journal).
It uses the same Read Only key.

1. Double-click `sync.cmd` (or run `node mfp-sync.mjs`). It saves
   `myfundedperps-journal-DATE.json` in this folder.
2. Open the journal → **Data** tab → **Sync from MyFundedPerps** → pick that file.

Run it again whenever you like. Trades already in the journal get their
numbers refreshed; your notes, setups, mistakes and ratings are kept. Nothing
is uploaded anywhere: the file goes from your PC into your own browser.

The API only gives payout totals, not dates, so each account shows one payout
line with the total and the number of payouts.

## Test the alerts

Run `node risk-alert.mjs --test-alert`. It shows a sample Warning, then a
sample Danger alert. No key or account needed.

## No popup?

- **Focus Assist** (Windows 10) or **Do not disturb** (Windows 11) hides
  notifications. Turn it off, or add Windows PowerShell to its priority list.
- Settings → System → Notifications: notifications on, and **Windows
  PowerShell** allowed.
- The Danger box ignores both of these, so you still get the alerts that matter
  most.


## Good to know

- Values come from MyFundedPerps' own risk snapshot. When a position has no
  fresh price, the table shows "stale" for that market; equity and rooms may
  then show "—" until prices are back.
- The API is in beta, so MyFundedPerps may change it. If the tool stops
  working after one of their updates, the script needs updating to match.
- This is a warning tool, not a stop. MyFundedPerps measures the limits
  itself; your own stop losses are still what protects the account.
