# Closer Funded chart indicators for MyFundedPerps

Two free Pine indicators for the MyFundedPerps trade chart. Both only read the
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
