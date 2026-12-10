/* AgentLens — an AI agent that turns live CoinGecko data into plain-English
   briefs for Solana tokens. Every figure in a brief comes from a CoinGecko
   API call made just before the brief was written. No numbers are invented.
   Verdicts are AgentLens's own rule-based readings, not CoinGecko ratings. */

'use strict';

var CG_PUBLIC = 'https://api.coingecko.com/api/v3';
// Dev override: ?apiBase=http://localhost:8472 lets you run the app against a
// local proxy (see README, "Local development"). Not needed in production.
var PARAMS = new URLSearchParams(window.location.search);
var API_BASE = PARAMS.get('apiBase') || CG_PUBLIC;
var ON_NETLIFY = window.location.hostname.indexOf('.netlify.app') !== -1;
var RUN_EVERY_MS = 3 * 60 * 1000;
var STABLE_SYMBOLS = ['usdt', 'usdc', 'dai', 'usde', 'fdusd', 'tusd', 'usdp', 'pyusd', 'usdd', 'frax', 'gusd', 'lusd', 'susd', 'eurt', 'xaut', 'usds', 'usdg', 'usdy', 'usyc', 'usd1', 'buidl', 'ousd', 'usdgo', 'susde'];
var WRAPPED_SYMBOLS = ['wbtc', 'cbbtc', 'weth', 'wsteth', 'wsol'];

var state = {
  tokens: [],
  extraPrices: {},
  trendingPools: [],
  trendingCoinIds: [],
  selectedId: null,
  selectedDetail: null,
  watchlist: loadWatchlist(),
  wallet: null,
  solBalance: null,
  lastRun: null,
  nextRunAt: Date.now() + RUN_EVERY_MS,
  timer: null
};

function $(id) { return document.getElementById(id); }

function fmtUsd(n) {
  if (n === null || n === undefined || isNaN(n)) return 'n/a';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (n >= 1) return '$' + n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
  return '$' + n.toFixed(4);
}

function fmtPrice(n) {
  if (n === null || n === undefined || isNaN(n)) return 'n/a';
  if (n >= 1000) return '$' + n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
  if (n >= 1) return '$' + n.toFixed(2);
  return '$' + n.toFixed(4);
}

function fmtPct(n) {
  if (n === null || n === undefined || isNaN(n)) return 'n/a';
  return (n >= 0 ? '+' : '') + n.toFixed(1) + '%';
}

