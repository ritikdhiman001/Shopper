# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

An e-commerce storefront ("Shopping-React"). Monorepo with two top-level apps:

- `frontend/` — React + Vite SPA (shopping UI, admin dashboard, 3D product viewer, AI assistant).
- `backend/` — Express 5 REST API with Prisma ORM (PostgreSQL), JWT auth, Razorpay payments, Cloudinary uploads.

## Project Architecture

Two independent apps. Frontend calls the backend over HTTP via `VITE_API_URL` (`frontend/src/lib/api.js`). Backend serves `/api/*` and `/api/health`. No shared package; each has its own `node_modules`, `package.json`.

## Technology Stack

Frontend: React 19, Vite 6, Tailwind CSS 4, React Router 7, Three.js / @react-three/fiber / drei (3D), lucide-react, react-hot-toast, jwt-decode.
Backend: Node ESM (`"type": "module"`), Express 5, Prisma 6 (client), pg, bcrypt, jsonwebtoken, zod, multer, cloudinary, razorpay, cors, dotenv, nodemon.
Database: PostgreSQL (remote `db.prisma.io` in `.env`; any postgres URL works).

## Complete Folder Structure

```
Shopping-React/
├── frontend/
│   ├── src/ (components, pages, lib/api.js, ...)
│   ├── test/ (node test + harness)
│   ├── vite.config.js
│   └── package.json
├── backend/
│   ├── server.js            # entry point, loads env, listens on PORT (default 5000)
│   ├── app.js               # Express app wiring (cors, security headers, json parser, routes, error handler)
│   ├── PrismaClient.js      # Prisma client singleton with bounded connection pool
│   ├── prisma/schema.prisma # schema
│   ├── prisma/migrations/
│   ├── generated/prisma/    # generated Prisma client (custom output)
│   ├── src/
│   │   ├── routes/Route.js  # all API routes
│   │   ├── controller/      # controllers (user, clothes, order, payment, review, search, notifications, knowledge, ai, ...)
│   │   ├── middleware/      # auth, upload, rateLimit, securityHeaders
│   │   ├── config/cors.js
│   │   └── lib/             # tokens, errors, validation, email, uploads, orders, notifications, ...
│   ├── test/                # node:test suites
│   └── package.json
└── CLAUDE.md
```

## Backend Architecture

- `server.js` imports `app` from `app.js`, loads dotenv, validates `USERSECRETKEY`/`DATABASE_URL`, calls `reportCorsConfiguration()`, listens.
- `app.js` wires security headers, CORS, trust proxy, JSON body parser (keeps `req.rawBody` only on Razorpay webhook path), urlencoded, `/api/health`, `/api` routes, 404, global error handler (multer-aware).
- All routes centralized in `src/routes/Route.js`; controllers in `src/controller/<domain>/`.
- Prisma client singleton in `PrismaClient.js` (custom output `./generated/prisma/client.js`). Pool capped to 3 local / 1 serverless connections unless `connection_limit` already set.
- Auth: JWT HS256, issuer `shopper-api`, audience `shopper-web`, TTL 1d (`src/lib/tokens.js`). `authMiddleware`, `adminMiddleware`, `optionalAuthMiddleware` in `src/middleware/authMiddleware.js`.

## Database Models and Relationships

Models (from `prisma/schema.prisma`): User, Address, Clothes, Payment, WebhookEvent, PaymentAttempt, NewsletterSubscriber, Notification, Order, OrderItem, OrderEvent, EmailLog, Review. Enums: Role (USER/ADMIN), Category (MEN/WOMEN/KIDS), ReviewStatus, NotificationType, OrderStatus.

Key relations: User→Address (cascade), User→Review; Clothes→Review; Payment→PaymentAttempt (cascade); Order→OrderItem/OrderEvent (cascade). Payment.orderId unique; Review unique per (userId, productId). Orders carry checkoutId/orderNumber unique.

## API Routes and Endpoints

Base: `/api`. Health: `GET /api/health`. Routes defined in `src/routes/Route.js` — auth (register/login), profile & addresses, clothes (public read, admin CRUD), search, reviews, newsletter, admin users/notifications/overview/analytics, orders (customer + admin), payments + Razorpay (config/order/verify/webhook), AI chat (health/chat/stream), knowledge base (admin). All under `/api`.

## Authentication and Authorization

