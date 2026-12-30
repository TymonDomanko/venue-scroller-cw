/* Carriageworks "Weather station" add-on: live readings from a Weather Underground personal weather station (the Holman station),
   styled like the Weather & safety page (weather-matched sky, drawn icon, wind dial, humidity ring, rain gauge, UV gauge).
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/station.js   (or all.js, which has everything)
   Readings come from the shared data worker's /pws/current route. Enter the station ID (and the API key, which is stored in this
   browser's setup and backups, not in this file) in the widget settings, or leave the key blank to use the worker's PWS_API_KEY secret.
   Tick "Use sample readings" to lay out a screen before the station is set up. */
(function () {
  var SAMPLE = { sample: true, updated: new Date().toISOString(), observed: new Date().toISOString(), station: { id: 'SAMPLE', name: 'Sample station' },
    tempC: 24.3, feelsC: 25.1, dewPointC: 16, humidity: 61, windKmh: 12, gustKmh: 22, windDir: 200, pressureHpa: 1012.3, rainRateMmh: 0, rainTodayMm: 1.2, uv: 3.2, solarWm2: 410 };
  var DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  var cache = {};   // one per station + key, refreshed every 2 minutes

  function load(w, ctx, done) {
    var st = which(w, ctx), id = st.id, key = st.key, base = (ctx.proxy || '').replace(/\/+$/, '');
    if (!id || w.sample) return;
    var ck = id + '|' + key, c = cache[ck] || (cache[ck] = { at: 0, busy: false, data: null });
    if (c.busy || Date.now() - c.at < 12e4) return;
    c.busy = true; c.at = Date.now();
    (base ? fetch(base + '/pws/current?stationId=' + encodeURIComponent(id), { headers: key ? { 'X-PWS-Key': key } : {} }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return r.ok ? j : { error: j.error || 'HTTP ' + r.status }; });
    }) : Promise.resolve({ error: 'No data worker set' })).catch(function (e) { return { error: String(e.message || e) }; })
      .then(function (d) { c.data = d; c.busy = false; done(); });
  }
  // this widget's own station, else the one already entered elsewhere in the setup (ctx.station), so it only has to be typed once
  function which(w, ctx) {
    var id = String(w.stationId || '').trim().toUpperCase(), key = String(w.apiKey || '').trim();
    if (!id && ctx.station) { var sd = ctx.station() || {}; id = String(sd.id || '').toUpperCase(); key = key || sd.key || ''; }
    return { id: id, key: key };
  }
  function pick(w, ctx) {
    if (w.sample) return SAMPLE;
    var st = which(w, ctx);
    if (!st.id) return { error: 'Enter the station ID in the widget settings' };
    return (cache[st.id + '|' + st.key] || {}).data;
  }
  function ago(iso) {
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
    return isNaN(m) ? '' : m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
  }
  var has = function (v) { return v != null && isFinite(v); };
  function isDay(ctx, d) {
    if (has(d.solarWm2)) return d.solarWm2 > 5;
    try { var h = +new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hour12: false, timeZone: (ctx.venue && ctx.venue.tz) || 'Australia/Sydney' }).format(new Date()) % 24; return h >= 6 && h < 19; } catch (e) { return true; }
  }

  // ---- drawn graphics (same look as the Weather & safety page) ----
  var SVG = function (vb, body) { return '<svg viewBox="' + vb + '" aria-hidden="true">' + body + '</svg>'; };
  var SUN = function (cx, cy, r) { var g = ''; for (var i = 0; i < 8; i++) g += '<rect x="' + (cx - 2.2) + '" y="' + (cy - r - 9) + '" width="4.4" height="7" rx="2.2" transform="rotate(' + (i * 45) + ' ' + cx + ' ' + cy + ')"/>'; return '<g fill="#ffd23f">' + g + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/></g>'; };
  var MOON = function (cx, cy, r) { return '<path fill="#f3efe0" d="M' + (cx + r * .35) + ' ' + (cy - r) + 'a' + r + ' ' + r + ' 0 1 0 ' + (r * .65) + ' ' + (r * 1.55) + 'a' + (r * .85) + ' ' + (r * .85) + ' 0 0 1 -' + (r * .65) + ' -' + (r * 1.55) + 'z"/>'; };
  var CLOUD = function (dx, dy, c) { return '<path fill="' + c + '" transform="translate(' + dx + ' ' + dy + ')" d="M18 46h30a11 11 0 0 0 0-22 15 15 0 0 0-28-4A12 12 0 0 0 18 46z"/>'; };
  function icon(raining, day, cloudy) {
    if (raining) return SVG('0 0 64 64', CLOUD(0, -6, '#dfe4ea') + '<g stroke="#7cc4ff" stroke-width="4" stroke-linecap="round"><path d="M22 46l-4 9M34 46l-4 9M46 46l-4 9"/></g>');
    if (cloudy) return SVG('0 0 64 64', (day ? SUN(26, 24, 11) : MOON(24, 24, 12)) + CLOUD(4, 6, '#f4f6f9'));
    return SVG('0 0 64 64', day ? SUN(32, 32, 14) : MOON(30, 32, 16));
  }
  function sky(raining, day, t) {
    if (!day) return 'linear-gradient(165deg,#081430 0%,#13285a 60%,#2a3f78 100%)';
    if (raining) return 'linear-gradient(165deg,#1b2a3f 0%,#2f4561 55%,#4b6383 100%)';
    if (t != null && t >= 35) return 'linear-gradient(165deg,#b83a0d 0%,#e5762a 55%,#f4b04a 120%)';
    return 'linear-gradient(165deg,#0d55b8 0%,#2f86d6 55%,#f0a64a 135%)';
  }
  // temperature gradient: deep blue (cold) through teal, green and amber to red (very hot)
  var TSTOPS = [[0, [24, 52, 120]], [10, [28, 96, 168]], [17, [30, 136, 150]], [22, [58, 150, 80]], [27, [214, 160, 40]], [32, [226, 108, 36]], [38, [190, 40, 34]]];
  function tcol(t, lift) {
    t = Math.max(TSTOPS[0][0], Math.min(TSTOPS[TSTOPS.length - 1][0], t));
    for (var i = 1; i < TSTOPS.length; i++) if (t <= TSTOPS[i][0]) {
      var a = TSTOPS[i - 1], b = TSTOPS[i], f = (t - a[0]) / (b[0] - a[0]);
      return 'rgb(' + [0, 1, 2].map(function (k) { return Math.min(255, Math.round((a[1][k] + (b[1][k] - a[1][k]) * f) * (1 + (lift || 0)))); }).join(',') + ')';
    }
  }
  function tempBg(t, day) {
    if (t == null) return sky(false, day, null);
    var g = 'linear-gradient(165deg,' + tcol(t - 3, -.25) + ' 0%,' + tcol(t, 0) + ' 55%,' + tcol(t + 5, .12) + ' 130%)';
    return day ? g : 'linear-gradient(165deg,rgba(8,20,48,.78),rgba(8,20,48,.5)),' + g;
  }
  var UVC = ['#3ea72d', '#fff300', '#f18b00', '#e53210', '#b567a4'];
  var arc = function (a0, a1, r) { var p = function (a) { return [100 + r * Math.cos(Math.PI * (1 - a)), 100 - r * Math.sin(Math.PI * (1 - a))]; }, s = p(a0), e = p(a1); return 'M' + s[0].toFixed(1) + ' ' + s[1].toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + e[0].toFixed(1) + ' ' + e[1].toFixed(1); };
  function uvGauge(v) {
    var seg = [[0, 3], [3, 6], [6, 8], [8, 11], [11, 14]], a = Math.min(14, Math.max(0, v)) / 14, ang = Math.PI * (1 - a);
    return SVG('0 0 200 112', seg.map(function (s, i) { return '<path d="' + arc(s[0] / 14 + .006, s[1] / 14 - .006, 80) + '" stroke="' + UVC[i] + '" stroke-width="18" fill="none"/>'; }).join('') +
      '<line x1="100" y1="100" x2="' + (100 + 66 * Math.cos(ang)).toFixed(1) + '" y2="' + (100 - 66 * Math.sin(ang)).toFixed(1) + '" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="100" cy="100" r="9" fill="#fff"/>');
  }
  function windDial(deg, gust) {
    var ticks = ''; for (var i = 0; i < 16; i++) ticks += '<line x1="50" y1="6" x2="50" y2="' + (i % 4 ? 10 : 14) + '" stroke="rgba(255,255,255,.55)" stroke-width="' + (i % 4 ? 1.5 : 3) + '" transform="rotate(' + (i * 22.5) + ' 50 50)"/>';
    var arrow = deg == null ? '' : '<g transform="rotate(' + (deg + 180) + ' 50 50)"><path d="M50 18l11 20h-7v26h-8V38h-7z" fill="' + (gust >= 45 ? '#f18b00' : '#fff') + '"/></g>';
    return SVG('0 0 100 100', '<circle cx="50" cy="50" r="44" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.35)" stroke-width="2"/>' + ticks + '<text x="50" y="27" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">N</text>' + arrow);
  }
  function ring(pct) {
    var r = 40, c = 2 * Math.PI * r, f = Math.max(0, Math.min(100, pct || 0)) / 100, col = '#7cc4ff';
    return SVG('0 0 100 100', '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="12"/><circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (c * f).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 50 50)"/><path d="M50 30s11 13 11 21a11 11 0 0 1-22 0c0-8 11-21 11-21z" fill="' + col + '" opacity=".9"/>');
  }
  function rainGauge(mm, raining) {
    var f = Math.min(1, (mm || 0) / 25), h = 62 * f;
    return SVG('0 0 100 100', '<rect x="36" y="14" width="28" height="68" rx="6" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.4)" stroke-width="2.5"/>' +
      '<rect x="38.5" y="' + (80 - h).toFixed(1) + '" width="23" height="' + h.toFixed(1) + '" rx="4" fill="#7cc4ff"/>' +
      [0, 1, 2, 3].map(function (i) { return '<line x1="64" y1="' + (20 + i * 15) + '" x2="72" y2="' + (20 + i * 15) + '" stroke="rgba(255,255,255,.55)" stroke-width="2"/>'; }).join('') +
      (raining ? '<g stroke="#7cc4ff" stroke-width="3" stroke-linecap="round"><path d="M22 20l-3 7M80 30l-3 7M84 52l-3 7"/></g>' : ''));
  }
  var GL = {
    sun: '<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" fill="currentColor"/>',
    wind: '<path d="M3 9h12a3 3 0 1 0-3-3M3 15h16a3 3 0 1 1-3 3" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    gauge: '<path d="M3 17a9 9 0 0 1 18 0" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M12 17l4-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    heat: '<path d="M10 4a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z" fill="currentColor"/>'
  };
  var glyph = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + GL[k] + '</svg>'; };

  function body(w, ctx) {
    var d = pick(w, ctx), e = ctx.esc;
    if (!d) return '<div class="cws-v cws-empty" style="background:' + sky(false, true) + '"><b>Reading the station…</b></div>';
    if (d.error) return '<div class="cws-v cws-empty" style="background:' + sky(false, true) + '"><b>Weather station unavailable</b><span>' + e(d.error) + '</span></div>';
    var f = w.unit === '°F', u = f ? '°' : '°', conv = function (c) { return f ? c * 9 / 5 + 32 : c; };
    var t = has(d.tempC) ? Math.round(conv(d.tempC)) : '–', fl = has(d.feelsC) ? Math.round(conv(d.feelsC)) + '°' : '–';
    var mph = w.speed === 'mph', sp = function (k) { return has(k) ? Math.round(mph ? k / 1.609 : k) : '–'; }, su = mph ? 'mph' : 'km/h';
    var day = isDay(ctx, d), raining = has(d.rainRateMmh) && d.rainRateMmh > 0, cloudy = has(d.solarWm2) && day && d.solarWm2 < 150 && !raining;
    var dir = has(d.windDir) ? DIRS[Math.round(d.windDir / 22.5) % 16] : '';
    var cond = raining ? 'Raining' : !has(d.tempC) ? '' : d.tempC >= 35 ? 'Very hot' : d.tempC >= 28 ? 'Hot' : d.tempC >= 22 ? 'Warm' : d.tempC >= 16 ? 'Mild' : d.tempC >= 10 ? 'Cool' : 'Cold';
    if (!raining && cloudy) cond += ', cloudy';
    var stale = d.observed && Date.now() - new Date(d.observed).getTime() > 15 * 6e4;
    var name = w.title || (d.station || {}).name || (d.station || {}).id || '';
    var cards = [];
    var card = function (title, gfx, big, small) { cards.push('<div class="cws-c"><span class="cws-k">' + title + '</span><div class="cws-gfx">' + gfx + '</div><b>' + big + '</b><span class="cws-s">' + small + '</span></div>'); };
    card('Wind', windDial(has(d.windDir) ? d.windDir : null, d.gustKmh), sp(d.windKmh) + '<small> ' + su + '</small>', (dir ? 'From ' + dir : 'Calm') + (has(d.gustKmh) && d.gustKmh > 0 ? ' · gusts ' + sp(d.gustKmh) : ''));
    card('Humidity', ring(d.humidity), (has(d.humidity) ? Math.round(d.humidity) : '–') + '<small>%</small>', has(d.dewPointC) ? 'Dew point ' + Math.round(conv(d.dewPointC)) + '°' : 'Relative humidity');
    card('Rain today', rainGauge(d.rainTodayMm, raining), (has(d.rainTodayMm) ? e(d.rainTodayMm.toFixed(1)) : '–') + '<small> mm</small>', raining ? e(d.rainRateMmh.toFixed(1)) + ' mm/h right now' : 'Dry right now');
    if (w.uv !== false && has(d.uv)) card('UV index', uvGauge(d.uv), Math.round(d.uv * 10) / 10, d.uv < 3 ? 'Low' : d.uv < 6 ? 'Moderate' : d.uv < 8 ? 'High' : d.uv < 11 ? 'Very high' : 'Extreme');
    else card('Pressure', rainGaugePressure(d.pressureHpa), has(d.pressureHpa) ? Math.round(d.pressureHpa) : '–', 'hPa');
    var today = [];
    if (has(d.pressureHpa) && cards.length && w.uv !== false && has(d.uv)) today.push('<li>' + glyph('gauge') + '<span>Pressure ' + Math.round(d.pressureHpa) + ' hPa</span></li>');
    if (has(d.solarWm2)) today.push('<li>' + glyph('sun') + '<span>Sunlight ' + Math.round(d.solarWm2) + ' W/m²</span></li>');
    if (has(d.gustKmh) && d.gustKmh > 0) today.push('<li>' + glyph('wind') + '<span>Gusts to ' + sp(d.gustKmh) + ' ' + su + '</span></li>');
    var status = w.sample ? 'Sample readings' : stale ? 'Station offline? Last reading ' + ago(d.observed) : 'Live · ' + ago(d.observed);
    return '<div class="cws-v" style="background:' + (w.bgMode === 'None' || (!w.bgMode && w.skyBg === false) ? 'transparent' : w.bgMode === 'Temperature gradient' ? tempBg(d.tempC, day) : sky(raining, day, d.tempC)) + '">' +
      '<div class="cws-hero"><span class="cws-k">' + e(name) + '</span>' +
        '<div class="cws-now"><div class="cws-icon">' + icon(raining, day, cloudy) + '</div><div class="cws-temp">' + e(t) + '<sup>' + u + '</sup></div></div>' +
        '<div class="cws-cond">' + e(cond) + '</div><div class="cws-sub">Feels like ' + e(fl) + '</div>' +
        '<ul class="cws-today">' + today.join('') + '</ul>' +
        '<div class="cws-status' + (stale ? ' cws-stale' : '') + '">' + e(status) + '</div></div>' +
      '<div class="cws-main"><div class="cws-cards n' + cards.length + '">' + cards.join('') + '</div></div>' +
      '<div class="cws-f">Weather Underground personal weather station ' + e((d.station || {}).id || '') + '</div></div>';
  }
  function rainGaugePressure(p) {   // simple barometer dial: 980 to 1040 hPa
    var a = Math.min(1, Math.max(0, ((p || 1013) - 980) / 60)), ang = Math.PI * (1 - a);
    return SVG('0 0 200 112', '<path d="' + arc(0, 1, 80) + '" stroke="rgba(255,255,255,.25)" stroke-width="18" fill="none"/><path d="' + arc(0, Math.max(.001, a), 80) + '" stroke="#fff" stroke-width="18" fill="none" stroke-linecap="round"/>' +
      '<line x1="100" y1="100" x2="' + (100 + 62 * Math.cos(ang)).toFixed(1) + '" y2="' + (100 - 62 * Math.sin(ang)).toFixed(1) + '" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="100" r="8" fill="#fff"/>');
  }
  function refresh(el, w, ctx) {
    var box = el.classList && el.classList.contains('cws') ? el : el.querySelector('.cws');   // the screen passes the widget's own root element
    if (!box) return;
    var paint = function () { var h = body(w, ctx); if (box._html !== h) { box._html = h; box.innerHTML = h; } };
    paint(); load(w, ctx, paint);
  }

  var viaWeather = function () { return !!(window.LiveData && window.LiveData.stationRender); };
  var NEW_FIELDS = [
    ['stationId', 'Weather station ID (blank = the one already set up on another widget or page rule here)', 'text'],
    ['apiKey', 'API key (blank = use the data worker\'s key). Stored in this setup, so anyone who can open the screen maker or a backup can see it', 'password'],
    ['fill', 'Fill in what the station doesn\'t measure (UV, rain chance, highs and lows, air quality, warnings) from the forecast', 'chk'],
    ['title', 'Heading (blank = the station\'s name)', 'text'],
    ['bgMode', 'Background', 'sel', ['Weather sky', 'Temperature gradient', 'None']],
    ['size', 'Text size (px)', 'num'],
    ['tHum', 'Humidity', 'chk'], ['tWind', 'Wind', 'chk'], ['tUV', 'UV', 'chk'], ['tAQ', 'Air quality', 'chk'],
    ['actions', 'Safety actions', 'chk'], ['tips', 'Temperature & sun tips', 'chk'],
    ['sample', 'Use sample readings (for setting up)', 'chk'],
    ['color', 'Colour', 'color']
  ];
  var OLD_FIELDS = [
    ['stationId', 'Weather station ID (blank = the one already set up on another widget or page rule here)', 'text'],
    ['apiKey', 'API key (blank = use the data worker\'s key). Stored in this setup, so anyone who can open the screen maker or a backup can see it', 'password'],
    ['title', 'Heading (blank = the station\'s name)', 'text'],
    ['unit', 'Temperature unit', 'sel', ['°C', '°F']],
    ['speed', 'Wind speed unit', 'sel', ['km/h', 'mph']],
    ['uv', 'Show UV when the station has a sensor', 'chk'],
    ['bgMode', 'Background', 'sel', ['Weather sky', 'Temperature gradient', 'None']],
    ['sample', 'Use sample readings (for setting up)', 'chk'],
    ['size', 'Text size (px)', 'num']
  ];

  VenueScroller.addon({
    id: 'cw-station',
    name: 'CW Weather station',
    version: '3.0.0',
    widgets: {
      cwStation: {
        label: 'CW Weather station',
        defaults: { w: 46, h: 22, size: 34, stationId: '', apiKey: '', fill: true, title: '', bgMode: 'Weather sky', tHum: true, tWind: true, tUV: true, tAQ: true, actions: true, tips: true, unit: '°C', speed: 'km/h', uv: true, sample: false, color: '' },
        // with the Weather & safety add-on loaded (built in) this is the same page fed by the station, warnings and tips included;
        // the older tile layout below is only a fallback
        fields: function () { return window.LiveData && window.LiveData.stationRender ? NEW_FIELDS : OLD_FIELDS; }(),
        mount(el, w, ctx) { if (!viaWeather()) refresh(el, w, ctx); },
        tick(el, w, ctx) { if (viaWeather()) window.LiveData.stationTick(el, w, ctx); else refresh(el, w, ctx); },
        render(w, ctx, page) { if (viaWeather()) return window.LiveData.stationRender(w, ctx, page); return '<div class="cws" style="font-size:calc(var(--k) * ' + (+w.size || 34) + 'px)">' + body(w, ctx) + '</div>'; }
      }
    },
    templates: {
      cwStation: { name: 'CW Weather station', make: function (W) { return [W('cwStation', 1, 1, 46, 22)]; } }
    },
    css: '.cws { height: 100%; container-type: size; border-radius: calc(var(--k) * 24px); overflow: hidden; display: flex; }' +
`.cws-v { flex: 1; display: grid; grid-template-columns: minmax(0, 32%) minmax(0, 1fr); grid-template-rows: minmax(min-content, 1fr) auto; gap: .6em 1.2em; padding: 1em 1.2em .6em; color: #fff; position: relative; font-weight: 600; }
.cws-v::after { content: ''; position: absolute; inset: 0; background: radial-gradient(120% 80% at 0% 0%, rgba(255,255,255,.14), transparent 60%); pointer-events: none; }
.cws-v > * { position: relative; z-index: 1; }
.cws-empty { display: grid; place-content: center; text-align: center; gap: .4em; font-size: 1.3em; }
.cws-k { font-size: .62em; font-weight: 700; letter-spacing: .02em; opacity: .8; }
.cws-hero { display: flex; flex-direction: column; gap: .25em; min-width: 0; }
.cws-now { display: flex; align-items: center; gap: .2em; margin-top: .1em; }
.cws-icon { width: 4.6em; flex: none; filter: drop-shadow(0 .15em .3em rgba(0,0,0,.25)); }
.cws-icon svg, .cws-gfx svg { display: block; }
.cws-icon svg { width: 100%; height: auto; }
.cws-temp { font-size: 5.6em; font-weight: 800; line-height: .9; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.cws-temp sup { font-size: .45em; vertical-align: .9em; margin-left: .02em; }
.cws-cond { font-size: 1.6em; font-weight: 800; line-height: 1.05; }
.cws-sub { font-size: .9em; opacity: .9; }
.cws-today { list-style: none; margin: .5em 0 0; padding: .55em 0 0; border-top: .05em solid rgba(255,255,255,.3); display: grid; gap: .35em; font-size: .82em; }
.cws-today li { display: flex; align-items: center; gap: .5em; }
.cws-today svg { width: 1.1em; height: 1.1em; flex: none; opacity: .9; }
.cws-status { margin-top: auto; align-self: flex-start; background: rgba(0,0,0,.28); font-weight: 800; font-size: .8em; padding: .3em .8em; border-radius: 99em; }
.cws-stale { background: #ffb020; color: #111; }
.cws-main { display: flex; flex-direction: column; justify-content: center; min-width: 0; }
.cws-cards { display: grid; gap: .5em; grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr)); }
.cws-cards.n3 { --n: 3; } .cws-cards.n2 { --n: 2; }
.cws-c { display: flex; flex-direction: column; align-items: center; text-align: center; gap: .1em; padding: .5em .5em .55em; border-radius: .55em; background: rgba(255,255,255,.12); border: .06em solid rgba(255,255,255,.18); }
.cws-c .cws-k { align-self: flex-start; }
.cws-gfx { height: 3.3em; width: 100%; display: grid; place-items: center; margin: .15em 0 .2em; }
.cws-gfx svg { height: 100%; width: auto; max-width: 100%; }
.cws-c b { font-size: 1.7em; line-height: 1; font-variant-numeric: tabular-nums; display: inline-flex; align-items: baseline; gap: .12em; margin-top: auto; }
.cws-c b small { font-size: .45em; font-weight: 700; }
.cws-s { font-size: .62em; opacity: .88; }
.cws-f { grid-column: 1 / -1; font-size: .48em; opacity: .72; }
@container (max-aspect-ratio: 1/1) {
  .cws-v { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto; align-content: start; gap: .8em; }
  .cws-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}`
  });
})();
