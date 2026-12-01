# LATCHA: Next.js + TypeScript plan, speed first

**Goal:** the site loads faster, with the same look, feel and motion. Improvements are welcome; nothing gets worse.
**Kept as they are:** FastAPI, PostgreSQL (Neon), Vercel, all `/api` routes.

---

## 1. Where we start (measured 2026-11-30 on the live site)

The live site was opened in a real Chromium browser, set up as a phone (390 × 844).
The "mid-range phone" column also slows the network to Lighthouse's "slow 4G" and the CPU to a quarter of its speed, to stand in for a cheap Android phone.

| | Fast connection | Mid-range phone, slow 4G |
|---|---|---|
| First thing on screen (FCP) | 0.49 s | 1.27 s |
| Hero drink on screen (LCP) | 0.49 s | **2.8 – 3.4 s** (Google's "good" is under 2.5 s) |
| Layout jumps (CLS) | 0 | 0.008 (good) |
| Downloaded for the first screen | 2.1 MB (49 requests) | 1.05 MB (34 requests) |

What is in that 1.05 MB:
- **Images: 669 KB.** The hero cup is only 60 KB, but 5 other images are preloaded alongside it and compete with it.
- **Fonts: 180 KB.** Four Google font families, loaded from Google's servers.
- **The page itself: 67 KB compressed** (228 KB raw). All the CSS and JavaScript sit inside one HTML file.
- **The pour video: 114 KB.**
- **On a fast connection there is another ~780 KB**, loaded after the page is ready. That is the 3D models: cherries and leaves.

**Already good:** WebP images, lazy-loaded 3D, almost no layout jumps. Someone has already done careful speed work.

**What this means:** Next.js by itself won't make the hero appear sooner. The hero `<img>` is already in the HTML. The speed gains come from:
- getting the hero image first in line;
- lighter fonts;
- smaller images sized for phones;
- sending only the JavaScript the first screen needs.

Next.js makes the last three automatic and keeps them that way, which is why it's worth it. But the first wins can land **before** the migration, on the current site.

**Speed targets** (mid-range phone, slow 4G, same test as above):
- Hero drink on screen: **under 2.5 s**
- First screen download: **under 700 KB**
- Layout jumps: **stay under 0.05**
- Visual parity: **every baseline screenshot matches**, or the difference is one you approved

## 2. The safety net (step 0, done 2026-11-30)

- **Screenshot baseline** of the live site, one shot per screen-height of scroll:
  - phone 375 px: 25 shots;
  - tablet 768 px: 19 shots;
  - desktop 1440 px: 16 shots.
  - They are in `docs/baseline-2026-11-30/`. They are kept out of git because they total 23 MB.
- **Speed baseline:** the table above, measured with a repeatable script.

**Still to add before any visual change:**
- **A screenshot-compare test.** It retakes the same shots and fails if any differs by more than a small threshold, to allow for animation timing.
- **Short screen recordings of the motion:** the scroll story, the pour, the floating fruit, the 3D drink and the card tilt, at phone and desktop sizes. Pixels can't judge motion; recordings plus your eye can.

**The gate for every step below:**
1. The screenshot-compare test passes.
2. All 118 API and 31 browser tests pass.
3. The speed numbers are the same or better.
4. Motion recordings look the same to you.

Only then does a step merge.

## 3. Steps

### Step 1: speed quick wins on the current site (no migration, nothing visible)
1. Give the hero cup `fetchpriority="high"`. Load the 5 ingredient images just after it, not alongside it.
2. Serve the 4 fonts from our own domain, cut down to the letters we use. Expected: 180 KB down to about 60–80 KB, and no wait on Google's servers.
3. Convert `logo-word.png` (79 KB) and `logo.png` (52 KB) to WebP or AVIF at the same look.
4. Size the first-screen images for phone screens (`srcset`), so phones don't download desktop-sized images.

Measure again and compare screenshots. This alone may meet the 2.5 s target.

**Result, 2026-11-30.** Measured locally with compression on, as Vercel does it: mid-range phone, slow 4G, median of 5 runs.

| | Before | After |
|---|---|---|
| First thing on screen | 1.22 s | **1.01 s** |
| Hero drink on screen | 2.56 s | **1.99 s** |
| First screen download | 1052 KB | **971 KB** |
| Layout jumps | 0.008 | 0.008 |

- **Screenshots:** before vs after differs no more than two "before" runs differ from each other. The only changes are the floating cherries and drinks, which move between any two captures. Fonts and logos are pixel-identical.
- **Tests:** all 45 browser tests pass.
- **Still to do:** confirm the numbers on the live site after the merge.
- **On live, Step 1 alone did not move the hero time** (median 3.50 s). Vercel uses HTTP/2, which downloads every file at once and ignores the priority hints, so about 15 files still shared the phone's bandwidth with the hero. My local test server queued files differently, which hid this.
- **Step 1b (fix):** the story pictures, ingredient bubbles, logo letters and pour video now start only once the hero has finished downloading, with a 2.5 s safety limit.
  - Measured on a local HTTP/2 + compression server, which reproduces the live numbers: original 3.36 s, Step 1 3.58 s, **Step 1b 2.07 s** (median of 5).
  - The screenshot comparison shows only animation noise, and all 45 browser tests pass.
- **Not done:** `srcset` for the first-screen images. The hero cup is already sized for phones (607 px wide, 60 KB).

### Step 2: set up Next.js beside the current site
- Next.js (App Router) + TypeScript in a `web/` folder in **this same repository**. It's the new front end, not a copy of the app. FastAPI stays where it is.
- One Vercel project: `/api/*` keeps going to FastAPI; pages come from Next.js. Until a page has been moved, Next.js keeps serving the current HTML, so nothing changes for visitors.
- A typed API client generated from FastAPI's own API description, so TypeScript catches a wrong field name before it reaches customers.
- The CI tests run against the Next.js build as well.

**Status, 2026-11-30: done locally, not deployed.**
- `web/` holds Next.js 16.4.6 + TypeScript. Every path without a page there falls back to today's site.
- Checked through Next.js: the page, pictures, fonts and API answers are byte-identical, and the 60 screenshots differ only by animation noise.
- The typed client lives in `web/lib/api`; a compile check proves that a wrong API path doesn't build.
- CI job `web` checks that the types match the API, then lints, type-checks and builds.
- `.vercelignore` keeps `web/` out of today's Vercel deploy, so the live site is untouched.

**Must solve before Next.js serves live traffic (Step 6):** the rate limits identify a visitor's network by `x-real-ip`. If Next.js on Vercel proxied `/api` to another deployment, every customer could arrive with the same proxy address and share one limit. `/api` must reach FastAPI directly: one Vercel project, with `/api` routed straight to the Python function (Vercel Services or `vercel.json` routes). Verify this on a preview before switching.

### Step 3: move the owner desk (`admin.html`) first
- It has no scroll story or 3D, so it's the safe page to prove the method on.
- It stays `noindex` and keeps the same login, the same limits and the same look.

**Status, 2026-11-30: done, not live yet.**
- `web/app/admin.html/page.tsx` serves the owner desk at the same address, `/admin.html`. It keeps the same `noindex`, manifest and theme colour.
- Its styles, markup and script are copied from `site/admin.html` by `web/scripts/import-legacy.mjs` on every dev, build and type-check. Until the switch-over that file stays the single source, and today's site keeps serving it.
- **Tests:** all 45 browser tests pass through the Next.js build (CI job `e2e-next`).
- **Screenshots:** the 12 signed-in owner screens (6 tabs, phone and desktop) are pixel-identical to the old page. The sign-in screen differs only by its random tip line.
- **Next for this page:** turn its sections into typed React components one at a time (sign-in first, using the typed API client). Every change must keep these screenshots and tests passing.

**Owner sign-in → React + TypeScript (2026-11-30).**
- `web/app/admin.html/OwnerSignIn.tsx` keeps the same markup, texts, greeting by India time, random tip, caps-lock hint, password eye, shake and "We are open!" moment. It signs in through the typed API client.
- The rest of the desk is still the old script. They talk through two small hand-offs:
  - `window.LATCHA_SIGNIN.reset()`: the old script calls it when the gate shows again;
  - `window.T` + `window.show()`: the component sets these to open the desk.
- In `site/admin.html`, the old sign-in code steps aside only when that hand-off exists, so the live page behaves exactly as before.
- `import-legacy.mjs` fingerprints the old sign-in form and stops the build if it changes without the component being updated.
- **New browser test**, run on both the old page and Next.js: `test_owner_sign_in_eye_retry_log_out_and_back_in`.

**Owner Reviews tab → React + TypeScript (2026-11-30).**
- `web/app/admin.html/Reviews.tsx` draws the same review cards: initial, name, Waiting/Approved badge, stars, text, and the Approve and Delete buttons (with the same "Delete this review?" question). It loads and acts through the typed API client.
- The old script still owns the tabs. When Reviews opens, it calls `window.LATCHA_REVIEWS.show(list, { skeleton, load, fail, out })`; after Approve or Delete the component calls the old `load()`, so the tab redraws as before. A 401 logs out, as before.
- In `site/admin.html`, the old Reviews code steps aside only when that hand-off exists, so the live page behaves exactly as before.
- `import-legacy.mjs` now fingerprints both copied parts (the sign-in form and the old `reviewCard`).
- **New browser test**, run on both: `test_owner_deletes_a_review`. Approve was already covered by `test_customer_order_and_review_then_owner_approves`.

**Owner Outlets tab → React + TypeScript (2026-11-30).**
- `web/app/admin.html/Outlets.tsx` draws the same outlet cards: status badge, "Taking orders" and "Opening soon" switches (saved at once, switched back if the save fails), hours and phone with "Save hours and phone", and the "Sold out at this outlet (n)" list.
- `web/app/admin.html/desk.tsx` now holds what the React tabs share: the hand-off (`handOff`), the sign-in header, the old error line and 401 log-out (`act`), and the loading skeleton. Reviews uses it too.
- In `site/admin.html`, `load()` hands a tab over when its `window.LATCHA_<TAB>` exists (Reviews, Outlets); the live page has neither, so it behaves exactly as before.
- `import-legacy.mjs` fingerprints the old `outletCard` too.
- **New browser test**, run on both: `test_owner_edits_an_outlet` (switch, bad phone, hours and phone, sold out, reload). It puts the outlet back afterwards, because other tests order from it.

**Owner Dashboard tab → React + TypeScript (2026-11-30).**
- `web/app/admin.html/Dashboard.tsx` draws the same dashboard: period chips (7/30/90 days, kept when you visit another tab and come back), CSV export, the six tiles with ▲/▼ changes, the by-day chart with its Sales/Orders switch, top dishes, busy hours, best weekday, outlets, how people pay, customers and Fam, and the notes line.
- The old script's icon set now comes across too: `import-legacy.mjs` writes `legacy-icons.ts`, and `<Icon name="…">` in `desk.tsx` draws them exactly as the old `ic()` did.
- A late error from a tab the owner has already left stays quiet, as the old code's tab checks did.
- In `site/admin.html`, `load()` now looks for `window.LATCHA_DASH` too. The live page has none of these, so it behaves exactly as before.
- `import-legacy.mjs` fingerprints the old `renderDash` and CSV export too.
- **New browser test**, run on both: `test_dashboard_keeps_the_chosen_period_between_tabs`. The tiles, charts, period and chart switches and CSV download were already covered.

**Owner Menu tab → React + TypeScript (2026-11-30).**
- `web/app/admin.html/Menu.tsx` draws the same dish cards: group label and kcal, "On the menu" and "Best seller" switches (saved at once, switched back if the save fails), the price box (saved when you leave it, as before, not on every key), and "Edit details" with "Saved ✓".
- The search box and the group chips' row are still the old page's markup above the list: the component listens to the search box and draws the chips into that row. The old search code finds nothing of its own to hide, so it stays out of the way.
- In `site/admin.html`, `load()` now looks for `window.LATCHA_MENU` too. The live page has none of these, so it behaves exactly as before.
- `import-legacy.mjs` fingerprints the old `menuCard`, `priceBox`, `menuCats` and `mfilter`.
- **New browser test**, run on both: `test_owner_menu_groups_switches_and_price`. It puts the dish back afterwards. Search and "Save details" were already covered by `test_owner_edits_a_dish_and_customers_see_the_change`.

**Owner desk fully React + TypeScript (2026-11-30). Step 3 is done.**
- **Loyalty tab** (`Loyalty.tsx`): points rules (switch, seven boxes, live preview, Save rules), customers with search and add/remove points, Latcha Fam rows.
- **Orders tab** (`Orders.tsx`): the live order screen: tiles, filters, outlet, board/list view, sound and phone alerts, order cards (status, steps, contact buttons, payment, actions), 12-second refresh, beep and banner for new orders, the new-orders count in the page title.
- **The frame** (`OwnerDesk.tsx`): soft background, top bar (Live badge, log out), welcome line, sign-in gate, tab bar with the new-orders badge, the bar above the list, menu search, error line and banner. It opens the chosen tab; the tabs and the sign-in take plain props, with no `window` hand-offs.
- **No old script** on the Next.js page any more. From `site/admin.html` it still takes only the styles, the shop drawing on the sign-in and the icon set; one fingerprint each guards the old markup and script, so a change there stops the build until React has it too.
- **`site/admin.html` is back to its pre-migration version**: the hand-off lines are no longer needed anywhere. The live page behaves exactly as before.
- **Fonts from our own domain**: the shop's own Gloock and Nunito Sans files (`/assets/fonts`), no Google Fonts call.
- **Tests:** new `test_owner_loyalty_switch_preview_search_and_points`; `test_wait_time_turns_amber_then_red` now moves the browser clock instead of calling the old script's functions. 51 browser tests on the old page and through Next.js.
- **Fixed (2026-12-01):** a reload while signed in no longer flashes the sign-in gate: a tiny inline script in `page.tsx` hides it before the first paint, as the old page's script did, and `OwnerDesk.tsx` removes that once it has decided. Test: `test_reload_while_signed_in_never_shows_the_sign_in`.

### Step 4 decision (2026-12-01): the shop stays a plain, hand-tuned page
Measured before building: the shop page as it is, through Next.js, against today's page. Both compressed, throw-away database, a mid-range phone on slow 4G (4× slower CPU), median of 5 runs:

| | Today | Through Next.js |
|---|---|---|
| LCP (main content visible) | **1.80 s** | 2.66 s (47% slower) |
| FCP | 1.00 s | 1.14 s |
| Load event | 5.1 s | 6.5 s |
| HTML sent | 68 KB | 141 KB |
| All bytes | 971 KB | 1,228 KB |

Next.js sends every page twice (as HTML and as React's data for the page) plus React's own code. For a 250 KB page that costs more than React gives back, and turning the parts into real React components would keep both costs. Speed and "no decrements" come first, so:
- **The shop (`site/index.html`) stays as it is**, served as a static page. Steps 4 and 5 below are dropped.
- **Next.js serves the owner desk only** (Step 3, done), where React makes the code easier to change and a few kilobytes matter less.
- **Step 6 becomes:** route `/admin.html` to the Next.js owner desk; everything else stays as today.

<details><summary>The original Steps 4 and 5 (dropped)</summary>

### Step 4: shop page, the plain parts
- Sent as ready-made HTML (server components):
  - footer;
  - menu boards;
  - outlets and hours;
  - testimonials.
- Browser-only components with the same behaviour:
  - order panel;
  - Latcha Club account;
  - Fam card;
  - tracker;
  - LATCHI chat.
- The CSS moves over as it is. Your colour tokens, `--serif`, `--word` and so on stay exactly the same.

### Step 5: your creative parts, last
- The hero, scroll story, Lenis smooth scrolling, the pour video, the floating fruit and model-viewer.
- They move **as they are**, as browser-only components. They are not rewritten.
- They load in the order the first screen needs, and nothing below the fold competes with the hero.
- They are checked against the screenshots and recordings, and on a real phone. You approve them before they ship.

</details>

### Step 6: switch over (owner desk only)
- Vercel routes `/admin.html` to the Next.js owner desk; the shop and the API stay as they are.
- Roll-back: "Promote previous deployment" in Vercel, which takes about 30 seconds.
- Measure speed on live and compare with the targets.

**How (2026-12-01): Vercel Services, one project.** `vercel.json` declares two services, `owner_desk` (`web/`, Next.js) and `site` (the repository root, FastAPI `index:app`), with one ordered route table: `/admin.html` and `/_next/*` go to the owner desk, everything else to the site. Both build and ship together on every deployment, so every preview tests the whole thing and a roll-back undoes both. Services is in beta on Vercel.
- **The rate limits stay right:** `/api` goes straight to the Python service, so `x-real-ip` is still each visitor's own address (the must-check above).
- **Checked on the preview** (protected, reached with `vercel curl` and the CLI's short-lived token):
  - `/admin.html` comes from Next.js; its 6 scripts load as JavaScript; fonts from `/assets/fonts`, 0 Google requests; no console errors;
  - a wrong password shows "Wrong username or password";
  - `/` is the exact committed shop page (previews alone add Vercel's feedback-toolbar script); `/api/menu`, `/api/outlets`, images, manifests and the service worker come from Python as before; unknown paths still 404.
- **Not changed:** the old `site/admin.html` stays in the repository: the owner desk still takes its styles, drawing and icons from it, and the old-page browser tests keep running. Removing it (and committing the generated files instead) is a later clean-up, once the new desk has run live for a while.
- **Done (2026-12-01):** live since PRs #13 and #14 (owner signed in on production). `site/admin.html` is removed: its styles, sign-in drawing and icons are committed in `web/app/admin.html/` (`legacy.css`, `legacy-markup.ts`, `legacy-icons.ts`), `scripts/import-legacy.mjs` now only copies the shop's fonts, and CI runs the browser tests once, through the Next.js build. The old page stays in the git history.

## 4. Decisions needed from you
1. **Is a `web/` folder in this repository OK** for the Next.js front end? It isn't a second project or a copy; the old `site/` folder is removed once Step 6 is done.
2. **Step 1 before the migration?** I recommend it, because it's the fastest way to make the site load faster.

## 5. What this plan doesn't promise
- I don't promise exact speed numbers before measuring. Every step reports the measured numbers.
- No redesign. Any visual improvement I think of gets shown to you separately as a before/after.
