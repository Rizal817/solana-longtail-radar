// Minimal canvas line chart (no dependencies) for Solana Long-Tail Radar.
// Draws a price line with gradient fill, min/max labels and a hover crosshair.

(function (global) {
  'use strict';

  function fmtUsd(v, digits) {
    if (v == null || isNaN(v)) return '—';
    if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (v >= 1) return '$' + v.toFixed(digits != null ? digits : 2);
    if (v >= 0.01) return '$' + v.toFixed(4);
    return '$' + v.toPrecision(3);
  }

  function drawChart(canvas, prices, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var dpr = global.devicePixelRatio || 1;
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!prices || prices.length < 2) {
      ctx.fillStyle = '#8a93a6';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No chart data available', w / 2, h / 2);
      return;
    }

    var padL = 8, padR = 64, padT = 12, padB = 22;
    var vals = prices.map(function (p) { return p[1]; });
    var min = Math.min.apply(null, vals);
    var max = Math.max.apply(null, vals);
    if (min === max) { min -= 1; max += 1; }
    var range = max - min;
    var cw = w - padL - padR, ch = h - padT - padB;

    function x(i) { return padL + (i / (prices.length - 1)) * cw; }
    function y(v) { return padT + (1 - (v - min) / range) * ch; }

    var up = vals[vals.length - 1] >= vals[0];
    var line = up ? '#2fbf71' : '#f0455a';
    var accent = opts.color || line;

    // Gridlines + price labels
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.fillStyle = '#8a93a6';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    [0, 0.25, 0.5, 0.75, 1].forEach(function (f) {
      var gy = padT + f * ch;
      var gv = max - f * range;
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + cw, gy); ctx.stroke();
      ctx.fillText(fmtUsd(gv), padL + cw + 6, gy + 4);
    });

    // Area fill
    var grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
    grad.addColorStop(0, accent + '55');
    grad.addColorStop(1, accent + '00');
    ctx.beginPath();
    ctx.moveTo(x(0), y(vals[0]));
    for (var i = 1; i < prices.length; i++) ctx.lineTo(x(i), y(vals[i]));
    ctx.lineTo(x(prices.length - 1), padT + ch);
    ctx.lineTo(x(0), padT + ch);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.moveTo(x(0), y(vals[0]));
    for (var j = 1; j < prices.length; j++) ctx.lineTo(x(j), y(vals[j]));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Last point dot
    ctx.beginPath();
    ctx.arc(x(prices.length - 1), y(vals[vals.length - 1]), 3.5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    // Time labels
    ctx.fillStyle = '#8a93a6';
    ctx.textAlign = 'center';
    var first = new Date(prices[0][0]), last = new Date(prices[prices.length - 1][0]);
    var fmtD = function (d) {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
        ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    };
    ctx.fillText(fmtD(first), padL + 40, h - 6);
    ctx.fillText(fmtD(last), padL + cw - 40, h - 6);

    // Hover crosshair
    canvas.onmousemove = function (ev) {
      var rect = canvas.getBoundingClientRect();
      var mx = ev.clientX - rect.left;
      if (mx < padL || mx > padL + cw) return;
      var idx = Math.round(((mx - padL) / cw) * (prices.length - 1));
      drawChart(canvas, prices, opts);
      var cx = x(idx), cy = y(vals[idx]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + ch); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.strokeStyle = accent; ctx.stroke();
      var label = fmtUsd(vals[idx]) + '  ·  ' + fmtD(new Date(prices[idx][0]));
      ctx.font = '12px system-ui, sans-serif';
      var tw = ctx.measureText(label).width + 16;
      var bx = Math.min(Math.max(cx - tw / 2, padL), padL + cw - tw);
      ctx.fillStyle = 'rgba(20,24,34,0.95)';
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      roundRect(ctx, bx, padT + 6, tw, 22, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(label, bx + tw / 2, padT + 21);
    };
    canvas.onmouseleave = function () { drawChart(canvas, prices, opts); };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Tiny sparkline for table cells (prices array of numbers).
  function drawSparkline(canvas, values, up) {
    var ctx = canvas.getContext('2d');
    var dpr = global.devicePixelRatio || 1;
    var w = canvas.clientWidth || 110, h = canvas.clientHeight || 32;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    if (!values || values.length < 2) return;
    var min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    if (min === max) { min -= 1; max += 1; }
    var color = up == null ? (values[values.length - 1] >= values[0] ? '#2fbf71' : '#f0455a')
      : (up ? '#2fbf71' : '#f0455a');
    ctx.beginPath();
    values.forEach(function (v, i) {
      var px = (i / (values.length - 1)) * (w - 4) + 2;
      var py = h - 4 - ((v - min) / (max - min)) * (h - 8);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
  }

  global.ChartKit = { drawChart: drawChart, drawSparkline: drawSparkline, fmtUsd: fmtUsd };
})(window);
