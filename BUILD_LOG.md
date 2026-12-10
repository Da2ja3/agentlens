# AgentLens build log

## 10 December 2026

- Claimed the complimentary CoinGecko Analyst API access (Tally form, submitted 10 Dec 2026). The key is being emailed to da2ja3@gmail.com and had not arrived when this was built.
- Built the app to work now on the CoinGecko public API (`https://api.coingecko.com/api/v3`), with the Analyst key wired through an env var (`COINGECKO_API_KEY`) via the Netlify serverless proxy (`netlify/functions/coingecko.js`) for when it arrives. No key is committed anywhere.
- Verified live, without a key: `/coins/markets` (solana-ecosystem), `/search/trending`, `/onchain/networks/solana/trending_pools`, `/coins/solana`, `/simple/price`.
- Built as a static site (plain HTML/CSS/JS, no build step) so a judge can run it from the README with one command.
- Fixed during testing: ATH change and ATH date are per-currency objects in the CoinGecko response (needed `.usd`); the leaderboard grid had one column too few, which wrapped the Watch button; stablecoins, wrapped tokens, pegged dollars and tokenised funds are filtered from the leaderboard; watchlist tokens outside the top 30 get prices from `/simple/price`.
- Screenshots in `docs/` were taken with a headless browser against a local dev proxy (`dev-proxy.py`), because the sandbox browser has no direct internet egress. In a normal browser the app calls the CoinGecko API directly.
- Repo: https://github.com/Da2ja3/agentlens (public).
- Demo: https://da2ja3.github.io/agentlens/ (goes live once GitHub Pages is enabled in the repo settings).

## Still outstanding (not part of this build)

- The CoinGecko Analyst API key arrived on 10 Dec 2026 and was verified working the same day: Pro API ping returns 200 with the key in the header, and 401 without it. The Netlify proxy function was tested end to end locally with the key from the environment (ping and markets calls both 200, real data). The key is not stored in any file or in the repo. What is still needed: set `COINGECKO_API_KEY` in the Netlify site environment (dashboard: Site settings, Environment variables) once the site is linked to Netlify. The Netlify CLI is not installed here and linking needs the Netlify account login, so that step is outstanding.
- The demo video (shot list and script in `DEMO_VIDEO_SHOTLIST.md`) still needs recording. Limit: 3 minutes.
- The Superteam submission itself (track listing: Long Tail: AI Agents with Coingecko Data) still needs submitting before 15 Dec 2026, 23:59 UTC.
- Per the Builder Kit checklist, post about the build on X and tag @coingecko_api and @superteam.
- GitHub Pages still needs enabling in the repo settings (Settings, then Pages, deploy from branch `main`, folder root). The connector used to create the repo cannot change that setting.
- The three screenshots in `docs/` are PNG files. They could not be pushed through the GitHub connector, which only accepts text files, so they need uploading to `docs/` in the repo through the GitHub web interface for the README images to render.
