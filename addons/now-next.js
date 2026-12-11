/* Carriageworks "Now and next" add-on: a hand-edited programme that shows what's on now and what's next.
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/now-next.js
   It also pulls the Carriageworks What's On programme through the shared data worker (/cw/events).
   Extra events can be typed in the widget settings, one per line:   YYYY-MM-DD HH:MM-HH:MM | Title | Place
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
  function when(ev, ctx) {
    var tz = ctx.venue && ctx.venue.tz, day = ymd(ev.start, tz) === ymd(Date.now(), tz) ? '' : ctx.fmtDate(new Date(ev.start), 'weekday') + ' ';
    return day + ctx.fmtTime(new Date(ev.start)) + ' – ' + ctx.fmtTime(new Date(ev.end)) + (ev.approx ? ' (approx.)' : ''); }
  function card(label, ev, ctx) {
    var tag = label ? '<div class="cwn-l">' + label + '</div>' : '';
    if (!ev) return '<div class="cwn-card"><div class="cwn-t cwn-none">Nothing scheduled</div></div>';
    return '<div class="cwn-card">' + tag + '<div class="cwn-t">' + ctx.esc(ev.title) + '</div><div class="cwn-s">' +
      ctx.esc(when(ev, ctx)) + (ev.place ? ' · ' + ctx.esc(ev.place) : '') + (ev.note ? ' · ' + ctx.esc(ev.note) : '') + '</div></div>';
  }


  var DAY = 864e5;
  function ymd(ms, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Australia/Sydney' }).format(new Date(ms)); }
  function hm(t) { var p = String(t).split(':'); return [+p[0], +p[1] || 0]; }
  function dparts(s) { var p = s.split('-'); return [+p[0], +p[1], +p[2]]; }
  // Carriageworks website events (from the data worker's /cw/events) -> {start,end,title,place} + ongoing items
  function fromSite(data, tz, showOngoing) {
    var out = [], ongoing = [], today = ymd(Date.now(), tz);
    ((data && data.events) || []).forEach(function (e) {
      var days = [];
      for (var i = 0; i < 14; i++) days.push(ymd(Date.now() + i * DAY, tz));
      function add(date, times, note) {
        times.forEach(function (t) {
          var a = hm(t.start), rt = +e.runtime || 120, b = t.end ? hm(t.end) : [a[0], a[1] + rt], d = dparts(date);
          out.push({ start: wall(d, a[0], a[1], tz), end: wall(d, b[0], b[1], tz), title: e.title, place: e.room || '', note: note || '', approx: !t.end, fromSite: true });
        });
      }
      if (e.hours && e.hours.length) e.hours.forEach(function (h) {
        if (h.closed || h.date < today || !h.start) return;
        add(h.date, [{ start: h.start, end: h.end }], h.lastEntry ? 'last entry ' + clockText(h.lastEntry) : '');
      });
      else if (e.sessions && e.sessions.length) e.sessions.forEach(function (s) { if (s.date >= today && s.times.length) add(s.date, s.times.map(function (t) { return t; })); });
      else if (e.weekly !== undefined && e.times && e.times.length) days.forEach(function (day) { if (new Date(day + 'T00:00:00Z').getUTCDay() === e.weekly) add(day, e.times); });
      else if (showOngoing && !(e.hours && e.hours.length) && e.start && e.start <= today && e.end >= today) ongoing.push({ title: e.title, until: e.end });
    });
    return { timed: out, ongoing: ongoing };
  }
  function clockText(t) { var p = t.split(':'), h = +p[0], ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (p[1] === '00' ? '' : ':' + p[1]) + ap; }
  function untilText(d) { var p = d.split('-'); return +p[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1]; }
  // share with other CW add-ons
  window.CWEvents = { fromSite: fromSite, ymd: ymd, wall: wall };

  VenueScroller.addon({
    id: 'cw-now-next',
    name: 'CW now and next',
    version: '1.0.0',
    // Carriageworks website events, read through the shared data worker (needs a worker address in the venue settings)
    data: {
      id: 'cwEvents', every: 1800,
      async fetch(ctx) {
        var base = (ctx.proxy || '').replace(/\/+$/, '');
        if (!base) return { error: 'No data worker set' };
        var r = await fetch(base + '/cw/events');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }
    },
    widgets: {
      cwNowNext: {
        label: 'CW now and next',
        uses: ['cwEvents'],
        defaults: { w: 44, h: 16, size: 40, count: 5, site: true, today: true, ongoing: true, events: '2026-12-12 08:00-13:00 | Farmers Market | Public Space', color: '' },
        fields: [
          ['events', 'Events (date time-time | title | place)', 'area'],
          ['site', 'Include events from the Carriageworks website', 'chk'],
          ['today', 'Show today\'s events (turn off for an upcoming-events page)', 'chk'],
          ['ongoing', 'Show ongoing exhibitions after the timed events', 'chk'],
          ['count', 'How many to show', 'num'],
          ['size', 'Size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        render(w, ctx, page) {
          var tz = ctx.venue && ctx.venue.tz, t = Date.now(), evs = parse(w.events, tz), ong = [];
          if (w.site !== false) { var site = fromSite(ctx.data('cwEvents'), tz, w.ongoing !== false); evs = evs.concat(site.timed).sort(function (a, b) { return a.start - b.start; }); ong = site.ongoing; }
          var showToday = w.today !== false, todayKey0 = ymd(t, tz);
          if (!showToday) evs = evs.filter(function (e) { return ymd(e.start, tz) !== todayKey0 && e.start > t; });
          var cur = evs.filter(function (e) { return t >= e.start && t < e.end; });
          var next = evs.filter(function (e) { return e.start > t; });
          var n = Math.max(1, Math.min(12, +w.count || 5));
          var list = cur.concat(next).slice(0, n);
          var todayKey = ymd(t, tz);
          var isToday = function (e) { return e.start <= t || ymd(e.start, tz) === todayKey; };
          var today = list.filter(isToday), soon = list.filter(function (e) { return !isToday(e); });
          var ongList = list.length < n ? ong.slice(0, n - list.length) : [];
          var html = '';
          if (showToday) {
            if (today.length) html += '<div class="cwn-h">Today</div>' + today.map(function (e) { return card(e.start <= t ? 'On now' : '', e, ctx); }).join('');
            if (soon.length) html += '<div class="cwn-h">Soon</div>' + soon.map(function (e) { return card('', e, ctx); }).join('');
          } else {
            // upcoming page: one heading per day
            var last = '';
            list.forEach(function (e) {
              var k = ymd(e.start, tz);
              if (k !== last) { last = k; html += '<div class="cwn-h">' + ctx.esc(ctx.fmtDate(new Date(e.start), 'weekday') + ' ' + untilText(k)) + '</div>'; }
              html += card('', e, ctx);
            });
          }
          if (ongList.length) html += '<div class="cwn-h">Ongoing</div>' + ongList.map(function (o) { return '<div class="cwn-card"><div class="cwn-t">' + ctx.esc(o.title) + '</div><div class="cwn-s">until ' + ctx.esc(untilText(o.until)) + '</div></div>'; }).join('');
          if (!html) html = '<div class="cwn-h">' + (showToday ? 'Today' : 'Coming up') + '</div>' + card('', null, ctx);
          var d = ctx.data('cwEvents');
          if (w.site !== false && d && d.error) html += '<div class="cwn-s cwn-none">Website events unavailable: ' + ctx.esc(d.error) + '</div>';
          return '<div class="cwn" data-fs="' + (+w.size || 48) + '" style="font-size:calc(var(--k) * ' + (+w.size || 48) + 'px);color:' + ctx.esc(w.color || page.ink) + '">' + html + '</div>';
        }
      }
    },
    templates: {
      cwNowNext: { name: 'CW now and next', make: function (W) { return [W('cwNowNext', 2, 4, 44, 19)]; } }
    },
    css: '.cwn{display:flex;flex-direction:column;justify-content:center;gap:.4em;height:100%;overflow:hidden}.cwn-card{background:rgba(255,255,255,.08);border-radius:.4em;padding:.5em .8em}.cwn-h{font-size:.55em;letter-spacing:.2em;text-transform:uppercase;font-weight:800;opacity:.9;margin-top:.3em}.cwn-l{font-size:.5em;letter-spacing:.15em;text-transform:uppercase;opacity:.7;font-weight:700}.cwn-t{font-weight:800;line-height:1.1}.cwn-s{font-size:.6em;opacity:.85}.cwn-none{opacity:.5}'
  });
})();
