// MyFundedPerps -> Closer Funded trading journal sync: READ-ONLY.
//
// Reads your accounts and closed trades from the MyFundedPerps API and writes
// a file you load into the journal (closerfunded.com/tools/trading-journal,
// Data tab, "Sync from MyFundedPerps"). Syncing again updates the numbers and
// keeps your notes, setups, mistakes and ratings.
//
// Run: node mfp-sync.mjs                (or double-click sync.cmd)
// Uses the same key as the risk alert: key.txt or MFP_API_KEY. Read Only is enough.
// Only sends GET requests, only to MyFundedPerps' API hosts.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ALLOWED_HOSTS = ['developers.myfundedperpetuals.com', 'sandbox.myfundedperpetuals.com'];
const MAX_PAGES = 200; // 100 trades a page

function fail(msg) { console.error(`\n  ${msg}\n`); process.exit(1); }

function loadKey() {
  let key = (process.env.MFP_API_KEY || '').trim();
  const file = join(HERE, 'key.txt');
  if (!key && existsSync(file)) key = readFileSync(file, 'utf8').split(/\r?\n/)[0].trim();
  if (!key) fail('No API key. Put it in key.txt (first line) or set MFP_API_KEY. See README.md.');
  if (!/^fp_(live|test)_[A-Za-z0-9_-]+$/.test(key)) fail('That does not look like a MyFundedPerps API key (fp_live_ or fp_test_).');
  return key;
}

function baseUrl(key) {
  const url = process.env.MFP_BASE_URL || (key.startsWith('fp_test_') ? 'https://sandbox.myfundedperpetuals.com' : 'https://developers.myfundedperpetuals.com');
  const u = new URL(url);
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (!(local || (u.protocol === 'https:' && ALLOWED_HOSTS.includes(u.hostname)))) fail(`Refusing to send your key to ${u.host}.`);
  return u.origin;
}

// Stay under the per-key limit: 60 reads a minute live, 30 on the sandbox.
let gap = 1100, last = 0;
async function apiGet(base, key, path) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = last + gap - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const r = await fetch(base + path, { method: 'GET', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if (r.status === 429) {
      const s = parseInt(r.headers.get('retry-after') || '60', 10);
      console.log(`  Rate limited; waiting ${s}s...`);
      await new Promise((res) => setTimeout(res, s * 1000));
      continue;
    }
    if (r.status === 401) fail('MyFundedPerps rejected the key (401). Check it was copied fully and has not been revoked.');
    if (!r.ok) { let d = ''; try { d = (await r.json())?.error?.message || ''; } catch {} throw new Error(`HTTP ${r.status} on ${path.split('?')[0]}${d ? `: ${d}` : ''}`); }
    return r.json();
  }
  throw new Error('Still rate limited after several tries. Run it again in a minute.');
}

