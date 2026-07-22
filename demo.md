
## **Demo tip**
1. Sign in → **Dashboard** → watch **"Streaming"** badge on watchlist
2. Open **Marketplace** → RSI SPY strategy → chart shows **Streaming** + price moving
3. With Finnhub: prices tick on every trade; without: updates every ~3s
The full stack is now: **live stream → guru strategies → algo execution → notifications → P&L**. Ready to pitch.


How to demo
Sign in as [guru@demo.com](mailto:guru@demo.com)
Open Guru → Strategies → select a strategy → see live chart with RSI or MA overlays
Open Marketplace → “RSI Mean Reversion — SPY” → chart shows SPY price + RSI panel + thresholds
When the algo fires (every ~15 min), green/red dots appear on the chart
To force a signal for demo: Guru → Emit signal manually, or wait for the automated runner.


End-to-end demo flow
Trader → Dashboard → link paper broker
Trader → Marketplace → subscribe to e.g. "RSI Mean Reversion — SPY"
Guru → Strategy Studio → strategy is already automated (seeded)
Wait ~15 min (or lower schedule_minutes in guru config) → algo evaluates market
Trader → Notifications (order filled) + Orders (strategy name) + Subscriptions (P&L)
Guru → Notifications ("Strategy signal: … ")