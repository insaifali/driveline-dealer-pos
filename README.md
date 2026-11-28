# DriveLine Dealer POS

Offline-first point-of-sale system for **vehicle dealers**: cars, SUVs, vans, pickups, motorcycles and three-wheelers. Built for Sri Lankan dealerships (LKR, NIC numbers, leasing companies). It runs in the browser during development and as a desktop app when packaged.

![New sale screen](docs/screenshots/02-new-sale.png)

## Screenshots

| Sign in | Invoice |
|---|---|
| ![Sign in](docs/screenshots/01-login.png) | ![Invoice](docs/screenshots/03-invoice.png) |
| **Vehicle stock** | **Dashboard** |
| ![Vehicle stock](docs/screenshots/04-vehicle-stock.png) | ![Dashboard](docs/screenshots/05-dashboard.png) |
| **Sales & invoices** | |
| ![Sales and invoices](docs/screenshots/06-sales.png) | |

## What it does

| Area | Features |
|------|----------|
| **New sale** | Pick a vehicle from stock, find or add the customer, add extras (registration, insurance, accessories), discount, trade-in, and take payment by cash, card, bank transfer, cheque or leasing. Prints an A4 invoice. |
| **Vehicle stock** | Every vehicle with make, model, year, chassis/engine/registration numbers, mileage, fuel, gearbox, condition, cost and selling price. Reserve vehicles, see days in stock and full history. |
| **Customers** | Name, phone, NIC, address and purchase history. New buyers are saved automatically during a sale. |
| **Sales & invoices** | Search by invoice, customer or vehicle; reprint invoices; managers confirm pending payments (bank transfer, cheque, leasing) and cancel sales. |
| **Dashboard** (managers) | Units and value sold, gross profit, money still to collect, stock value, slow-moving stock, best-selling models, payment mix, optional AI suggestions. |
| **Settings** | Change password, dealership details printed on invoices, user management (admin), system status. |

### Business rules built in

- The server always recalculates the price: **total = vehicle price + add-ons − discount − trade-in**. The browser can never send its own total.
- A vehicle can only be sold once. Selling it marks it **Sold** in the same database transaction, so two people can't sell the same car.
- **Sales executives** can give up to 5 % discount (change with `SALES_MAX_DISCOUNT_PERCENT`). Bigger discounts need a manager.
- Cash and card sales are **Paid** immediately. Bank transfer, cheque and leasing are **Awaiting payment** until a manager confirms the money arrived.
- Cancelling a sale keeps the invoice on record as cancelled and puts the vehicle back in stock.
- Sales executives never see cost prices or margins.

### Roles

| | Sales executive | Manager | Administrator |
|---|:-:|:-:|:-:|
| Sell, print invoices, customers, reserve vehicles | ✔ | ✔ | ✔ |
| Add/edit vehicles, prices, cost & margin | | ✔ | ✔ |
| Dashboard, confirm payments, cancel sales | | ✔ | ✔ |
| Users and dealership details | | | ✔ |

---

## Running it in VS Code (step by step for beginners)

### 1. Install the tools (one time only)

1. **Node.js** — download the **LTS** version from <https://nodejs.org> and install it (keep all the default options).
2. **VS Code** — download from <https://code.visualstudio.com> and install it.

To check Node.js installed correctly, open a terminal (see step 3) and type `node -v`. You should see a version number like `v22.x.x`.

### 2. Open the project

1. Download the project (green **Code** button on GitHub → **Download ZIP**, or `git clone`) and unzip it somewhere easy to find.
2. Open VS Code → **File → Open Folder…** → choose the unzipped folder (the one that contains `package.json`).
3. If VS Code asks "Do you trust the authors of the files in this folder?", click **Yes, I trust the authors**.

### 3. Open the terminal inside VS Code

Menu **Terminal → New Terminal** (or press <kbd>Ctrl</kbd> + <kbd>`</kbd> on Windows, <kbd>Control</kbd> + <kbd>`</kbd> on Mac). A panel opens at the bottom. All commands below are typed there, then press <kbd>Enter</kbd>.

### 4. Install the packages (one time, takes a few minutes)

