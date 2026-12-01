// Solana Long-Tail Radar — UI + rendering.
// All market data comes from the CoinGecko API via api.js (CG object).
// No API key is used or stored anywhere in this front-end code.

(function () {
  'use strict';

  // ---------- helpers ----------
  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }
  function fmtUsd(v, d) {
    var n = num(v);
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(2) + 'K';
    if (n >= 1) return '$' + n.toFixed(d != null ? d : 2);
    if (n >= 0.01) return '$' + n.toFixed(4);
    if (n > 0) return '$' + n.toPrecision(3);
    return '$0';
  }
  function fmtNum(v) {
    var n = num(v);
    if (n == null) return '—';
    return n.toLocaleString('en-US');
  }
  function fmtPct(v) {
    var n = num(v);
    if (n == null) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function pctClass(v) {
    var n = num(v);
    if (n == null) return '';
    return n >= 0 ? 'up' : 'down';
  }
  function timeAgo(iso) {
    if (!iso) return '—';
    var s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return s + 's ago';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Token icon with graceful fallback: if the CoinGecko image fails to
  // load (offline, blocked), show a coloured initial instead of a broken icon.
  function imgHtml(url, symbol) {
    var initial = (symbol || '?').charAt(0).toUpperCase();
    if (!url) return '<span class="tok-img ph">' + esc(initial) + '</span>';
    return '<img class="tok-img" src="' + esc(url) + '" alt="" loading="lazy" data-initial="' +
      esc(initial) + '" onerror="window.__imgFallback(this)">';
  }
  window.__imgFallback = function (img) {
    var s = document.createElement('span');
    s.className = 'tok-img ph';
    s.textContent = img.getAttribute('data-initial') || '?';
    img.replaceWith(s);
  };

  // ---------- state ----------
  var state = {
    sol: null, global: null, trending: [], trendingTokens: {},
    fresh: [], tokens: [], loadedAt: null, loading: false, rateLimited: false
  };

  function setStatus(msg, kind) {
    var n = $('#statusbar');
    if (!n) return;
    n.textContent = msg;
    n.className = 'statusbar' + (kind ? ' ' + kind : '');
  }

  CG.onStatus(function (s) {
    if (s.state === 'loading') setStatus('Loading data from CoinGecko…');
    else if (s.state === 'rate-limited') {
      state.rateLimited = true;
      setStatus('CoinGecko rate limit reached — showing cached data, retrying…', 'warn');
    } else if (s.state === 'ok') {
      state.rateLimited = false;
      setStatus(state.loadedAt ? 'Data updated ' + state.loadedAt.toLocaleTimeString() + ' · Data by CoinGecko API' : 'Data by CoinGecko API');
    } else if (s.state === 'error') {
      setStatus('Could not reach CoinGecko — showing last good data. Press Refresh to retry.', 'warn');
    }
  });

  // ---------- market strip ----------
  function renderMarketStrip() {
    var sol = state.sol && state.sol.solana;
    var g = state.global && state.global.data;
    var solPrice = $('#m-sol-price'), solChg = $('#m-sol-chg');
    if (sol) {
      solPrice.textContent = fmtUsd(sol.usd);
      solChg.textContent = fmtPct(sol.usd_24h_change);
      solChg.className = 'stat-change ' + pctClass(sol.usd_24h_change);
      $('#m-sol-vol').textContent = '24h vol ' + fmtUsd(sol.usd_24h_vol);
    }
    if (g) {
      $('#m-total-mcap').textContent = fmtUsd(g.total_market_cap && g.total_market_cap.usd);
      var chg = g.market_cap_change_percentage_24h_usd;
      var chgEl = $('#m-total-chg');
      chgEl.textContent = fmtPct(chg);
      chgEl.className = 'stat-change ' + pctClass(chg);
      $('#m-btc-dom').textContent = (g.market_cap_percentage && g.market_cap_percentage.btc != null)
        ? g.market_cap_percentage.btc.toFixed(1) + '%' : '—';
      $('#m-active').textContent = fmtNum(g.active_cryptocurrencies) + ' coins tracked';
    }
    var eco = state.tokens.reduce(function (a, t) { return a + (num(t.market_cap) || 0); }, 0);
    $('#m-eco-mcap').textContent = eco ? fmtUsd(eco) : '—';
  }

  // ---------- trending pools ----------
  function tokenInfo(pool) {
    var rel = pool.relationships && pool.relationships.base_token;
    var id = rel && rel.data && rel.data.id;
    var t = id && state.trendingTokens[id];
    return t || null;
  }
  function poolBaseSymbol(pool) {
    var t = tokenInfo(pool);
    if (t) return t.symbol;
    return (pool.attributes.name || '').split('/')[0].trim() || '—';
  }
  function poolBaseName(pool) {
    var t = tokenInfo(pool);
    if (t) return t.name;
    return (pool.attributes.name || '').split('/')[0].trim() || '—';
  }
  function poolBaseImage(pool) {
    var t = tokenInfo(pool);
    return t && t.image_url ? t.image_url : '';
  }
  function poolCoinId(pool) {
    var t = tokenInfo(pool);
    return t && t.coingecko_coin_id ? t.coingecko_coin_id : null;
  }

  function renderTrending() {
    var body = $('#trending-body');
    body.innerHTML = '';
    state.trending.slice(0, 10).forEach(function (pool, i) {
      var a = pool.attributes;
      var h24 = a.price_change_percentage || {};
      var vol = a.volume_usd || {};
      var tx = (a.transactions && a.transactions.h24) || {};
      var img = poolBaseImage(pool);
      var tr = el('tr', 'clickable');
      tr.innerHTML =
        '<td class="rank">' + (i + 1) + '</td>' +
        '<td><span class="tok">' + imgHtml(img, poolBaseSymbol(pool)) +
        '<span><b>' + esc(poolBaseSymbol(pool)) + '</b><small>' + esc(poolBaseName(pool)) + '</small></span></span></td>' +
        '<td class="num">' + fmtUsd(a.base_token_price_usd) + '</td>' +
        '<td class="num ' + pctClass(h24.h24) + '">' + fmtPct(h24.h24) + '</td>' +
        '<td class="num">' + fmtUsd(vol.h24) + '</td>' +
        '<td class="num">' + fmtUsd(a.fdv_usd) + '</td>' +
        '<td class="num">' + fmtUsd(a.reserve_in_usd) + '</td>' +
        '<td class="num">' + fmtNum(tx.buys) + ' / ' + fmtNum(tx.sells) + '</td>' +
        '<td>' + esc(pool.relationships && pool.relationships.dex && pool.relationships.dex.data ? pool.relationships.dex.data.id : '—') + '</td>';
      tr.addEventListener('click', function () { openPoolDetail(pool); });
      body.appendChild(tr);
    });
    $('#trending-count').textContent = state.trending.length ? 'Top ' + Math.min(10, state.trending.length) + ' pools' : '';
  }

  // ---------- fresh launches ----------
  function renderFresh() {
    var body = $('#fresh-body');
    body.innerHTML = '';
    state.fresh.slice(0, 10).forEach(function (pool, i) {
      var a = pool.attributes;
      var h24 = a.price_change_percentage || {};
      var vol = a.volume_usd || {};
      var tx = (a.transactions && a.transactions.h24) || {};
      var img = poolBaseImage(pool);
      var tr = el('tr', 'clickable');
      tr.innerHTML =
        '<td class="rank">' + (i + 1) + '</td>' +
        '<td><span class="tok">' + imgHtml(img, poolBaseSymbol(pool)) +
        '<span><b>' + esc(poolBaseSymbol(pool)) + '</b><small>' + esc(poolBaseName(pool)) + '</small></span></span></td>' +
        '<td>' + timeAgo(a.pool_created_at) + '</td>' +
        '<td class="num">' + fmtUsd(a.base_token_price_usd) + '</td>' +
        '<td class="num ' + pctClass(h24.h24) + '">' + fmtPct(h24.h24) + '</td>' +
        '<td class="num">' + fmtUsd(vol.h24) + '</td>' +
        '<td class="num">' + fmtUsd(a.fdv_usd) + '</td>' +
        '<td class="num">' + fmtUsd(a.reserve_in_usd) + '</td>' +
        '<td class="num">' + fmtNum(tx.buys) + ' / ' + fmtNum(tx.sells) + '</td>';
      tr.addEventListener('click', function () { openPoolDetail(pool); });
      body.appendChild(tr);
    });
    $('#fresh-count').textContent = state.fresh.length ? 'Newest ' + Math.min(10, state.fresh.length) + ' pools' : '';
  }

  // ---------- top tokens + movers ----------
  function renderTokens() {
    var body = $('#tokens-body');
    body.innerHTML = '';
    state.tokens.slice(0, 25).forEach(function (t, i) {
      var tr = el('tr', 'clickable');
      tr.innerHTML =
        '<td class="rank">' + (t.market_cap_rank || i + 1) + '</td>' +
        '<td><span class="tok">' + imgHtml(t.image, t.symbol) +
        '<span><b>' + esc(t.symbol.toUpperCase()) + '</b><small>' + esc(t.name) + '</small></span></span></td>' +
        '<td class="num">' + fmtUsd(t.current_price) + '</td>' +
        '<td class="num ' + pctClass(t.price_change_percentage_24h) + '">' + fmtPct(t.price_change_percentage_24h) + '</td>' +
        '<td class="num ' + pctClass(t.price_change_percentage_7d_in_currency) + '">' + fmtPct(t.price_change_percentage_7d_in_currency) + '</td>' +
        '<td class="num">' + fmtUsd(t.market_cap) + '</td>' +
        '<td class="num">' + fmtUsd(t.total_volume) + '</td>' +
        '<td><canvas class="spark" width="110" height="32"></canvas></td>';
      tr.addEventListener('click', function () { openTokenDetail(t.id, t); });
      body.appendChild(tr);
      var spark = t.sparkline_in_7d && t.sparkline_in_7d.price;
      ChartKit.drawSparkline(tr.querySelector('.spark'), spark, num(t.price_change_percentage_7d_in_currency) >= 0);
    });
    $('#tokens-count').textContent = state.tokens.length ? 'Top ' + Math.min(25, state.tokens.length) + ' by market cap' : '';
    renderMovers();
  }

  function renderMovers() {
    var sorted = state.tokens.filter(function (t) { return num(t.price_change_percentage_24h) != null; });
    var gainers = sorted.slice().sort(function (a, b) { return b.price_change_percentage_24h - a.price_change_percentage_24h; }).slice(0, 5);
    var losers = sorted.slice().sort(function (a, b) { return a.price_change_percentage_24h - b.price_change_percentage_24h; }).slice(0, 5);
    function fill(id, list) {
      var box = $(id);
      box.innerHTML = '';
      list.forEach(function (t) {
        var row = el('div', 'mover-row');
        row.innerHTML = '<span class="tok">' + imgHtml(t.image, t.symbol) +
          '<span><b>' + esc(t.symbol.toUpperCase()) + '</b><small>' + esc(t.name) + '</small></span></span>' +
          '<span class="num ' + pctClass(t.price_change_percentage_24h) + '">' + fmtPct(t.price_change_percentage_24h) + '</span>' +
          '<span class="num">' + fmtUsd(t.current_price) + '</span>';
        row.addEventListener('click', function () { openTokenDetail(t.id, t); });
        box.appendChild(row);
      });
    }
    fill('#gainers', gainers);
    fill('#losers', losers);
  }

  // ---------- detail modal ----------
  var modal = null, modalChartDays = 7, modalCoinId = null, modalCoinData = null;

  function openModal() {
    if (!modal) {
      modal = $('#modal');
      modal.querySelector('.modal-close').addEventListener('click', closeModal);
      modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    }
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
  }

  function modalSkeleton(title, sub) {
    var body = $('#modal-body');
    body.innerHTML =
      '<div class="modal-head"><div><h3>' + esc(title) + '</h3><p>' + esc(sub || '') + '</p></div></div>' +
      '<div class="loading">Loading data from CoinGecko…</div>';
    openModal();
  }

  function openPoolDetail(pool) {
    var a = pool.attributes;
    var coinId = poolCoinId(pool);
    var img = poolBaseImage(pool);
    var h24 = a.price_change_percentage || {};
    var vol = a.volume_usd || {};
    var tx = (a.transactions && a.transactions.h24) || {};
    var body = $('#modal-body');
    body.innerHTML =
      '<div class="modal-head"><div class="tok big">' + imgHtml(img, poolBaseSymbol(pool)) +
      '<span><b>' + esc(poolBaseSymbol(pool)) + ' / ' + esc((a.name || '').split('/')[1] || '') + '</b><small>' + esc(poolBaseName(pool)) + ' · pool ' + esc(a.address.slice(0, 8)) + '…' + esc(a.address.slice(-4)) + '</small></span></div>' +
      '<div class="modal-price">' + fmtUsd(a.base_token_price_usd) + ' <span class="' + pctClass(h24.h24) + '">' + fmtPct(h24.h24) + ' (24h)</span></div></div>' +
      '<div class="stat-grid">' +
      statHtml('FDV', fmtUsd(a.fdv_usd)) + statHtml('Market cap', fmtUsd(a.market_cap_usd)) +
      statHtml('Liquidity', fmtUsd(a.reserve_in_usd)) + statHtml('24h volume', fmtUsd(vol.h24)) +
      statHtml('24h buys', fmtNum(tx.buys)) + statHtml('24h sells', fmtNum(tx.sells)) +
      statHtml('1h change', fmtPct(h24.h1)) + statHtml('Created', timeAgo(a.pool_created_at)) +
      '</div>' +
      '<div class="modal-actions">' +
      '<a class="btn" target="_blank" rel="noopener" href="https://solscan.io/account/' + esc(a.address) + '">View pool on Solscan ↗</a>' +
      (coinId
        ? '<button class="btn primary" id="modal-view-token">View full token analytics</button>'
        : '<button class="btn primary" id="modal-find-token">Find token analytics</button>') +
      '</div>' +
      '<p class="fine" id="modal-find-note">Pool data by CoinGecko Onchain API · ' + esc(pool.relationships && pool.relationships.dex && pool.relationships.dex.data ? pool.relationships.dex.data.id : '') + ' on Solana</p>';
    openModal();
    if (coinId) {
      $('#modal-view-token').addEventListener('click', function () { openTokenDetail(coinId, null); });
    } else {
      $('#modal-find-token').addEventListener('click', function () {
        var note = $('#modal-find-note');
        if (note) note.textContent = 'Searching CoinGecko for ' + poolBaseSymbol(pool) + '…';
        CG.searchCoins(poolBaseSymbol(pool)).then(function (r) {
          var sym = poolBaseSymbol(pool).toLowerCase();
          var hit = (r.coins || []).find(function (c) { return (c.symbol || '').toLowerCase() === sym; }) ||
            (r.coins || [])[0];
          if (!hit) throw new Error('not listed');
          openTokenDetail(hit.id, null);
        }).catch(function () {
          if (note) note.textContent = 'This token is not listed on CoinGecko yet — pool data above is still live.';
        });
      });
    }
  }

  function statHtml(label, value) {
    return '<div class="stat"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }

  function openTokenDetail(coinId, rowData) {
    modalCoinId = coinId; modalChartDays = 7; modalCoinData = rowData || null;
    var title = rowData ? rowData.name + ' (' + rowData.symbol.toUpperCase() + ')' : coinId;
    modalSkeleton(title, 'Loading token analytics…');
    CG.coinDetail(coinId).then(function (d) {
      modalCoinData = d;
      renderTokenModal(d);
      return CG.coinChart(coinId, 7);
    }).then(function (chart) {
      drawModalChart(chart);
    }).catch(function (err) {
      var b = $('#modal-body');
      if (b) b.innerHTML += '<p class="fine warn">Chart could not be loaded (' + esc(err.message || 'error') + '). Stats above are still live CoinGecko data.</p>';
    });
  }

  function renderTokenModal(d) {
    var md = d.market_data || {};
    var body = $('#modal-body');
    body.innerHTML =
      '<div class="modal-head"><div class="tok big">' + imgHtml(d.image && d.image.small, d.symbol) +
      '<span><b>' + esc(d.name) + ' (' + esc((d.symbol || '').toUpperCase()) + ')</b><small>Rank #' + fmtNum(md.market_cap_rank) + ' · ' + esc((d.categories || []).slice(0, 2).join(', ')) + '</small></span></div>' +
      '<div class="modal-price">' + fmtUsd(md.current_price && md.current_price.usd) +
      ' <span class="' + pctClass(md.price_change_percentage_24h) + '">' + fmtPct(md.price_change_percentage_24h) + ' (24h)</span></div></div>' +
      '<div class="chart-tabs">' +
      '<button data-days="1">24H</button><button data-days="7" class="active">7D</button><button data-days="30">30D</button>' +
      '<span class="chart-note">Price chart · CoinGecko API</span></div>' +
      '<canvas id="modal-chart" height="220"></canvas>' +
      '<div class="stat-grid">' +
      statHtml('Market cap', fmtUsd(md.market_cap && md.market_cap.usd)) +
      statHtml('Fully diluted', fmtUsd(md.fully_diluted_valuation && md.fully_diluted_valuation.usd)) +
      statHtml('24h volume', fmtUsd(md.total_volume && md.total_volume.usd)) +
      statHtml('24h high', fmtUsd(md.high_24h && md.high_24h.usd)) +
      statHtml('24h low', fmtUsd(md.low_24h && md.low_24h.usd)) +
      statHtml('7d change', fmtPct(md.price_change_percentage_7d)) +
      statHtml('All-time high', fmtUsd(md.ath && md.ath.usd)) +
      statHtml('All-time low', fmtUsd(md.atl && md.atl.usd)) +
      '</div>' +
      '<div class="modal-actions">' +
      '<a class="btn" target="_blank" rel="noopener" href="https://www.coingecko.com/en/coins/' + esc(d.id) + '">View on CoinGecko ↗</a>' +
      (d.platforms && d.platforms.solana ? '<a class="btn" target="_blank" rel="noopener" href="https://solscan.io/token/' + esc(d.platforms.solana) + '">View on Solscan ↗</a>' : '') +
      '</div>' +
      '<p class="fine">Market data by CoinGecko API · Prices in USD</p>';
    body.querySelectorAll('.chart-tabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        body.querySelectorAll('.chart-tabs button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        modalChartDays = parseInt(btn.getAttribute('data-days'), 10);
        var c = $('#modal-chart');
        if (c) c.style.opacity = '0.4';
        CG.coinChart(modalCoinId, modalChartDays).then(drawModalChart).catch(function () {
          if (c) c.style.opacity = '1';
        });
      });
    });
  }

  function drawModalChart(chart) {
    var c = $('#modal-chart');
    if (!c || !chart || !chart.prices) return;
    c.style.opacity = '1';
    ChartKit.drawChart(c, chart.prices);
  }

  // ---------- lookup ----------
  function doLookup() {
    var q = $('#lookup-input').value.trim();
    var out = $('#lookup-result');
    if (!q) { out.textContent = 'Type a token name, symbol, or paste a Solana mint address.'; return; }
    out.textContent = 'Searching CoinGecko…';
    var isMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q);
    var p = isMint
      ? CG.coinByMint(q).then(function (d) { return d.id; })
      : CG.searchCoins(q).then(function (r) {
          var coins = (r.coins || []).filter(function (c) { return c.id; });
          if (!coins.length) throw new Error('No token found for "' + q + '"');
          return coins[0].id;
        });
    p.then(function (id) {
      out.textContent = '';
      openTokenDetail(id, null);
    }).catch(function (err) {
      out.textContent = 'Not found: ' + err.message + ' — try another name, symbol, or mint address.';
    });
  }

  // ---------- loading ----------
  // Each section loads independently: one failing endpoint must never
  // blank the rest of the dashboard.
  function step(promise, apply) {
    return promise.then(apply).catch(function (err) {
      console.warn('Section failed:', err && err.message);
    });
  }
  function loadAll(fresh) {
    if (state.loading) return Promise.resolve();
    state.loading = true;
    state.trendingTokens = {};
    setStatus('Loading data from CoinGecko…');
    return Promise.all([
      step(CG.solPrice(), function (d) { state.sol = d; renderMarketStrip(); }),
      step(CG.globalStats(), function (d) { state.global = d; renderMarketStrip(); }),
      step(CG.trendingPools(), function (d) {
        state.trending = d.data || [];
        (d.included || []).forEach(function (t) {
          if (t.type === 'token') state.trendingTokens[t.id] = t.attributes;
        });
        renderTrending();
      }),
      step(CG.newPools(1), function (d) {
        state.fresh = d.data || [];
        (d.included || []).forEach(function (t) {
          if (t.type === 'token') state.trendingTokens[t.id] = t.attributes;
        });
        renderFresh(); renderTrending();
      }),
      step(CG.topSolanaTokens(), function (d) { state.tokens = d || []; renderTokens(); renderMarketStrip(); })
    ]).then(function () {
      state.loading = false;
      state.loadedAt = new Date();
      renderMarketStrip();
      setStatus('Data updated ' + state.loadedAt.toLocaleTimeString() + ' · Data by CoinGecko API');
    });
  }

  // ---------- init ----------
  function init() {
    var modeBadge = $('#mode-badge');
    modeBadge.textContent = CG.mode === 'pro' ? 'Pro API' : 'Demo API';
    modeBadge.className = 'badge ' + (CG.mode === 'pro' ? 'pro' : 'demo');
    $('#refresh-btn').addEventListener('click', function () { loadAll(true); });
    $('#lookup-btn').addEventListener('click', doLookup);
    $('#lookup-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLookup(); });
    document.querySelectorAll('.nav-link').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var t = document.querySelector(a.getAttribute('href'));
        if (t) t.scrollIntoView({ behavior: 'smooth' });
      });
    });
    loadAll(false);
    setInterval(function () { if (!document.hidden) loadAll(true); }, 90 * 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
