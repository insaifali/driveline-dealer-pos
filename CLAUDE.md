# DriveLine Dealer POS — project context

## Stack

- Node.js + Express backend (server/)
- React + Vite frontend (client/) — plain CSS design system in client/src/index.css (no Tailwind)
- Electron desktop wrapper (electron/)
- Prisma ORM with SQLite (prisma/pos.db) + optional Supabase cloud sync
  - SQLite has no enums: Role, VehicleStatus, Condition, FuelType, Transmission,
    SaleStatus, PaymentMethod, PaymentStatus are String columns validated against
    server/services/constants.js
- Zustand for client state, inline SVG icons (offline-safe)

## Domain

- Vehicle = one unique unit (chassis no. unique). Status AVAILABLE → RESERVED → SOLD.
- Sale = exactly one vehicle + customer + add-on lines + discount + trade-in + one Payment.
- Pricing rules live only in server/services/dealCalculator.js (pure, unit tested).
- Selling / settling / cancelling live only in server/services/saleService.js.
- Roles: SALES < MANAGER < ADMIN. Sales staff never receive costPriceLKR.

## Key patterns

- All DB writes go through localWrite() (server/services/syncEngine.js) so outbox
  entries for cloud sync are created in the same transaction (`related` adds extra rows).
- Routes validate input and call services; errors use createHttpError(message, status)
  and the central errorHandler.
- LKR always formatted with toLocaleString('en-LK').
- Dates are bucketed with local-time keys (toDateKey), never toISOString (UTC+5:30).

## Target market

Sri Lankan vehicle dealers. Offline-first is a hard requirement.
Payment methods: Cash, Card, Bank transfer, Cheque, Leasing (finance company).
