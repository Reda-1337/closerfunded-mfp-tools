# Closer Funded chart indicators for MyFundedPerps

Three free Pine indicators for the MyFundedPerps trade chart. Both only read the
chart: they can't see your account or place, change or close trades.

## Closer Sessions & Sweeps (`gold-sessions-sweeps.pine`)

Built for gold, works on any market, on charts of 1 hour and below.

**Add it on MyFundedPerps with share code `MFP-ZVZS-BNVY`** (Scripts → share code field → Add),
or open the [shared page](https://myfundedperpetuals.com/scripts/shared/Me7XfeLbNjjogM52e9Vjiy4tac4SGZ_9wjez7bNBfDk)
and select **Copy To My Scripts**.

- Boxes the **Asia, London and New York** sessions (New York time; change the
  times and colours in Inputs).
- Keeps each session's **high and low** on the chart as a dashed line until
  price takes it, then marks the sweep: "London high swept".
- Draws the **previous day high and low**, the **previous week high and low**
  and **today's open**, and marks the first sweep of yesterday's high or low.

## Closer Trade Checklist (`trade-checklist.pine`)

A pre-trade checklist in a panel. A trade is ready only when every box is ticked:

- **Gold**, on a **trading day** (Friday and the weekend off by default)
- Inside **your session** (default 07:00-16:00 New York time, daylight saving handled); the panel shows the time now and your window
- Built for **5m-15m** charts: the sweep look-back is in minutes, and the panel warns on higher timeframes
- **Losses today** below your limit (type them in; one loss and it says stop)
- **Trend** agrees: price above the fast EMA and the slow MA for longs, below both for shorts
- A level was **swept and reclaimed**: the Asia, London or previous-day low for a
  long (high for a short), taken within the last bars and closed back beyond it

When it's ready, the panel shows the **entry**, a **stop beyond the sweep** (plus
an ATR buffer), the **target** in R and the **size** for your risk, and marks the
bar. Pick **Evaluation** or **Funded** in Inputs: same setup, different risk.
Alerts fire when a long or short becomes ready.

## Closer Prop Risk Guard (`prop-risk-guard.pine`)

A small panel for **before you enter**:

- **Max size** for your stop, with fees in and out
- **Risk if stopped**, cut automatically if it is more than half of today's
  room left (you can change the half)
- **Daily room left**, **stop-outs left today** and **max loss room left**

The chart already shows your daily loss limit and target once you are in a
trade, so the Risk Guard's own lines are off by default. Turn them on in
Inputs if you want them.

Chart scripts can't read your account, so you type your current equity and
today's P&L into Inputs. For live numbers with sound and desktop alerts, use
the free risk alert: https://closerfunded.com/tools/risk-alert

Defaults are a MyFundedPerps Elite 10K with 3% DLL: 3% daily loss limit, 5%
static max loss, and 0.005% fee per fill (the gold and oil rate).

## Add one

1. On MyFundedPerps open **Scripts**, choose **Import**, and paste the file.
   It shows **Compiles**.
2. Select **Save**, then turn on **Show On /trade**.
3. Open its **Inputs** to adjust it.

MIT licence. Made by [Closer Funded](https://closerfunded.com).
