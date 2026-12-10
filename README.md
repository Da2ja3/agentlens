# AgentLens

An AI agent that turns live CoinGecko market data into plain-English briefs for Solana tokens.

Built for the **Superteam x CoinGecko Long Tail hackathon, AI Agents track**, December 2026.

**Live demo:** https://da2ja3.github.io/agentlens/

## What it does

- **Solana ecosystem leaderboard.** Top Solana tokens by market cap, with price, 24h and 7d change and 24h volume. Stablecoins, wrapped tokens, pegged dollars and tokenised funds are filtered out so the board shows real market tokens.
- **Agent briefs.** Click any token and the agent writes a short plain-English brief from data it has just fetched: price, 24h and 7d change, volume, market-cap rank, distance from its all-time high, and whether it is trending. Every figure is traceable to the endpoint that produced it, listed under the brief. Nothing is invented. The agent also gives a rule-based verdict (Heating up / Steady / Cooling off), clearly labelled as AgentLens's own reading, not a CoinGecko rating.
- **Trending on Solana.** The hottest Solana pools right now, with price and 24h change.
- **Your watchlist.** Connect a Phantom wallet and the agent watches your tokens for you, flagging any that moved 5% or more in 24 hours. The watchlist is saved on your device, or under your wallet address when connected.
- **The agent runs on its own.** It re-checks the market every 3 minutes and on demand, and keeps an activity log of what it did each run.

## Screenshots

![Solana leaderboard with live prices](docs/screenshot-leaderboard.png)

![Agent brief for Solana, written from live data](docs/screenshot-brief.png)

![Watchlist with live prices](docs/screenshot-watchlist.png)

## Run it locally

No build step and no API key needed. The app uses the CoinGecko public API.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Or serve the folder with any static server, for example `npx serve`.

## Deploy

### GitHub Pages

1. Push this repo to GitHub.
2. In the repo, open Settings, then Pages.
3. Under "Build and deployment", choose "Deploy from a branch", branch `main`, folder `/ (root)`.
4. The site goes live at `https://<username>.github.io/agentlens/`.

### Netlify

1. Import the repo into Netlify, or run `netlify deploy --prod` from this folder.
2. Optional: set the environment variable `COINGECKO_API_KEY` to your CoinGecko Analyst key. The serverless function in `netlify/functions/coingecko.js` then proxies CoinGecko calls through the Pro API with the higher Analyst limits. Without the key, the site uses the public API and works the same way.
3. Never commit a real key. Copy `.env.example` to `.env` for local use only.

## How CoinGecko API is used

CoinGecko data is the core of the product: every number on screen comes from one of these calls.

| Need | Endpoint |
| --- | --- |
| Solana leaderboard | `GET /coins/markets?category=solana-ecosystem` (price, 24h/7d change, volume, market cap, rank) |
| Agent brief | `GET /coins/{id}` (market data: price, changes, volume, market cap, all-time high) |
| Trending status | `GET /search/trending` |
| Trending Solana pools | `GET /onchain/networks/solana/trending_pools` |
| Watchlist prices for tokens outside the top 30 | `GET /simple/price` |
| With an Analyst key (optional, via the Netlify proxy) | Same calls through `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header |

The public API is enough for the demo. When the Analyst key arrives, set it as `COINGECKO_API_KEY` in the Netlify environment and the proxy takes over automatically on Netlify deploys.

## How Solana is used

- **Wallet connect.** The "Connect Phantom wallet" button uses the Phantom injected provider (`window.solana`) to connect the user's Solana wallet. The watchlist is then saved under that wallet address.
- **Onchain data.** The trending pools panel reads live Solana pools from CoinGecko's onchain API (`/onchain/networks/solana/trending_pools`).
- **SOL balance.** After connecting, the app reads the wallet's SOL balance with `@solana/web3.js` (`Connection.getBalance`) against the Solana mainnet RPC.
- **Deep links.** Share a brief or a watchlist directly: `?token=solana` opens the Solana brief, `?watch=solana,jupiter-exchange-solana,raydium` pre-loads a watchlist.

## Local development

`dev-proxy.py` is a small dev-only proxy that forwards requests to the CoinGecko API. It exists for environments where the browser has no direct internet access (for example, taking screenshots in a sandboxed headless browser). It is not part of the shipped app.

```bash
python3 dev-proxy.py   # listens on http://localhost:8472
# open http://localhost:8000/?apiBase=http://localhost:8472
```

## Attribution

Data by [CoinGecko](https://www.coingecko.com). Prices and market data are CoinGecko data; AgentLens adds plain-English briefs and its own rule-based readings on top. Not financial advice.

## Team

- Adedeji Adekunle — [@Chrixprime](https://x.com/Chrixprime) on X, [Da2ja3](https://github.com/Da2ja3) on GitHub.

Built 10 December 2026, during the Long Tail hackathon build window (1–15 December 2026).
