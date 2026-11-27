<<<<<<< HEAD
# Portfolio Tracker

A live INR portfolio tracker for Indian (NSE/BSE) and US stocks, backed by Twelve Data.

## Stack
- **PHP** — backend proxy (`api/*.php`), holds the Twelve Data API key server-side
- **TypeScript** — frontend logic (`js/app.ts`), compiled to `js/app.js`
- **HTML / CSS** — UI (`index.html`, `css/style.css`)
- **Chart.js** (CDN) — price history charts

## Why a PHP backend at all?
Calling Twelve Data straight from browser JavaScript runs into two problems: the
request can get blocked by the browser's cross-origin policy, and your API key
sits in plain text in code anyone can view. The PHP files under `api/` solve
both — they're the only thing that talks to Twelve Data, using the key from
`api/config.php`, and the frontend only ever talks to your own server.

## Requirements
- PHP 7.4+ with the `curl` extension (installed by default in most PHP setups)

## Run it locally
```bash
cd portfolio-tracker
php -S localhost:8000
```
Then open **http://localhost:8000** in your browser.

Opening `index.html` directly as a `file://` path will **not** work — the
frontend needs a PHP server actually running to answer the `api/*.php` calls.

## Editing the frontend
Source of truth is `js/app.ts`. After changing it, recompile:
```bash
tsc js/app.ts --target ES2020 --lib ES2020,DOM
```
This regenerates `js/app.js`, which `index.html` loads directly.

## Deploying
Any standard PHP host works (shared hosting, a small VPS, etc.). Before going
live:
- In `api/_proxy.php`, replace `Access-Control-Allow-Origin: *` with your
  actual frontend domain.
- Consider moving the API key in `api/config.php` into an environment
  variable instead of a committed file.

## Notes on the numbers
- US holdings are converted to INR using the *current* USD/INR rate for both
  invested and current value, so currency movement since your buy date isn't
  broken out separately from stock performance.
- Twelve Data's free tier is rate-limited (~8 credits/minute, 800/day; each
  symbol costs one credit per refresh). The app refreshes every 90 seconds —
  a large number of holdings may need a longer interval or a paid plan.
=======
# Portifolio_tracker
A Portfolio Tracker web application that helps users manage, monitor, and analyze their investments in one place. Track portfolio performance, manage assets, and gain insights into your financial growth through a simple and intuitive interface.
>>>>>>> 10f7731aef503aa82a2882d1f2ad7fe08d2e2305
