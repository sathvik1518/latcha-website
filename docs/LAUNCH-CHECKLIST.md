# LATCHA launch checklist

What has to be true before LATCHA takes real orders and real money.

**Status key**
- ✅ **Verified**: checked on the live site or by a test, with the date and how.
- ❌ **Not done**: work still needed.
- 🟡 **Needs you / the owner**: a business decision, a document or a credential that only you have.

**The site is a public demo for now.** Sections 1, 2, 3.3–3.6 and 4.4 are for the **real launch only**: they are not needed while it stays a demo (payments are demo, prices are labelled demo, and the site says orders are not real).

Nothing on this list means "compliant" until a qualified person (a CA or lawyer for the legal items) has signed off. This file tracks the work; it is not legal advice.

Last checked: 2026-11-27, against https://latcha-website.vercel.app

---

## 1. Legal pages and business details

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1.1 | **Privacy policy** page | ❌ | `/privacy` returns 404. Required by the IT Rules 2011 and the DPDP Act 2023. It must say what we collect (name, phone, address, order history, the hashed network address used for rate limits), why, who sees it (staff, Telegram, Neon, Vercel, Razorpay), how long we keep it, and how to ask for deletion. |
| 1.2 | **Terms of use** page | ❌ | `/terms` returns 404. |
| 1.3 | **Refund and cancellation policy** | ❌ 🟡 | `/refund` returns 404. **The owner must decide:** can a customer cancel after ordering, and until when? Who pays for a wrong or spilled order? How many days does a refund take? |
| 1.4 | **Delivery or "shipping" policy** | ❌ 🟡 | Delivery area, times and fees. Razorpay asks for this page. |
| 1.5 | **Contact page**: legal business name, full address, phone, email | ❌ 🟡 | Required by the Consumer Protection (E-Commerce) Rules 2020. |
| 1.6 | **Grievance officer**: name, contact, 48-hour acknowledgement | ❌ 🟡 | Same rules. The owner must name a person. |
| 1.7 | Footer links to 1.1–1.6 on every page | ❌ | Do after the pages exist. They are small footer links only; no change to the design. |
| 1.8 | **Prices include all taxes**, stated clearly | ❌ 🟡 | Depends on GST status (2.2). The menu currently shows "demo price". |

## 2. Food-business registration (FSSAI) and tax

| # | Item | Status | Notes |
|---|------|--------|-------|
| 2.1 | **FSSAI licence or registration number** shown on the site, with the FSSAI logo | ❌ 🟡 | Not on the site. FSSAI requires food businesses selling online to display it. **You need:** the 14-digit number for each outlet, and whether each has a central licence, a state licence or a basic registration. |
| 2.2 | **GST**: registered or not? If yes, show the GSTIN and put GST on the bill | 🟡 | A business decision for the owner and a CA. |
| 2.3 | **Real menu prices** | 🟡 | The menu currently shows labelled demo prices. |
| 2.4 | **Allergen and veg/non-veg markings** on the menu | ❌ 🟡 | FSSAI labelling rules ask for veg/non-veg marks, and allergens (milk, nuts) are good practice. The owner should confirm the list for each drink. |

## 3. Payments

| # | Item | Status | Notes |
|---|------|--------|-------|
| 3.1 | Demo payments never count as real money | ✅ | Verified 2026-11-27: demo payments are stored as `demo`, labelled "no money received" for staff, and left out of revenue. There are tests for this. |
| 3.2 | Payments **off** unless deliberately switched on | ✅ | Verified: the default is `off`; the live site is set to `demo`. |
| 3.3 | **Razorpay account** with KYC completed | 🟡 | Needs the owner's business documents. Razorpay checks that the pages in section 1 exist before activating the account. |
| 3.4 | Razorpay **test-mode** run, end to end: pay, webhook, "paid" on the owner desk, refund | ❌ | Do this on a Vercel **Preview** deployment with test keys, never live. The code paths exist: signature check and webhook. |
| 3.5 | Webhook secret set; webhook signature verified | ❌ | Exists in the code (`app/payments.py`), but not tested against real Razorpay. |
| 3.6 | Switch live to `razorpay` | ❌ | Last step, only after 3.3–3.5 and section 1 are done. |
| 3.7 | Old demo orders in the live database marked "paid" | 🟡 | From before Phase 0. Decide whether to relabel them as demo, so the revenue figures are honest. |

## 4. Customer and owner accounts

| # | Item | Status | Notes |
|---|------|--------|-------|
| 4.1 | Passwords stored hashed (PBKDF2), never in plain text | ✅ | `app/security.py` |
| 4.2 | **Owner login: limit on wrong attempts** | ✅ (in code, branch `demo-hardening`) | 10 wrong passwords per network per hour, then refused (even a right one) for the rest of the hour. Test: `test_wrong_passwords_are_limited_per_network`. Recheck on live after the merge. |
| 4.3 | **Customer login: limit on wrong attempts** | ✅ (in code, branch `demo-hardening`) | Same limit, counted separately from the owner login. |
| 4.4 | Real **SMS OTP** for phone sign-up | ❌ 🟡 | Needs an SMS provider (for example MSG91 or Twilio) and **DLT registration** (an Indian telecom rule). The owner must register the sender ID and message templates. |
| 4.5 | Strong unique `JWT_SECRET` and owner password in Vercel | 🟡 | Only you can confirm this in Vercel. Never paste either into a chat. |
| 4.6 | A way for a customer to delete their account and data | ❌ | Part of the DPDP Act; link it from the privacy policy. |

## 5. Database security and backups