const ms = (t) => (t == null ? null : t < 1e12 ? t * 1000 : t);
const pad = (n) => String(n).padStart(2, '0');
const localDT = (t) => { const d = new Date(ms(t)); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const round2 = (n) => Math.round(n * 100) / 100;
const REASONS = { take_profit: 'take profit', stop_loss: 'stop loss', liquidation: 'liquidation', reversal: 'reversal', system: 'the system', user: 'me' };

function toTrade(p, accountId) {
  const fees = Math.abs(p.fees ?? 0);
  const funding = p.funding ?? 0;
  const gross = p.exit_price != null && p.entry_price != null ? (p.exit_price - p.entry_price) * p.size * (p.side === 'short' ? -1 : 1) : null;
  const rp = p.realized_pnl ?? gross ?? 0;
  // If realized P&L equals the price move, it is before fees: take fees out and add funding.
  const beforeFees = gross != null && Math.abs(rp - gross) <= Math.max(0.01, Math.abs(gross) * 0.001);
  const pnl = round2(beforeFees ? rp - fees + funding : rp);
  return {
    id: `mfp-${p.id}`, accountId, time: localDT(p.closed_at ?? p.opened_at), symbol: String(p.coin || p.symbol || '').toUpperCase(),
    side: p.side === 'short' ? 'short' : 'long', pnl,
    entry: p.entry_price ?? null, exit: p.exit_price ?? null, stop: null, size: p.size ?? null, contract: 1, fees: fees || null, risk: null,
    setup: '', mistakes: [], emotion: '', plan: '', grade: '',
    notes: p.close_reason ? `Closed by ${REASONS[p.close_reason] ?? p.close_reason}.` : '',
    images: [], created: ms(p.opened_at) ?? Date.now(), source: 'mfp',
    mfp: { realized_pnl: p.realized_pnl ?? null, fees: p.fees ?? null, funding: p.funding ?? null, close_reason: p.close_reason ?? null },
  };
}

async function main() {
  const key = loadKey();
  const base = baseUrl(key);
  if (key.startsWith('fp_test_')) gap = 2100;
  console.log(`\n  Reading your MyFundedPerps accounts from ${base} ...`);
  const accs = (await apiGet(base, key, '/v1/accounts')).data ?? [];
  if (!accs.length) fail('No accounts found for this key.');
  const accounts = [], trades = [];
  for (const a of accs) {
    const label = a.display_name || a.name || a.account_number;
    let req = {};
    try { req = (await apiGet(base, key, `/v1/accounts/${encodeURIComponent(a.id)}`)).data?.risk?.requirements ?? {}; } catch {}
    const mine = [];
    let cursor = '';
    for (let page = 0; page < MAX_PAGES; page++) {
      const q = `account_id=${encodeURIComponent(a.id)}&status=closed&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const j = await apiGet(base, key, `/v1/positions?${q}`);
      for (const p of j.data ?? []) if (p.status !== 'open') mine.push(toTrade(p, `mfp-${a.id}`));
      if (!j.has_more || !j.next_cursor) break;
      cursor = j.next_cursor;
    }
    mine.sort((x, y) => x.time.localeCompare(y.time));
    trades.push(...mine);
    const lastDay = mine.length ? mine[mine.length - 1].time.slice(0, 10) : undefined;
    const created = localDT(a.created_at).slice(0, 10);
    const lost = a.status === 'failed' || a.status === 'closed';
    const paid = a.payouts_received;
    accounts.push({
      id: `mfp-${a.id}`, name: label, firm: 'myfundedperps', size: a.starting_balance,
      dailyPct: req.daily_loss_pct ?? null, maxPct: req.max_drawdown_pct ?? null, maxType: 'static', targetPct: req.profit_target_pct ?? null,
      created: ms(a.created_at) ?? Date.now(),
      stage: lost ? 'failed' : a.status === 'passed' ? 'passed' : a.stage === 'funded' ? 'funded' : 'evaluation',
      kind: a.stage, cost: a.costs?.net?.total ?? null, bought: created,
      passedOn: a.stage === 'funded' ? created : undefined,
      endedOn: lost ? lastDay : undefined,
      endNote: lost ? (a.status === 'closed' ? 'Closed' : 'Breached a limit') : undefined,
      payouts: paid && paid.total > 0 ? [{ id: `mfp-payouts-${a.id}`, date: lastDay ?? created, amount: round2(paid.total), count: paid.count, synced: true }] : [],
      source: 'mfp', mfpNumber: a.account_number,
    });
    console.log(`  ${label}: ${a.stage}, ${a.status}, ${mine.length} closed trade${mine.length === 1 ? '' : 's'}`);
  }
  const d = new Date();
  const name = `myfundedperps-journal-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  writeFileSync(join(HERE, name), JSON.stringify({ app: 'closer-funded-journal', version: 1, sync: 'myfundedperps', exported: d.toISOString(), accounts, trades, images: {} }));
  console.log(`\n  Saved ${trades.length} trades from ${accounts.length} account${accounts.length === 1 ? '' : 's'} to:\n  ${join(HERE, name)}`);
  console.log('\n  Next: open closerfunded.com/tools/trading-journal, Data tab, "Sync from MyFundedPerps", and pick that file.\n');
}

main().catch((e) => fail(`Sync failed: ${e.message}`));
