// MyFundedPerps risk alert: READ-ONLY.
//
// Watches your MyFundedPerps challenge accounts and warns you (Windows
// notification + sound + console) when equity gets close to the daily loss
// floor or the max drawdown floor.
//
// It only ever sends GET requests. There is no code in this file that places,
// changes or closes orders. Use a "Read Only" API key so the key itself
// cannot trade either.
//
// Run: node risk-alert.mjs            (or double-click start.cmd)
//      node risk-alert.mjs --test-alert   (shows a sample warning and danger alert; no key needed)
// Settings: config.json. API key: environment variable MFP_API_KEY, or the
// first line of key.txt next to this file. Never share the key.

import { readFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ALLOWED_HOSTS = ['developers.myfundedperpetuals.com', 'sandbox.myfundedperpetuals.com'];

// ---------- settings ----------
const DEFAULTS = {
  pollSeconds: 15,
  // Alert when the room left is at or below these shares of the full allowance.
  // Example for a $10,000 account with a 3% DLL: allowance $300, so 50% fires
  // at $150 left, 25% at $75 left.
  warnAtPercentLeft: 50,
  dangerAtPercentLeft: 25,
  // Optional dollar alerts on top of the percentages; 0 turns them off.
  warnAtDollarsLeft: 0,
  desktopNotifications: true,
  sound: true,
  // On-top box that stays until clicked (or 60s): 'danger' (default), 'all' or 'off'.
  popupBox: 'danger',
  onlyAccounts: [], // account ids or account numbers; empty = every active account
};

function loadConfig() {
  const p = join(HERE, 'config.json');
  if (!existsSync(p)) return { ...DEFAULTS };
  try {
    return { ...DEFAULTS, ...JSON.parse(readFileSync(p, 'utf8')) };
  } catch (e) {
    fail(`config.json is not valid JSON: ${e.message}`);
  }
}

function loadKey() {
  let key = (process.env.MFP_API_KEY || '').trim();
  const file = join(HERE, 'key.txt');
  if (!key && existsSync(file)) key = readFileSync(file, 'utf8').split(/\r?\n/)[0].trim();
  if (!key) fail('No API key. Put it in key.txt (first line) or set the MFP_API_KEY environment variable. See README.md.');
  if (!/^fp_(live|test)_[A-Za-z0-9_-]+$/.test(key)) fail('That does not look like a MyFundedPerps API key (it should start with fp_live_ or fp_test_).');
  return key;
}

function baseUrl(key) {
  // Test keys only work on the sandbox host, live keys on the live host.
  const url = process.env.MFP_BASE_URL || (key.startsWith('fp_test_') ? 'https://sandbox.myfundedperpetuals.com' : 'https://developers.myfundedperpetuals.com');
  const u = new URL(url);
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  // Never send the key anywhere except MyFundedPerps (or a local test server).
  if (!(local || (u.protocol === 'https:' && ALLOWED_HOSTS.includes(u.hostname)))) fail(`Refusing to send your key to ${u.host}.`);
  return u.origin;
}

function fail(msg) {
  console.error(`\n  ${msg}\n`);
  process.exit(1);
}

// ---------- API (GET only) ----------
async function apiGet(base, key, path) {
  const r = await fetch(base + path, {
    method: 'GET',
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 429) {
    const wait = parseInt(r.headers.get('retry-after') || '60', 10);
    const err = new Error(`rate limited, waiting ${wait}s`);
    err.retryAfter = wait;
    throw err;
  }
  if (r.status === 401) fail('MyFundedPerps rejected the key (401). Check it was copied fully and has not been revoked.');
  if (!r.ok) {
    let detail = '';
    try { detail = (await r.json())?.error?.message || ''; } catch {}
    throw new Error(`HTTP ${r.status}${detail ? `: ${detail}` : ''}`);
  }
  return r.json();
}

// ---------- alert logic ----------
const usd = (n) => (n == null ? '—' : (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const pct = (n) => (n == null ? '—' : `${n.toFixed(0)}%`);

// One limit (daily or max) for one account: how much room is left, as dollars
// and as a share of the full allowance.
function limitState(acc, kind) {
  const r = acc.risk || {};
  const room = kind === 'daily' ? r.daily_loss_room : r.max_drawdown_room;
  const limitPct = kind === 'daily' ? r.requirements?.daily_loss_pct : r.requirements?.max_drawdown_pct;
  if (room == null || !limitPct || !(acc.starting_balance > 0)) return null;
  // The docs name it a percent (3 = 3%). If it ever arrives as a fraction (0.03), scale it.
  const p = limitPct <= 1 ? limitPct * 100 : limitPct;
  const allowance = (acc.starting_balance * p) / 100;
  return { room, allowance, left: allowance > 0 ? (room / allowance) * 100 : null };
}

function level(state, cfg) {
  if (!state) return 'ok';
  if (state.room <= 0) return 'breach';
  if (state.left != null && state.left <= cfg.dangerAtPercentLeft) return 'danger';
  if (state.left != null && state.left <= cfg.warnAtPercentLeft) return 'warn';
  if (cfg.warnAtDollarsLeft > 0 && state.room <= cfg.warnAtDollarsLeft) return 'warn';
  return 'ok';
}
const RANK = { ok: 0, warn: 1, danger: 2, breach: 3 };

// Remember the last level per account+limit, so each alert fires once when the
// level gets worse, not every poll. It re-arms when the account recovers.
const lastLevel = new Map();
const lastStatus = new Map();

function notify(cfg, title, body, urgent) {
  const stamp = new Date().toLocaleTimeString();
  console.log(`\n  [${stamp}] ${urgent ? '!!' : '! '} ${title}: ${body}`);
  if (process.platform !== 'win32') { if (cfg.sound) process.stdout.write('\x07'); return; }
  if (!cfg.desktopNotifications && !cfg.sound) return;
  // Windows: a sound, a modern toast (balloon as fallback), and for urgent alerts
  // an on-top box that Focus Assist can't hide. Text goes in through environment
  // variables and into the toast as XML text nodes, never into the command.
  const ps = `
$title = $env:MFP_TITLE; $body = $env:MFP_BODY; $urgent = $env:MFP_URGENT -eq '1'
if ($env:MFP_SOUND -eq '1') { if ($urgent) { [System.Media.SystemSounds]::Hand.Play() } else { [System.Media.SystemSounds]::Exclamation.Play() }; Start-Sleep -Milliseconds 1500 }
if ($env:MFP_TOAST -eq '1') {
  try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null
    $x = New-Object Windows.Data.Xml.Dom.XmlDocument
    $scen = if ($urgent) { ' scenario="reminder"' } else { '' }
    $x.LoadXml('<toast' + $scen + '><visual><binding template="ToastGeneric"><text></text><text></text></binding></visual><actions><action content="OK" arguments="ok" activationType="foreground"/></actions></toast>')
    $t = $x.GetElementsByTagName('text')
    $t.Item(0).AppendChild($x.CreateTextNode($title)) > $null
    $t.Item(1).AppendChild($x.CreateTextNode($body)) > $null
    $app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($x))
  } catch {
    Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing
    $n = New-Object System.Windows.Forms.NotifyIcon
    $n.Icon = if ($urgent) { [System.Drawing.SystemIcons]::Error } else { [System.Drawing.SystemIcons]::Warning }
    $n.Visible = $true; $n.ShowBalloonTip(10000, $title, $body, $(if ($urgent) { 'Error' } else { 'Warning' })); Start-Sleep -Seconds 11; $n.Dispose()
  }
}
if ($env:MFP_BOX -eq '1') {
  $icon = if ($urgent) { 16 } else { 48 }
  (New-Object -ComObject WScript.Shell).Popup($body, 60, $title, $icon + 4096) > $null
}`;
  const box = cfg.desktopNotifications && (cfg.popupBox === 'all' || (cfg.popupBox !== 'off' && urgent));
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], {
    env: {
      ...process.env, MFP_API_KEY: '', MFP_TITLE: title.slice(0, 63), MFP_BODY: body.slice(0, 255),
      MFP_URGENT: urgent ? '1' : '0', MFP_SOUND: cfg.sound ? '1' : '0', MFP_TOAST: cfg.desktopNotifications ? '1' : '0', MFP_BOX: box ? '1' : '0',
    },
    stdio: 'ignore',
    windowsHide: true,
  });
  child.on('error', (e) => console.log(`  (desktop alert failed: ${e.message})`));
  pending.add(child);
  child.on('exit', () => pending.delete(child));
}
const pending = new Set();

function checkAccount(acc, cfg) {
  const label = acc.display_name || acc.name || acc.account_number;
  const prevStatus = lastStatus.get(acc.id);
  if (prevStatus && prevStatus !== acc.status) {
    notify(cfg, `${label}: ${acc.status.toUpperCase()}`, `Account status changed from ${prevStatus} to ${acc.status}.`, acc.status === 'failed');
  }
  lastStatus.set(acc.id, acc.status);
  if (acc.status !== 'active') return;

  for (const kind of ['daily', 'max']) {
    const st = limitState(acc, kind);
    const lv = level(st, cfg);
    const k = `${acc.id}:${kind}`;
    const prev = lastLevel.get(k) ?? 'ok';
    if (RANK[lv] > RANK[prev]) {
      const name = kind === 'daily' ? 'Daily loss limit' : 'Max loss';
      const msg = lv === 'breach'
        ? `${name} reached. Room left ${usd(st.room)}.`
        : `${usd(st.room)} left before the ${name.toLowerCase()} floor (${pct(st.left)} of ${usd(st.allowance)}). Size down or stop for today.`;
      notify(cfg, `${label}: ${lv === 'breach' ? 'LIMIT HIT' : lv === 'danger' ? 'DANGER' : 'Warning'}`, msg, lv !== 'warn');
    }
    lastLevel.set(k, lv);
  }
}

function printTable(accounts) {
  const rows = accounts.map((a) => {
    const d = limitState(a, 'daily');
    const m = limitState(a, 'max');
    const r = a.risk || {};
    return {
      account: (a.display_name || a.name || a.account_number).slice(0, 22),
      stage: a.stage,
      status: a.status,
      equity: usd(r.equity),
      'daily room': d ? `${usd(d.room)} (${pct(d.left)})` : a.status === 'active' ? 'no DLL' : '—',
      'max room': m ? `${usd(m.room)} (${pct(m.left)})` : '—',
      'to target': usd(r.remaining_profit_equity),
      marks: r.marks_complete === false ? `stale: ${(r.missing_markets || []).join(',')}` : 'ok',
    };
  });
  console.clear();
  console.log(`MyFundedPerps risk alert (read-only)  ${new Date().toLocaleString()}  Ctrl+C to stop\n`);
  if (rows.length) console.table(rows);
  else console.log('  No matching accounts.');
}

// ---------- main loop ----------
async function main() {
  const cfg = loadConfig();
  if (process.argv.includes('--test-alert')) {
    notify(cfg, 'Test account', 'Warning: $150.00 left before the daily loss limit floor (50% of $300.00). Size down or stop for today.', false);
    await new Promise((r) => setTimeout(r, 4000));
    notify(cfg, 'Test account', 'DANGER: $60.00 left before the daily loss limit floor (20% of $300.00). Stop trading this account today.', true);
    console.log('\n  Showing the alerts. Click OK on the box to finish.');
    while (pending.size) await new Promise((r) => setTimeout(r, 300));
    console.log('\n  Test alerts sent. If no popup appeared, see "No popup?" in README.md.');
    return;
  }
  const key = loadKey();
  const base = baseUrl(key);
  // Live keys allow 60 GET requests a minute; one poll is one request.
  const every = Math.max(5, Number(cfg.pollSeconds) || 15);
  console.log(`Connecting to ${base} ...`);

  for (;;) {
    let wait = every;
    try {
      const j = await apiGet(base, key, '/v1/accounts');
      let accounts = (j.data ?? []).filter((a) => a.status === 'active' || lastStatus.has(a.id));
      if (cfg.onlyAccounts.length) accounts = accounts.filter((a) => cfg.onlyAccounts.includes(a.id) || cfg.onlyAccounts.includes(a.account_number));
      // The account detail carries the fresh risk snapshot; read it for each active account.
      for (const a of accounts) {
        if (a.status === 'active') {
          const d = await apiGet(base, key, `/v1/accounts/${encodeURIComponent(a.id)}`);
          a.risk = d.data?.risk;
        }
      }
      printTable(accounts);
      for (const a of accounts) checkAccount(a, cfg);
      // Stay well under the 60 GET/minute key limit: each poll costs 1 list
      // request plus 1 detail request per active account. Cap at ~40/minute.
      const perPoll = 1 + accounts.filter((a) => a.status === 'active').length;
      wait = Math.max(every, Math.ceil((perPoll * 60) / 40));
    } catch (e) {
      if (e.retryAfter) wait = e.retryAfter;
      console.log(`\n  [${new Date().toLocaleTimeString()}] Could not read accounts: ${e.message}. Retrying in ${wait}s.`);
    }
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

main();