```bash
npm install
```

This downloads everything the project needs into a `node_modules` folder. Warnings in yellow are normal. Only red `ERR!` lines are a problem.

### 5. Set up the database (one time)

```bash
npm run setup
```

This creates your `.env` settings file, creates the database (`prisma/pos.db`) and fills it with demo vehicles, customers and users.

### 6. Start the app (every time you want to use it)

```bash
npm run dev
```

Wait until you see both of these lines in the terminal:

```
VITE ... ready ...   Local: http://localhost:5173/
[Server] Running on port 3000
```

Then open **<http://localhost:5173>** in Chrome or Edge (or <kbd>Ctrl</kbd> + click the link in the terminal).

### 7. Sign in

| Role | Email | Password |
|------|-------|----------|
| Administrator | `admin@dealer.lk` | `admin123` |
| Manager | `manager@dealer.lk` | `manager123` |
| Sales executive | `sales@dealer.lk` | `sales123` |

You can also click an account on the sign-in page to fill it in. **Change these passwords** (Settings → My account) before using the system for real.

### 8. Stop the app

Click in the terminal and press <kbd>Ctrl</kbd> + <kbd>C</kbd> (type `Y` if Windows asks). Run `npm run dev` again next time — you don't need to repeat steps 4 and 5.

### Useful commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the app (website on port 5173 + server on port 3000) |
| `npm run setup` | First-time setup (safe to run again) |
| `npm run db:studio` | Open a visual database browser at <http://localhost:5555> |
| `npm run db:reset` | **Delete all data** and reload the demo data |
| `npm test` | Run the automated tests |
| `npm run build` | Build the website for production |
| `npm run package` | Build the Windows installer (see `SETUP.md`) |

### Something went wrong?

| Problem | Fix |
|---------|-----|
| `'npm' is not recognized` | Node.js isn't installed, or VS Code was open while installing it. Close and reopen VS Code. |
| `Missing required environment variables` | The `.env` file is missing — run `npm run setup`. |
| `Port 3000 is already in use` / `EADDRINUSE` | The app is already running in another terminal. Close it with <kbd>Ctrl</kbd> + <kbd>C</kbd>, or restart VS Code. |
| Page says "Can't reach the server" | The server part isn't running. Check the terminal for a red error and make sure you used `npm run dev`. |
| Error about tables or columns after updating | Your old database doesn't match. Run `npm run db:reset` (this deletes data) or delete `prisma/pos.db` and run `npm run setup`. |
| Sign-in fails with the demo accounts | Demo data wasn't loaded — run `npm run setup` again. |

---

## Optional extras

- **AI suggestions** on the dashboard: put an Anthropic API key in `.env` as `ANTHROPIC_API_KEY=...` and restart `npm run dev`.
- **Receipt printer** (ESC/POS thermal): edit `server/services/hardware/printerConfig.json`. With `"type": "noop"` the receipt is printed in the server terminal instead. A4 invoices always print from the browser (Print invoice → choose your printer or *Save as PDF*).
- **Cloud backup**: set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `.env`. Every change is queued locally and pushed when online.

## Project structure

```
client/                React website (Vite)
  src/pages/           One file per screen: NewSale, Vehicles, Customers, Sales, Dashboard, Settings, Help, Login
  src/components/      Shared pieces: Layout, VehicleCard, InvoiceModal, icons, modals, chart
  src/lib/             api.js (all server calls), format.js (LKR/dates), constants.js
  src/index.css        The whole design system (plain CSS, works offline)
server/                Express API
  routes/              vehicles, customers, sales, dashboard, settings, users, auth, categories, hardware, insights
  services/            dealCalculator (pricing rules), saleService (sell / settle / cancel), syncEngine, printer
prisma/                schema.prisma (database tables), seed.js (demo data), migrations/
electron/              Desktop app wrapper
tests/                 Automated tests (npm test)
```

## Tech stack

React 19 + Vite · Express 5 · Prisma + SQLite · Zustand · Electron · optional Supabase sync and Claude API.

## License

ISC © [Saif Ali](https://github.com/insaifali)
