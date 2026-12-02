# Khatavision

Khatavision is a shop ledger and  receipt-scanning application built with React, Vite, Express and MongoDB.

## What's included

- Light, responsive UI using the existing Khatavision screens and workflows.
- Real account signup and login backed by MongoDB.
- Passwords hashed with Node.js `scrypt` and per-user random salts.
- Server-managed sessions in HttpOnly, SameSite cookies; login state is checked with the API, not trusted from localStorage.
- Shop and transaction endpoints require authentication and scope data to the signed-in account.
- Receipt scanning is proxied through the backend. The Anthropic key is never placed in the browser bundle.
- Corrected root server scripts (`server/server.js`).

## Requirements

- Node.js 20 or newer
- npm
- MongoDB Atlas or a local MongoDB instance

## Setup

1. In the project root, copy `.env.example` to `.env`.
2. Set `MONGODB_URI` to your MongoDB connection string. Ensure the database user has read/write access and Atlas Network Access permits your development IP.
3. Optionally set `ANTHROPIC_API_KEY` to enable live receipt OCR. This key belongs only in the root `.env` file. Do not put it in `my-react-app/.env` or any `VITE_` variable.
4. Install root dependencies: `npm install`.
5. Install frontend dependencies: `npm install --prefix my-react-app`.
6. Start both services: `npm run dev`.
7. Open `http://localhost:5173`, create an account, and start adding shops.

The API listens on port 5000 by default. Vite proxies `/api` requests to it.

## Production notes

- Set `NODE_ENV=production`, configure HTTPS, and set `CLIENT_ORIGIN` to the exact frontend origin.
- Use a strong, private MongoDB credential and restrict network access.
- Deploy frontend and API behind the same site/reverse proxy so the HttpOnly session cookie remains same-site. If deploying on separate sites, cookie and CSRF configuration must be revisited.
- Sessions are currently held in the API process memory and expire after seven days. A server restart invalidates active sessions; use a persistent session store for multi-instance production deployments.
- Add rate limiting, email verification, password reset and automated tests before public production launch.

## Data migration

The previous demo shops were not associated with user accounts. The secure version deliberately does not expose those unowned records to new accounts. Back up the database before migrating any legacy records; assign them to the intended account explicitly rather than making them globally visible.

## Build

`npm run build`

## Security

Never commit `.env`, API keys, MongoDB passwords, session secrets or user data. If credentials from an earlier archive were exposed, rotate them before deploying this version.

## Country-based currency formatting

Khatavision uses the account's saved country, currency and locale to format all ledger totals with `Intl.NumberFormat`. The country selector is available in the dashboard header. A new account starts with the browser locale's country when supported (India is the fallback); users can change it at any time. The selected preference is stored on the authenticated MongoDB user record and restored on sign-in. This changes display formatting only; it does not perform foreign-exchange conversion or change the numeric value stored in a transaction.
