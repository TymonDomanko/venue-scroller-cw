/* Carriageworks "Now and next" add-on: a hand-edited programme that shows what's on now and what's next.
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/now-next.js
   Enter events in the widget settings, one per line:   YYYY-MM-DD HH:MM-HH:MM | Title | Place
   e.g.   2026-12-12 08:00-13:00 | Farmers Market | Public Space
   Times are in the venue's time zone. Events with no end time are treated as 2 hours long. */
(function () {
  function parse(text, tz) {
    return String(text || '').split('\n').map(function (l) {
      var p = l.split('|').map(function (s) { return s.trim(); });
      var m = /^(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)(?:\s*-\s*(\d\d):(\d\d))?$/.exec(p[0] || '');
      if (!m || !p[1]) return null;
      var d = [+m[1], +m[2], +m[3]];
      var s = wall(d, +m[4], +m[5], tz), e = wall(d, m[6] ? +m[6] : +m[4] + 2, m[6] ? +m[7] : +m[5], tz);
      if (e <= s) e += 864e5;
      return { start: s, end: e, title: p[1], place: p[2] || '' };
    }).filter(Boolean).sort(function (a, b) { return a.start - b.start; });
  }
  // epoch ms for a wall-clock time in a time zone
  function wall(d, h, mi, tz) {
    var guess = Date.UTC(d[0], d[1] - 1, d[2], h, mi);
    var f = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)), o = {};
    f.forEach(function (x) { o[x.type] = x.value; });
    var seen = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute);
    return guess - (seen - guess);
  }
  function when(ev, ctx) { return ctx.fmtTime(new Date(ev.start)) + ' – ' + ctx.fmtTime(new Date(ev.end)); }
  function card(label, ev, ctx) {
    if (!ev) return '<div class="cwn-card"><div class="cwn-l">' + label + '</div><div class="cwn-t cwn-none">Nothing scheduled</div></div>';
    return '<div class="cwn-card"><div class="cwn-l">' + label + '</div><div class="cwn-t">' + ctx.esc(ev.title) + '</div><div class="cwn-s">' +
      ctx.esc(when(ev, ctx)) + (ev.place ? ' · ' + ctx.esc(ev.place) : '') + '</div></div>';
  }

  VenueScroller.addon({
    id: 'cw-now-next',
    name: 'CW now and next',
    version: '1.0.0',
    widgets: {
      cwNowNext: {
        label: 'CW now and next',
        defaults: { w: 44, h: 16, size: 40, count: 5, events: '2026-12-12 08:00-13:00 | Farmers Market | Public Space', color: '' },
        fields: [
          ['events', 'Events (date time-time | title | place)', 'area'],
          ['count', 'How many to show (on now + coming up)', 'num'],
          ['size', 'Size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        render(w, ctx, page) {
          var tz = ctx.venue && ctx.venue.tz, t = Date.now(), evs = parse(w.events, tz);
          var cur = evs.filter(function (e) { return t >= e.start && t < e.end; });
          var next = evs.filter(function (e) { return e.start > t; });
          var n = Math.max(1, Math.min(12, +w.count || 5));
          var list = cur.map(function (e) { return ['On now', e]; }).concat(next.map(function (e, i) { return [i ? 'Then' : 'Next', e]; })).slice(0, n);
          var html = list.length ? list.map(function (x) { return card(x[0], x[1], ctx); }).join('') : card('Next', null, ctx);
          return '<div class="cwn" data-fs="' + (+w.size || 48) + '" style="font-size:calc(var(--k) * ' + (+w.size || 48) + 'px);color:' + ctx.esc(w.color || page.ink) + '">' + html + '</div>';
        }
      }
    },
    templates: {
      cwNowNext: { name: 'CW now and next', make: function (W) { return [W('cwNowNext', 2, 4, 44, 19)]; } }
    },
    css: '.cwn{display:flex;flex-direction:column;justify-content:center;gap:.4em;height:100%;overflow:hidden}.cwn-card{background:rgba(255,255,255,.08);border-radius:.4em;padding:.5em .8em}.cwn-l{font-size:.5em;letter-spacing:.15em;text-transform:uppercase;opacity:.7;font-weight:700}.cwn-t{font-weight:800;line-height:1.1}.cwn-s{font-size:.6em;opacity:.85}.cwn-none{opacity:.5}'
  });
})();