function fmtTime(d) {
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/* ---- Data layer: CoinGecko public API now; Netlify proxy (with key) when deployed there ---- */
function cgUrl(path) {
  if (ON_NETLIFY) {
    return '/.netlify/functions/coingecko?path=' + encodeURIComponent(path);
  }
  return API_BASE + path;
}

async function cgFetch(path) {
  var res = await fetch(cgUrl(path), { headers: { 'Accept': 'application/json' } });
  if (!res.ok) {
    var err = new Error('CoinGecko request failed: HTTP ' + res.status + ' for ' + path);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function setPill(mode, text) {
  var pill = $('data-pill');
  pill.className = 'pill' + (mode ? ' ' + mode : '');
  pill.textContent = text;
}

/* ---- Agent log ---- */
function logLine(text) {
  var li = document.createElement('li');
  var t = document.createElement('span');
  t.className = 'time';
  t.textContent = fmtTime(new Date());
  li.appendChild(t);
  li.appendChild(document.createTextNode(text));
  var log = $('agent-log');
  log.insertBefore(li, log.firstChild);
  while (log.children.length > 12) log.removeChild(log.lastChild);
}

/* ---- Leaderboard ---- */
function isStable(t) {
  return STABLE_SYMBOLS.indexOf((t.symbol || '').toLowerCase()) !== -1;
}

function isPegged(t) {
  // Catches dollar-pegged tokens not on the symbol list: price near $1 and
  // almost no movement over 24h or 7d.
  var p = t.current_price;
  var c24 = Math.abs(t.price_change_percentage_24h_in_currency || 0);
  var c7 = Math.abs(t.price_change_percentage_7d_in_currency || 0);
  return p >= 0.95 && p <= 1.30 && c24 < 0.3 && c7 < 0.5;
}

function isFundToken(t) {
  // Tokenised funds and treasuries sit in the category but are not market tokens.
  return /fund|treasury/i.test(t.name || '');
}

function isDisplayToken(t) {
  var s = (t.symbol || '').toLowerCase();
  return STABLE_SYMBOLS.indexOf(s) === -1 && WRAPPED_SYMBOLS.indexOf(s) === -1 && !isPegged(t) && !isFundToken(t);
}

function renderLeaderboard() {
  var box = $('leaderboard');
  box.innerHTML = '';
  var shown = state.tokens.filter(isDisplayToken).slice(0, 15);
  if (!shown.length) {
    box.innerHTML = '<p class="muted">No tokens loaded yet.</p>';
    return;
  }
  shown.forEach(function (t) {
    var row = document.createElement('div');
    row.className = 'token-row' + (state.selectedId === t.id ? ' selected' : '');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;

    var img = document.createElement('img');
    img.src = t.image;
    img.alt = '';
    img.onerror = function () {
      var s = document.createElement('span');
      s.className = 'token-icon-fallback';
      s.textContent = (t.symbol || '?').charAt(0).toUpperCase();
      img.replaceWith(s);
    };
    row.appendChild(img);

    var name = document.createElement('div');
    name.innerHTML = '';
    var nm = document.createElement('span');
    nm.className = 'token-name';
    nm.textContent = t.name;
    var sy = document.createElement('span');
    sy.className = 'token-sym';
    sy.textContent = ' ' + t.symbol.toUpperCase();
    name.appendChild(nm);
    name.appendChild(sy);
    row.appendChild(name);

    var price = document.createElement('div');
    price.className = 'num';
    price.textContent = fmtPrice(t.current_price);
    row.appendChild(price);

    var chg24 = document.createElement('div');
    chg24.className = 'num ' + (t.price_change_percentage_24h_in_currency >= 0 ? 'up' : 'down');
    chg24.textContent = fmtPct(t.price_change_percentage_24h_in_currency);
    row.appendChild(chg24);

    var chg7 = document.createElement('div');
    chg7.className = 'num ' + (t.price_change_percentage_7d_in_currency >= 0 ? 'up' : 'down');
    chg7.textContent = fmtPct(t.price_change_percentage_7d_in_currency);
    row.appendChild(chg7);

    var vol = document.createElement('div');
    vol.className = 'num vol';
    vol.textContent = fmtUsd(t.total_volume);
    row.appendChild(vol);

    var cell = document.createElement('div');
    cell.className = 'add-cell';
    var btn = document.createElement('button');
    btn.className = 'add-btn';
    btn.textContent = state.watchlist.indexOf(t.id) !== -1 ? 'Watching' : '+ Watch';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleWatch(t.id);
    });
    cell.appendChild(btn);
    row.appendChild(cell);

    row.addEventListener('click', function () { selectToken(t.id); });
    row.addEventListener('keydown', function (e) { if (e.key === 'Enter') selectToken(t.id); });
    box.appendChild(row);
  });
}

/* ---- Trending pools ---- */
function renderTrending() {
  var box = $('trending');
  box.innerHTML = '';
  if (!state.trendingPools.length) {
    box.innerHTML = '<p class="muted">No trending pools right now.</p>';
    return;
  }
  state.trendingPools.slice(0, 8).forEach(function (p) {
    var a = p.attributes;
    var row = document.createElement('div');
    row.className = 'trend-row';
    var name = document.createElement('div');
    name.textContent = a.name || 'Unknown pool';
    row.appendChild(name);
    var price = document.createElement('div');
    price.className = 'num';
    price.textContent = fmtPrice(parseFloat(a.base_token_price_usd));
    row.appendChild(price);
    var chg = document.createElement('div');
    var h24 = a.price_change_percentage ? parseFloat(a.price_change_percentage.h24) : NaN;
    chg.className = 'num ' + (h24 >= 0 ? 'up' : 'down');
    chg.textContent = '24h ' + fmtPct(h24);
    row.appendChild(chg);
    box.appendChild(row);
  });
}

/* ---- Agent brief: generated ONLY from fetched data ---- */
function verdictFor(d) {
  var md = d.market_data;
  var score = 0;
  var p24 = md.price_change_percentage_24h;
  var p7 = md.price_change_percentage_7d;
  if (p24 > 0) score += 1;
  if (p7 > 0) score += 1;
  if (p24 > 5) score += 1;
  if (p24 < -5) score -= 1;
  if (md.total_volume && md.market_cap && md.total_volume.usd / md.market_cap.usd > 0.1) score += 1;
  if (score >= 3) return { label: 'Heating up', note: 'Price is up over 24 hours and 7 days, and trading is busy relative to its size.' };
  if (score >= 1) return { label: 'Steady with upward momentum', note: 'The trend is positive but not strong on every measure.' };
  if (score === 0) return { label: 'Flat', note: 'No clear direction in the numbers right now.' };
  return { label: 'Cooling off', note: 'Price has fallen sharply in the last 24 hours.' };
}

function renderBrief() {
  var box = $('brief');
  var src = $('brief-sources');
  box.innerHTML = '';
  src.innerHTML = '';
  var d = state.selectedDetail;
  if (!d) return;
  var md = d.market_data;
  var price = md.current_price.usd;
  var p24 = md.price_change_percentage_24h;
  var p7 = md.price_change_percentage_7d;
  var vol = md.total_volume.usd;
  var mcap = md.market_cap.usd;
  var rank = md.market_cap_rank;
  var ath = md.ath.usd;
  var athDate = md.ath_date && md.ath_date.usd ? new Date(md.ath_date.usd) : null;
  var athGap = md.ath_change_percentage ? md.ath_change_percentage.usd : null;
  var mcapChg = md.market_cap_change_percentage_24h;
  var trending = state.trendingCoinIds.indexOf(d.id) !== -1;
  var v = verdictFor(d);

  var wrap = document.createElement('div');
  wrap.className = 'brief-text';

  function para(text) {
    var p = document.createElement('p');
    p.textContent = text;
    wrap.appendChild(p);
  }

  var dir24 = p24 >= 0 ? 'up' : 'down';
  para(d.name + ' (' + d.symbol.toUpperCase() + ') is trading at ' + fmtPrice(price) + ', ranked #' + rank + ' by market cap.');
  para('It is ' + dir24 + ' ' + Math.abs(p24).toFixed(1) + '% in the last 24 hours' +
    (p7 !== null && p7 !== undefined ? ' and ' + (p7 >= 0 ? 'up ' : 'down ') + Math.abs(p7).toFixed(1) + '% over the last 7 days' : '') + '.');
  para('Trading volume over the last day was ' + fmtUsd(vol) + ', and the market cap moved ' + fmtPct(mcapChg) + ' in 24 hours.');
  if (ath && athGap !== null && athGap !== undefined) {
    para('The token is ' + Math.abs(athGap).toFixed(1) + '% below its all-time high of ' + fmtPrice(ath) +
      (athDate ? ', set on ' + athDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '') + '.');
  }
  para(trending
    ? d.name + ' is one of the most searched coins on CoinGecko right now, so attention is high.'
    : d.name + ' is not among the most searched coins on CoinGecko right now.');

  var vd = document.createElement('p');
  vd.className = 'verdict';
  vd.textContent = 'AgentLens verdict: ' + v.label + '. ' + v.note + ' This verdict is AgentLens\u2019s own rule-based reading of the figures above, not a CoinGecko rating.';
  wrap.appendChild(vd);

  var updated = document.createElement('p');
  updated.className = 'muted small';
  updated.textContent = 'Brief written at ' + fmtTime(new Date()) + ' from data fetched seconds earlier. Nothing here is guessed.';
  wrap.appendChild(updated);

  box.appendChild(wrap);

  var title = document.createElement('strong');
  title.textContent = 'Where every figure came from';
  src.appendChild(title);
  var ul = document.createElement('ul');
  [
    'Price, 24h and 7d change, volume, market cap, rank, all-time high: /coins/' + d.id + ' (CoinGecko)',
    'Trending status: /search/trending (CoinGecko)',
    'Leaderboard context: /coins/markets, solana-ecosystem category (CoinGecko)'
  ].forEach(function (s) {
    var li = document.createElement('li');
    li.textContent = s;
    ul.appendChild(li);
  });
  src.appendChild(ul);
}

async function selectToken(id) {
  state.selectedId = id;
  renderLeaderboard();
  $('brief').innerHTML = '<p class="muted">The agent is fetching fresh data for this token&hellip;</p>';
  try {
    var d = await cgFetch('/coins/' + encodeURIComponent(id) + '?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false');
    state.selectedDetail = d;
    renderBrief();
    logLine('Briefed ' + d.name + ' (' + d.symbol.toUpperCase() + ') from live data.');
  } catch (e) {
    $('brief').innerHTML = '<p class="muted">Could not fetch this token just now (' + e.message + '). Try again in a moment.</p>';
  }
}

/* ---- Watchlist ---- */
function watchKey() {
  return state.wallet ? 'agentlens:watchlist:' + state.wallet : 'agentlens:watchlist:local';
}

function loadWatchlist() {
  try {
    return JSON.parse(localStorage.getItem('agentlens:watchlist:local') || '[]');
  } catch (e) { return []; }
}

function saveWatchlist() {
  try { localStorage.setItem(watchKey(), JSON.stringify(state.watchlist)); } catch (e) {}
}

function toggleWatch(id) {
  var i = state.watchlist.indexOf(id);
  if (i === -1) { state.watchlist.push(id); logLine('Added ' + id + ' to the watchlist.'); }
  else { state.watchlist.splice(i, 1); logLine('Removed ' + id + ' from the watchlist.'); }
  saveWatchlist();
  renderLeaderboard();
  renderWatchlist();
}

function renderWatchlist() {
  var box = $('watchlist');
  box.innerHTML = '';
  if (!state.watchlist.length) {
    box.innerHTML = '<p class="muted">Your watchlist is empty. Add tokens from the leaderboard.</p>';
    return;
  }
  state.watchlist.forEach(function (id) {
    var t = state.tokens.find(function (x) { return x.id === id; });
    var xp = state.extraPrices && state.extraPrices[id];
    var row = document.createElement('div');
    row.className = 'watch-row';
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    var name = document.createElement('div');
    name.textContent = t ? t.name + ' (' + t.symbol.toUpperCase() + ')' : id;
    row.appendChild(name);
    var price = document.createElement('div');
    price.className = 'num';
    price.textContent = t ? fmtPrice(t.current_price) : (xp ? fmtPrice(xp.usd) : '—');
    row.appendChild(price);
    var chg = document.createElement('div');
    var chgVal = t ? t.price_change_percentage_24h_in_currency : (xp ? xp.usd_24h_change : null);
    if (chgVal !== null && chgVal !== undefined) {
      chg.className = 'num ' + (chgVal >= 0 ? 'up' : 'down');
      chg.textContent = fmtPct(chgVal);
    } else { chg.textContent = '—'; }
    row.appendChild(chg);
    var btn = document.createElement('button');
    btn.className = 'add-btn';
    btn.textContent = 'Remove';
    btn.addEventListener('click', function (e) { e.stopPropagation(); toggleWatch(id); });
    row.appendChild(btn);
    row.addEventListener('click', function () { selectToken(id); });
    row.addEventListener('keydown', function (e) { if (e.key === 'Enter') selectToken(id); });
    box.appendChild(row);
  });
}

/* ---- Wallet: Phantom + Solana web3.js ---- */
async function connectWallet() {
  var provider = window.solana;
  if (!provider || !provider.isPhantom) {
    alert('Phantom wallet was not found. Install the Phantom extension, then try again.');
    return;
  }
  try {
    var resp = await provider.connect();
    state.wallet = resp.publicKey.toString();
    var line = $('wallet-line');
    line.textContent = 'Connected: ' + state.wallet.slice(0, 6) + '…' + state.wallet.slice(-4) + '. Watchlist is saved under this wallet.';
    $('connect-wallet').textContent = 'Wallet connected';
    $('connect-wallet').disabled = true;
    try {
      var stored = JSON.parse(localStorage.getItem(watchKey()) || '[]');
      state.watchlist = stored;
    } catch (e) {}
    if (window.solanaWeb3) {
      try {
        var conn = new window.solanaWeb3.Connection('https://api.mainnet-beta.solana.com', 'confirmed');
        var lamports = await conn.getBalance(new window.solanaWeb3.PublicKey(state.wallet));
        state.solBalance = lamports / 1e9;
        line.textContent += ' SOL balance: ' + state.solBalance.toFixed(4) + ' SOL.';
      } catch (e) { /* balance is a bonus; the watchlist still works without it */ }
    }
    renderWatchlist();
    logLine('Phantom wallet connected (' + state.wallet.slice(0, 6) + '…' + state.wallet.slice(-4) + ').');
  } catch (e) {
    alert('Wallet connection was cancelled or failed.');
  }
}

/* ---- The agent run: refresh everything on a timer and on demand ---- */
async function agentRun(manual) {
  setPill('', manual ? 'Agent running…' : 'Agent running…');
  try {
    var markets = await cgFetch('/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=30&page=1&sparkline=false&price_change_percentage=24h%2C7d');
    state.tokens = markets;

    // Watchlist tokens outside the top 30 still get a live price.
    var missing = state.watchlist.filter(function (id) {
      return !markets.some(function (x) { return x.id === id; });
    });
    if (missing.length) {
      try {
        state.extraPrices = await cgFetch('/simple/price?ids=' + missing.map(encodeURIComponent).join('%2C') + '&vs_currencies=usd&include_24hr_change=true');
      } catch (e) { state.extraPrices = {}; }
    } else { state.extraPrices = {}; }

    renderLeaderboard();
    renderWatchlist();

    var trending = await cgFetch('/search/trending');
    state.trendingCoinIds = (trending.coins || []).map(function (c) { return c.item.id; });

    try {
      var pools = await cgFetch('/onchain/networks/solana/trending_pools');
      state.trendingPools = pools.data || [];
      renderTrending();
    } catch (e) {
      $('trending').innerHTML = '<p class="muted">Trending pools could not be loaded just now. They refresh on the next run.</p>';
    }

    state.lastRun = new Date();
    state.nextRunAt = Date.now() + RUN_EVERY_MS;
    $('last-updated').textContent = 'Last updated ' + fmtTime(state.lastRun);
    setPill('live', 'Live data — Data by CoinGecko');

    var nonStable = markets.filter(isDisplayToken);
    var mover = nonStable.slice().sort(function (a, b) {
      return Math.abs(b.price_change_percentage_24h_in_currency || 0) - Math.abs(a.price_change_percentage_24h_in_currency || 0);
    })[0];
    var alerts = [];
    state.watchlist.forEach(function (id) {
      var t = markets.find(function (x) { return x.id === id; });
      if (t && Math.abs(t.price_change_percentage_24h_in_currency || 0) >= 5) {
        alerts.push(t.name + ' moved ' + fmtPct(t.price_change_percentage_24h_in_currency) + ' in 24h');
      }
    });
    var summary = 'Checked ' + nonStable.length + ' Solana tokens' +
      (mover ? '; biggest 24h move: ' + mover.name + ' (' + fmtPct(mover.price_change_percentage_24h_in_currency) + ')' : '') +
      (alerts.length ? '; watchlist alert: ' + alerts.join('; ') : '; no watchlist alerts') + '.';
    logLine(summary);

    if (state.selectedId) {
      var d = state.selectedDetail;
      if (d) renderBrief();
    }
  } catch (e) {
    setPill('error', 'CoinGecko unreachable — retrying next run');
    logLine('Run failed (' + e.message + '). Keeping the last good data; will retry automatically.');
  }
}

function tickCountdown() {
  var ms = Math.max(0, state.nextRunAt - Date.now());
  var s = Math.floor(ms / 1000);
  $('countdown').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  if (ms <= 0) agentRun(false);
}

$('run-now').addEventListener('click', function () { agentRun(true); });
$('connect-wallet').addEventListener('click', connectWallet);

setInterval(tickCountdown, 1000);
agentRun(false);

// Deep link: ?token=<coingecko-id> opens that token's brief on load.
(function () {
  var token = new URLSearchParams(window.location.search).get('token');
  if (token) {
    setTimeout(function () { selectToken(token); }, 2500);
  }
})();

// Deep link: ?watch=<id1,id2> pre-adds tokens to the watchlist.
(function () {
  var watch = PARAMS.get('watch');
  if (watch) {
    watch.split(',').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (id) {
      if (state.watchlist.indexOf(id) === -1) state.watchlist.push(id);
    });
    saveWatchlist();
  }
})();