| # | Item | Status | Notes |
|---|------|--------|-------|
| 5.1 | Database URL only in Vercel environment variables, never in git | ✅ | `.env` and `.env.local` are gitignored. Checked during Phase 0. |
| 5.2 | Preview deployments use a separate Neon branch | ✅ | Set up 2026-11-27. |
| 5.3 | Tests can never reach the live database | ✅ | Guard test `tests/test_db_guard.py`; runs in CI. |
| 5.4 | **Neon restore window** (point-in-time restore) checked and long enough | 🟡 | Check the history retention on your Neon plan: Free is short, paid plans are longer. Tell me the number of days. |
| 5.5 | **Practice a restore once**: restore to a new branch and check the orders are there | ❌ | A backup you have never restored is not proven to work. |
| 5.6 | A regular off-site export (for example a weekly `pg_dump`) | ❌ 🟡 | Decide whether it is needed beyond Neon's restore window. |
| 5.7 | Proper migrations (Alembic) instead of start-up `ALTER`s | ❌ | Not blocking for launch, but it should come before the next schema change. |

## 6. API security

| # | Item | Status | Notes |
|---|------|--------|-------|
| 6.1 | API map (`/docs`) hidden on live | ✅ | Verified 404, 2026-11-27. |
| 6.2 | Limits per phone, per network and on lookups (stored in the database) | ✅ | Phase 0; tests in CI. |
| 6.3 | Points cannot be spent twice; Fam reward race fixed | ✅ | Phase 0; tests run on SQLite and Postgres. |
| 6.4 | HTTPS everywhere (HSTS) | ✅ | Live header `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`. |
| 6.5 | `nosniff` and Referrer-Policy headers | ✅ | Live. |
| 6.6 | **Content-Security-Policy** and `X-Frame-Options` (or `frame-ancestors`) | ❌ | Missing on live. CSP must be tested carefully so it does not break model-viewer, fonts or Lenis. The page must look identical with it. |
| 6.7 | CORS only allows our own domain | 🟡 | Confirm `CORS_ORIGINS` in Vercel is the live domain, not `*`. |
| 6.8 | Security test (pentest) of the order, login and payment flows | ❌ | Recommended: a Strix scan against the **Preview** deployment once Docker is running. |
| 6.9 | Telegram order messages: only the owner's chat; bot token secret | 🟡 | The messages contain customer phone numbers and addresses. Say this in the privacy policy. |

## 7. Performance, SEO and accessibility

Under the **no-regression rule**, every change here must leave the look and the animations identical or better, checked with screenshots first.

| # | Item | Status | Notes |
|---|------|--------|-------|
| 7.1 | Page language and meta description | ✅ | `lang="en"`, description present. |
| 7.0 | Demo kept out of Google (`noindex`) | ✅ (in code, branch `demo-hardening`) | Remove the tag in `public/index.html` at the real launch. The owner page was already `noindex`. |
| 7.2 | `robots.txt` and `sitemap.xml` | ❌ (real launch) | Both return 404. Not useful while the site is `noindex`. |
| 7.3 | Open Graph tags (the preview card when the link is shared on WhatsApp) | ❌ | Invisible on the site itself. |
| 7.4 | Google business listing / local-business data on the page | ❌ 🟡 | Needs the outlet addresses and opening hours confirmed. |
| 7.5 | Lighthouse scores on a mid-range Android phone (performance, accessibility) | ❌ | Measure first and record a baseline, then decide. |
| 7.6 | Screen-reader and keyboard check of the order flow | ❌ | |
| 7.7 | `prefers-reduced-motion` respected (animations calm down for people who ask for it) | ❌ | It only changes things for users who switched it on in their phone's settings. Everyone else sees the full animations. |

## 8. Deployment and monitoring

| # | Item | Status | Notes |
|---|------|--------|-------|
| 8.1 | CI runs all tests (API, Postgres, browser) on every push | ✅ | Green on PR #1, 2026-11-27. |
| 8.2 | Functions run in Singapore, next to the database | ✅ | `X-Vercel-Id: bom1::sin1`. |
| 8.3 | `main` protected: no direct pushes, CI must pass | ❌ | Set in GitHub branch settings (you). |
| 8.4 | **Uptime alert** on `/api/health` (for example UptimeRobot, free) | ❌ 🟡 | Who gets the alert, and how: SMS, email or Telegram? |
| 8.5 | Error tracking (for example Sentry or PostHog) | ❌ | |
| 8.6 | Own domain (for example latcha.in) with HTTPS | 🟡 | Do you own a domain? |
| 8.7 | Roll-back plan written down (Vercel "Promote previous deployment") | ❌ | One paragraph in the README. |
| 8.8 | One real end-to-end test order on live, then cancelled | 🟡 | Pending your check ("TEST – ignore", pay at delivery). Warn the owner first because of the Telegram message. |
| 8.9 | Check the live site on a real phone | 🟡 | Pending your check. |

---

## Order of work (suggested)

1. **Code fixes I can do now, with no visible change:**
   - 4.2 and 4.3, the login attempt limits;
   - 7.2, robots and sitemap;
   - 7.3, the share-card tags;
   - then 6.6, the security headers, with screenshot comparison.
2. **Owner decisions and documents:**
   - 1.3, refund policy;
   - 1.5 and 1.6, contact details and grievance officer;
   - 2.1, FSSAI number;
   - 2.2, GST;
   - 2.3, prices;
   - 4.4, SMS provider and DLT.
3. **Legal pages (1.1–1.7):** I draft them from your answers; a lawyer or CA reviews them.
4. **Payments (3.3–3.6):** Razorpay KYC, then a test-mode run on Preview, then switch live.
5. **Monitoring and backups:** 5.4, 5.5, 8.4, 8.5.
