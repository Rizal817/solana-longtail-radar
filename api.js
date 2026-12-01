// CoinGecko data layer for Solana Long-Tail Radar.
//
// MODES
//  - DEMO (default, what the public live site uses): the free public
//    CoinGecko Demo API at https://api.coingecko.com/api/v3 — no key.
//  - PRO (local development / self-hosted): the Pro API at
//    https://pro-api.coingecko.com/api/v3 with the key supplied at runtime
//    through `window.__CG__` (injected by server.mjs from the
//    COINGECKO_API_KEY environment variable).
//
// The API key NEVER appears in any file shipped in this repo. The browser
// build reads it only from the runtime-injected `window.__CG__` object;
// if that object is absent, the app runs in Demo mode.
//
// RATE LIMITS (Demo API is strict: a handful of calls per minute)
//  - All requests go through one queue with a minimum gap between calls.
//  - Responses are cached in memory (60s TTL) and reused across views.
//  - A 429 response waits and retries once, then surfaces cached data
//    (if any) with a visible "rate limited" notice instead of failing.

(function (global) {
  'use strict';

  var DEMO_BASE = 'https://api.coingecko.com/api/v3';
  var PRO_BASE = 'https://pro-api.coingecko.com/api/v3';

  var cfg = global.__CG__ || {};
  var PRO_MODE = Boolean(cfg.apiKey);
  // An explicit baseUrl (e.g. a self-hosted proxy, or a local test
  // forwarder) wins in both modes; otherwise Demo vs Pro by key presence.
  var BASE = cfg.baseUrl || (PRO_MODE ? PRO_BASE : DEMO_BASE);

  var MIN_GAP_MS = 1200;      // spacing between requests (Demo rate limit)
  var CACHE_TTL_MS = 60 * 1000;
  var queue = Promise.resolve();
  var lastCallAt = 0;
  var cache = new Map();
  var listeners = { status: [] };

  function emitStatus(s) {
    listeners.status.forEach(function (fn) { try { fn(s); } catch (e) {} });
  }

  function onStatus(fn) { listeners.status.push(fn); }

  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  function request(path, opts) {
    opts = opts || {};
    var url = BASE + path;
    var cached = cache.get(url);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS && !opts.fresh) {
      return Promise.resolve(cached.data);
    }
    var job = queue.then(function () {
      var wait = MIN_GAP_MS - (Date.now() - lastCallAt);
      return wait > 0 ? sleep(wait) : null;
    }).then(function () {
      lastCallAt = Date.now();
      emitStatus({ state: 'loading', path: path });
      var headers = { 'Accept': 'application/json' };
      if (PRO_MODE) headers['x-cg-pro-api-key'] = cfg.apiKey;
      return fetch(url, { headers: headers });
    }).then(function (res) {
      if (res.status === 429) {
        emitStatus({ state: 'rate-limited', path: path });
        return sleep(10000).then(function () {
          lastCallAt = Date.now();
          var headers = { 'Accept': 'application/json' };
          if (PRO_MODE) headers['x-cg-pro-api-key'] = cfg.apiKey;
          return fetch(url, { headers: headers });
        });
      }
      return res;
    }).then(function (res) {
      if (!res.ok) {
        var err = new Error('CoinGecko request failed: ' + res.status + ' ' + path);
        err.status = res.status;
        throw err;
      }
      return res.json();
    }).then(function (data) {
      cache.set(url, { at: Date.now(), data: data });
      emitStatus({ state: 'ok', path: path });
      return data;
    }).catch(function (err) {
      emitStatus({ state: 'error', path: path, error: err });
      var stale = cache.get(url);
      if (stale) return stale.data; // fall back to stale cache, never blank
      throw err;
    });
    // Keep the queue alive even if this job fails.
    queue = job.then(function () {}, function () {});
    return job;
  }

  // ---- Endpoint wrappers (all of these work on the Demo API) ----
  function solPrice() {
    return request('/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true');
  }
  function globalStats() { return request('/global'); }
  function trendingPools() {
    // NOTE: any `include=` param on this endpoint is Pro-only on the
    // Demo API (returns 401). In Demo mode we call the plain endpoint
    // and resolve token identity on demand via /search. In Pro mode we
    // include base_token so rows show names/icons directly.
    var inc = PRO_MODE ? '?include=base_token' : '';
    return request('/onchain/networks/solana/trending_pools' + inc);
  }
  function newPools(page) {
    var inc = PRO_MODE ? '?include=base_token&' : '?';
    return request('/onchain/networks/solana/new_pools' + inc + 'page=' + (page || 1));
  }
  function topSolanaTokens() {
    return request('/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=50&page=1&sparkline=true&price_change_percentage=24h%2C7d');
  }
  function searchCoins(query) {
    return request('/search?query=' + encodeURIComponent(query));
  }
  function coinByMint(mintAddress) {
    return request('/coins/solana/contract/' + encodeURIComponent(mintAddress));
  }
  function coinDetail(coinId) {
    return request('/coins/' + encodeURIComponent(coinId) +
      '?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false');
  }
  function coinChart(coinId, days) {
    return request('/coins/' + encodeURIComponent(coinId) +
      '/market_chart?vs_currency=usd&days=' + days);
  }

  global.CG = {
    mode: PRO_MODE ? 'pro' : 'demo',
    baseUrl: BASE,
    onStatus: onStatus,
    request: request,
    solPrice: solPrice,
    globalStats: globalStats,
    trendingPools: trendingPools,
    newPools: newPools,
    topSolanaTokens: topSolanaTokens,
    searchCoins: searchCoins,
    coinByMint: coinByMint,
    coinDetail: coinDetail,
    coinChart: coinChart
  };
})(window);
