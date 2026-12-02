# Solana Long-Tail Radar

Analytics dashboard for Solana tokens — trending DEX pools, fresh launches, top tokens by market cap, biggest movers, and token lookup by name, symbol, or mint address — with live market and on-chain data from the **CoinGecko API**.

Built for the **Long Tail Hackathon** (CoinGecko API × Superteam), **Analytics, Data & Media** track, 1–15 December 2026.

**Live demo:** [https://rizal817.github.io/solana-longtail-radar/](https://rizal817.github.io/solana-longtail-radar/) — demo video (Unlisted): [https://www.youtube.com/watch?v=-rwskDmnH54](https://www.youtube.com/watch?v=-rwskDmnH54)

![Solana Long-Tail Radar dashboard](docs/screenshot-dashboard.png)

## What it does

- **Trending Solana pools** — the most active Solana DEX pools right now (price, 24h change, 24h volume, FDV, liquidity, buys/sells, DEX). Click any row for pool details.
- **Fresh launches** — the newest Solana pools as they appear on-chain, with age, price, FDV and first volume, so new tokens can be spotted early.
- **Top Solana tokens** — Solana-ecosystem tokens ranked by market cap, with 7-day sparklines and 24h/7d changes. Click any row for full analytics.
- **Biggest movers** — top gainers and losers over the last 24h, computed live from the top-50 Solana tokens.
- **Token lookup** — search by name or symbol, or paste a Solana mint address to resolve the token directly.
- **Token detail view** — price, market cap, FDV, volume, 24h high/low, ATH/ATL, and a 24H / 7D / 30D price chart with hover crosshair.
- **Live updates** — data refreshes every 90 seconds; the app queues requests and falls back to cached data when the Demo API rate limit is hit, instead of going blank.

## How CoinGecko API is used

Every number on the page comes from the CoinGecko API — there is no other data source and no mock data. The data layer is `api.js`; the UI in `app.js` only renders what the API returns.

| Feature | CoinGecko API endpoint |
|---|---|
| SOL price + 24h change/volume | `GET /simple/price?ids=solana` |
| Total market cap, BTC dominance, coins tracked | `GET /global` |
| Trending Solana pools | `GET /onchain/networks/solana/trending_pools` (+ `?include=base_token` in Pro mode — any `include` returns 401 on the Demo API) |
| Fresh launches | `GET /onchain/networks/solana/new_pools` (same `include` rule as above) |
| Top Solana tokens + sparklines | `GET /coins/markets?category=solana-ecosystem&sparkline=true` |
| Token search (name / symbol) | `GET /search?query=…` |
| Token lookup by mint address | `GET /coins/solana/contract/{mint_address}` |
| Token detail (market cap, ATH/ATL, …) | `GET /coins/{id}` |
| Price chart (24H / 7D / 30D) | `GET /coins/{id}/market_chart?days=…` |

On-chain pool data is powered by the CoinGecko Onchain API (GeckoTerminal). The Solana focus is enforced by using the `solana` network path on every on-chain call and the `solana-ecosystem` category for market rankings.

## Demo API vs Pro API

- **Live demo (public site):** runs on the free **CoinGecko Demo API** (`https://api.coingecko.com/api/v3`) with **no API key in the browser**. All endpoints above are available on the Demo API, so the demo is fully functional.
- **Local development:** the same code runs against the **CoinGecko Pro API** when a key is supplied at runtime (see Setup). The Pro key is injected by the dev server from an environment variable and never written to any file. Pro-only endpoints (pool OHLCV, pool trades, token-by-mint onchain detail) are not used by the front-end, so Demo and Pro behaviour are identical for visitors.

## Setup

Requirements: Node.js 18+ (only for the optional dev server; the site itself is static HTML/CSS/JS with zero dependencies and no build step).

```bash
# 1. Clone the repo
git clone https://github.com/Rizal817/solana-longtail-radar.git
cd solana-longtail-radar

# 2. Demo mode (no key needed) — just open index.html, or serve it:
npx serve .
# or: python3 -m http.server 8000

# 3. Pro mode (local dev with your CoinGecko Pro key):
cp .env.example .env        # then put your key in .env
COINGECKO_API_KEY="your-key-here" node server.mjs 8080
# open http://localhost:8080/ — the badge in the header shows "Pro API"
```

> **Never commit `.env` or any file containing a real API key.** `.env` is in `.gitignore`. The key is only ever read from the `COINGECKO_API_KEY` environment variable by `server.mjs` and injected into the served page at runtime.

## Deployment

The site is fully static. To publish it on GitHub Pages:

```bash
git push origin main   # repo: github.com/Rizal817/solana-longtail-radar
# GitHub → repository Settings → Pages → Source: Deploy from a branch → main / (root)
```

The live URL will be `https://rizal817.github.io/solana-longtail-radar/`.

## Project structure

```
index.html      Page structure (header, market strip, 5 sections, footer, modal)
styles.css      Dark theme, responsive layout (no frameworks)
api.js          CoinGecko data layer: Demo/Pro modes, request queue, cache, 429 handling
app.js          UI + rendering + token/pool detail modal + lookup
chart.js        Dependency-free canvas price chart + sparklines
server.mjs      Optional local dev server (serves files, injects Pro key from env)
.env.example    Template for local Pro key (never commit a real key)
```

## Attribution

Market data provided by [CoinGecko API](https://www.coingecko.com/en/api). On-chain DEX data powered by CoinGecko Onchain (GeckoTerminal). Built for the [Long Tail Hackathon](https://superteam.fun/earn/hackathon/long-tail) — Analytics, Data & Media track.

Prices in USD. Not financial advice.