- Login/register issue JWT via `signSessionToken`.
- Protected routes use `authMiddleware`; admin routes additionally `adminMiddleware` (role === ADMIN).
- `optionalAuthMiddleware` for guest-or-user endpoints (e.g. chat).
- Token verification pins algorithm/issuer/audience.

## State Management

Frontend: React Router + local component state; Zustand available (dependency) — check `frontend/src` for usage. Backend: stateless; DB is source of truth.

## Reusable Components

Frontend components under `frontend/src/Components/`. Tailwind for styling. 3D viewer uses three.js stack.

## Environment Variables

Document names only (see `.env.example`). Backend: `DATABASE_URL`, `USERSECRETKEY`, `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`, `RAZORPAY_KEY_ID/KEY_SECRET/WEBHOOK_SECRET`, `CLIENT_ORIGINS`, `ADMIN_READ_RATE_LIMIT`, `ADMIN_WRITE_RATE_LIMIT`, `TRUST_PROXY`, `PORT`, `KNOWLEDGE_BASE_DIR`, `AI_PROVIDER`, `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_ALLOWED_MODELS`, `GROQ_TIMEOUT_MS`. Frontend: `VITE_API_URL`, `VITE_RAZORPAY_KEY`.

## Third-Party Integrations

- Razorpay (Test Mode) checkout + webhook.
- Cloudinary (product/review image uploads).
- GroqCloud (AI assistant), optional, disabled if not configured.
- Prisma Postgres / any PostgreSQL.

## Important Business Logic

- Money breakdown computed server-side (Payment subtotal/discount/shipping/coupon); orders copy from Payment.
- Orders created from settled payments; checkoutId idempotency.
- Review moderation statuses (PENDING/APPROVED/REJECTED); unique per user+product.
- Rate limiting per IP/account for auth, admin, search, etc.

## Error Handling and Validation

- Zod + custom validators in `src/lib/validation.js`, `src/lib/email.js`, `src/lib/uploads.js`.
- Global error handler converts multer codes to 400; 5xx logged, generic message to client.
- `sendServerError` helper.

## Security Guidelines

- Helmet-like security headers (`securityHeaders` middleware), CORS allow-list from `CLIENT_ORIGINS` (production strict), trust proxy, rate limiting, JWT pinning, input validation, file upload limits, raw body only on webhook path.

## Development Setup

- Backend: copy `backend/.env.example` → `backend/.env`, fill values. `npm install` in both dirs. Run DB migrations already present (do not create new). Start backend `npm run dev` (nodemon). Frontend `npm run dev` (Vite). Frontend `VITE_API_URL=http://localhost:5000/api`.

## Available Scripts

Backend (`backend/package.json`): `dev` (nodemon server.js), `start` (node server.js), `check` (node --check), `test` (NODE_ENV=test node --test test/*.test.js — note: Windows needs `set NODE_ENV=test` or cross-env; script as written uses Unix syntax).
Frontend (`frontend/package.json`): `dev`, `build`, `lint`, `test`, `test:render`, `preview`.

## Build and Deployment Process

Frontend: `npm run build` (Vite). Backend: `npm start`. Prisma client generated to `backend/generated/prisma`. Binary targets include debian/rhel openssl 3.0 for deployment.

## Existing Features

Storefront browsing, search, product detail with 3D model, cart/checkout (COD + Razorpay), orders tracking, reviews, profile/addresses, newsletter, AI chat assistant, admin dashboard (users, products, orders, payments, reviews, notifications, analytics, knowledge base).

## Known Issues and Technical Limitations

- Backend `npm test` script uses Unix `NODE_ENV=test` prefix which fails on Windows cmd without cross-env.
- Prisma generated client output is custom (`generated/prisma`); ensure `prisma generate` runs in deploy.
- Generated prisma binary targets don't include `windows` natively? Actually `native` resolves to host; local dev on Windows may need regenerate if missing query engine.
- Database drift noted: remote DB has extra columns (`model3dPublicId`, `sizes`) not in local migration history — do not reset; reconcile carefully.

## Important Development Guidelines

- ESM modules throughout backend (`import`/`export`).
- Keep money computation server-side.
- Do not trust client for prices.
- Prisma client imported from `PrismaClient.js` default export.

## Rules for Future Claude Sessions

- Do not commit secrets; only document env var names.
- Do not run git commands or DB migrations unless explicitly authorized.
- Only create/modify files when requested; prefer Edit over Write.
- Verify DB connectivity read-only if needed.
