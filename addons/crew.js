/* Carriageworks "Crew on shows" add-on: who from back of house is rostered together on each show today.
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/crew.js  (or the all.js bundle)
   Reads today's published Deputy shifts through the shared data worker (/cw/crew). The Deputy token stays in the
   worker; names arrive as a first name plus just enough last-name letters to be unique that day.
   Deputy shifts are expected to follow "Customer - task - Location" (the area name). Shifts are grouped by customer
   ("the show"), then by task. BACKSTAGE SCREENS ONLY: this page shows staff names.
   Enter the worker's CREW_KEY in the widget settings if the worker has one. */
(function () {
  var cache = {};   // worker key -> { at, data }
  function base(ctx) { return (ctx.proxy || '').replace(/\/+$/, ''); }
  async function load(w, ctx, force) {
    var b = base(ctx);
    if (!b) throw new Error('No data worker set');
    var k = b + '|' + (w.key || ''), c = cache[k];
    if (!force && c && Date.now() - c.at < 120000) return c.data;
    var r = await fetch(b + '/cw/crew' + (w.key ? '?k=' + encodeURIComponent(w.key) : ''));
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    cache[k] = { at: Date.now(), data: j };
    return j;
  }
  function clock(t) { var p = t.split(':'), h = +p[0], s = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (p[1] === '00' ? '' : ':' + p[1]) + s; }
  function span(list) {
    var s = list.map(function (x) { return x.start; }).sort()[0], e = list.map(function (x) { return x.end; }).sort().slice(-1)[0];
    return clock(s) + ' – ' + clock(e);
  }
  // shifts -> [{ show, place, rows: [{ task, people: [{name, start, end}] }] }] in order of first start
  function group(shifts, w) {
    var shows = {}, order = [];
    shifts.forEach(function (s) {
      var show = s.customer || s.area || 'Other', g = shows[show];
      if (!g) { g = shows[show] = { show: show, shifts: [], places: [], tasks: {}, taskOrder: [] }; order.push(g); }
      g.shifts.push(s);
      if (s.location && g.places.indexOf(s.location) < 0) g.places.push(s.location);
      var t = s.task || s.comment || 'Crew';
      if (!g.tasks[t]) { g.tasks[t] = []; g.taskOrder.push(t); }
      g.tasks[t].push(s);
    });
    return order;
  }
  function paint(el, w, ctx, data) {
    var shifts = (data.shifts || []).filter(function (s) { return !w.only || (s.customer + ' ' + s.area).toLowerCase().indexOf(String(w.only).toLowerCase()) >= 0; });
    var head = '<div class="cwc-head"><b>' + ctx.esc(w.title || 'Crew today') + '</b><span>' + ctx.esc(ctx.fmtDate(new Date(), 'weekday')) + '</span></div>';
    if (!shifts.length) { el.innerHTML = '<div class="cwc">' + head + '<div class="cwc-none">No one rostered yet today.</div></div>'; return; }
    var html = group(shifts, w).map(function (g) {
      var tasks = g.taskOrder.map(function (t) {
        return '<div class="cwc-task"><span class="cwc-tn">' + ctx.esc(t) + '</span><span class="cwc-p">' + g.tasks[t].map(function (s) {
          return '<span class="cwc-who">' + ctx.esc(s.name) + (w.times ? ' <small>' + ctx.esc(clock(s.start)) + '</small>' : '') + '</span>';
        }).join('') + '</span></div>';
      }).join('');
      return '<div class="cwc-card"><div class="cwc-t">' + ctx.esc(g.show) + '</div><div class="cwc-s">' + ctx.esc(span(g.shifts)) + (g.places.length ? ' · ' + ctx.esc(g.places.join(', ')) : '') + '</div>' + tasks + '</div>';
    }).join('');
    el.innerHTML = '<div class="cwc">' + head + '<div class="cwc-grid">' + html + '</div></div>';
  }
  VenueScroller.addon({
    id: 'cw-crew',
    name: 'CW crew on shows',
    version: '1.0.0',
    widgets: {
      cwCrew: {
        label: 'CW crew on shows (backstage)',
        defaults: { w: 46, h: 24, size: 30, title: 'Crew today', key: '', only: '', times: true, color: '' },
        fields: [
          ['title', 'Heading', 'text'],
          ['key', 'Worker crew key (the worker’s CREW_KEY, if it has one)', 'text'],
          ['only', 'Only shows containing (empty = all)', 'text'],
          ['times', 'Show each person’s start time', 'chk'],
          ['size', 'Text size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        render: function (w, ctx, page) {
          return '<div class="cwc-wrap" style="font-size:calc(var(--k) * ' + (+w.size || 30) + 'px);color:' + ctx.esc(w.color || page.ink) + '"><div class="cwc"><div class="cwc-none">Loading crew…</div></div></div>';
        },
        mount: function (el, w, ctx) {
          var box = el.querySelector('.cwc-wrap') || el;
          var go = function (force) {
            load(w, ctx, force).then(function (d) { box.innerHTML = ''; var inner = document.createElement('div'); box.appendChild(inner); paint(inner, w, ctx, d); })
              .catch(function (e) { box.innerHTML = '<div class="cwc"><div class="cwc-none">Crew unavailable: ' + ctx.esc(e.message || String(e)) + '</div></div>'; });
          };
          go(false);
          var t = setInterval(function () { if (!el.isConnected) { clearInterval(t); return; } go(true); }, 300000);
        }
      }
    },
    templates: { cwCrew: { name: 'CW crew on shows (backstage)', make: function (W) { return [W('cwCrew', 1, 2, 46, 24)]; } } },
    css: '.cwc-wrap{height:100%;overflow:hidden}.cwc{height:100%;display:flex;flex-direction:column;gap:.4em}.cwc-head{display:flex;justify-content:space-between;align-items:baseline;font-size:1.3em}.cwc-head span{font-size:.5em;opacity:.7}' +
      '.cwc-grid{columns:18em;column-gap:.6em;flex:1;min-height:0}.cwc-card{break-inside:avoid;background:rgba(255,255,255,.08);border-radius:.4em;padding:.4em .7em;margin-bottom:.5em}' +
      '.cwc-t{font-weight:800;line-height:1.1}.cwc-s{font-size:.55em;opacity:.8;margin-bottom:.2em}.cwc-task{display:flex;gap:.6em;font-size:.65em;line-height:1.5;border-top:1px solid rgba(255,255,255,.12);padding-top:.15em}' +
      '.cwc-tn{flex:none;width:34%;opacity:.7}.cwc-p{display:flex;flex-wrap:wrap;gap:0 .7em;font-weight:700}.cwc-who small{opacity:.65;font-weight:400}.cwc-none{opacity:.6;font-size:.7em}'
  });
})();
