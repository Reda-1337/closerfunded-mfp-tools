# Closer Prop Risk Guard (MyFundedPerps chart indicator)

Before you click buy or sell, it shows on your chart:

- **Max size** for your stop, so one loss costs only what you planned
- **Risk if stopped**, including fees in and out
- **Daily room left** and **max loss room left**
- **Stop-outs left today** at this risk
- **The price where this trade would hit your daily limit**, drawn as a red dashed line
- Entry, stop and target lines

If your risk per trade is bigger than half of what is left of your daily room
(you can change the half), it cuts the size and says so. At the limit it
says "Don't trade".

Defaults are a MyFundedPerps Elite 10K with 3% DLL: 3% daily loss limit, 5%
static max loss, and 0.005% fee per fill (the gold and oil rate). Change them in
the indicator's Inputs to match your account.

## Add it

1. On MyFundedPerps open **Scripts**, choose **Import**, and paste
   `prop-risk-guard.pine`. It shows **Compiles**.
2. Select **Save**, then turn on **Show On /trade**.
3. Open its **Inputs** and set your starting balance, limits, and before each
   session your current equity and today's P&L.

## What it can't do

Chart scripts on MyFundedPerps can't read your account, so the equity and
today's P&L are typed in by you. For live numbers with sound and desktop
alerts, use the free risk alert: https://closerfunded.com/tools/risk-alert

It only draws on the chart. It can't place, change or close trades.

MIT licence. Made by [Closer Funded](https://closerfunded.com).
