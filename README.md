# Venue Scroller: CW add-ons

Add-ons for [Venue Scroller](https://github.com/TymonDomanko/venue-scroller) that are specific to Carriageworks. Each add-on is one plain JavaScript file in `addons/` that calls `VenueScroller.addon({...})`. There is no build step.

## Load an add-on

1. Open the screen maker (`editor.html`) and go to **Add-ons**.
2. Paste the add-on's URL and press **Add**, then **Save**.

URLs look like `https://tymondomanko.github.io/venue-scroller-cw/addons/<file>.js`. The setup stores the URL, not the code, so backups reload add-ons from these URLs. Keep the files in place once a screen uses them.

| Add-on | URL |
|---|---|
| **All Carriageworks add-ons in one** (recommended) | `https://tymondomanko.github.io/venue-scroller-cw/addons/all.js` |
| Template ("CW notice" widget) | `https://tymondomanko.github.io/venue-scroller-cw/addons/template.js` |
| Opening hours (open/closed now: venue, cafe, box office, Saturday market) | `https://tymondomanko.github.io/venue-scroller-cw/addons/hours.js` |
| Now and next (Carriageworks What's On via the shared data worker, plus typed events) | `https://tymondomanko.github.io/venue-scroller-cw/addons/now-next.js` |
| Crew on shows (backstage only: BOH staff rostered per show, from Deputy via the data worker) | `https://tymondomanko.github.io/venue-scroller-cw/addons/crew.js` |

## Write a new add-on

1. Copy `addons/template.js` to `addons/<name>.js`.
2. Change `id` (unique, never change it later), `name`, and the widget.
3. Commit and push to `main`. GitHub Pages republishes in about a minute.
4. Load the new URL in the screen maker.

The full add-on API (widgets, templates, data, placeholders, scaling) is in [ADDONS.md](https://github.com/TymonDomanko/venue-scroller/blob/main/ADDONS.md). Add-on code has full access to the app, so only load add-ons from repos you trust. Don't put secret keys in these files: the repo is public.

## Live What's On data

`now-next.js` reads `<data worker>/cw/events`, a route on the shared Venue Scroller data worker (venue-scroller PR 6). Until that route is deployed, the widget shows a "Website events unavailable" note and still shows any typed events. The opening hours add-on lists tonight's events when `now-next.js` is also loaded.

## One link for everything

`addons/all.js` bundles every add-on in `addons/` (except `template.js`) into one file, so a screen needs only that URL. Don't also add the individual files, or the widgets register twice. It's rebuilt automatically by the *Build all.js* GitHub Action whenever an add-on changes on `main`. To rebuild by hand: `node scripts/build-all.js`.

## Crew on shows (backstage only)

`crew.js` reads `<data worker>/cw/crew` (venue-scroller PR 11), which asks Deputy for today's published shifts. The Deputy token never leaves the worker. Names arrive as a first name plus just enough last-name letters to be unique that day. **It shows staff names, so use it only on backstage screens.** Shifts are grouped by the first part of the Deputy area name (`Customer - task - Location`), then by task. If the worker has a `CREW_KEY`, enter it in the widget settings.
