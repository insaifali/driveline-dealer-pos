/**
 * Sales routes
 *   GET  /api/sales                list (search, status, from, to, paging)
 *   GET  /api/sales/:id            full sale for the invoice
 *   POST /api/sales                complete a sale (atomic)
 *   POST /api/sales/:id/settle     mark pending payment as received  (MANAGER)
 *   POST /api/sales/:id/cancel     cancel sale, vehicle back in stock (MANAGER)
 */
/** @type {import("express")} */
const express = require("express");
const router = express.Router();
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("../db");
const { requireRole } = require("../middleware/auth");
const { createSale, settlePayment, cancelSale, getSale, saleForRole } = require("../services/saleService");
const {
  SALE_STATUSES,
  cleanString,
  getQueryString,
  getQueryInt,
  startOfDay,
  endOfDay,
} = require("../services/constants");

/** @param {unknown} v */
function parseDate(v) {
  const raw = getQueryString(v);
  if (!raw) return undefined;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// GET /api/sales
router.get("/", async (req, res, next) => {
  try {
    const skip = getQueryInt(req.query.skip, 0);
    const take = Math.min(getQueryInt(req.query.take, 25), 200);
    const from = parseDate(req.query.from);
    const to = parseDate(req.query.to);
    const status = getQueryString(req.query.status);
    const search = cleanString(getQueryString(req.query.search));

    /** @type {any[]} */
    const and = [];
    if (from || to) {
      and.push({
        createdAt: {
          ...(from && { gte: startOfDay(from) }),
          ...(to && { lte: endOfDay(to) }),
        },
      });
    }
    if (status && SALE_STATUSES.includes(status)) and.push({ status });
    if (search) {
      and.push({
        OR: [
          { invoiceNo: { contains: search } },
          { customer: { name: { contains: search } } },
          { customer: { phone: { contains: search } } },
          { vehicle: { make: { contains: search } } },
          { vehicle: { model: { contains: search } } },
          { vehicle: { stockNo: { contains: search } } },
          { vehicle: { chassisNo: { contains: search } } },
        ],
      });
    }
    const where = and.length ? { AND: and } : {};

    const [sales, total] = await Promise.all([
      prisma.sale.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          vehicle: { select: { make: true, model: true, year: true, stockNo: true, color: true } },
          customer: { select: { name: true, phone: true } },
          user: { select: { name: true } },
          payment: true,
        },
      }),
      prisma.sale.count({ where }),
    ]);
    res.json({ status: "success", data: sales, pagination: { skip, take, total } });
  } catch (error) {
    next(error);
  }
});

// GET /api/sales/:id
router.get("/:id", async (req, res, next) => {
  try {
    res.json({ status: "success", data: saleForRole(await getSale(String(req.params.id)), req.user?.role) });
  } catch (error) {
    next(error);
  }
});

// POST /api/sales
router.post("/", async (req, res, next) => {
  try {
    // Salesperson identity always comes from the JWT, never the request body.
    const sale = await createSale(req.body || {}, /** @type {any} */ (req.user));
    res.status(201).json({ status: "success", data: saleForRole(sale, req.user?.role) });
  } catch (error) {
    next(error);
  }
});

// POST /api/sales/:id/settle
router.post("/:id/settle", requireRole("MANAGER"), async (req, res, next) => {
  try {
    const sale = await settlePayment(String(req.params.id), req.body || {});
    res.json({ status: "success", data: sale });
  } catch (error) {
    next(error);
  }
});

// POST /api/sales/:id/cancel
router.post("/:id/cancel", requireRole("MANAGER"), async (req, res, next) => {
  try {
    const sale = await cancelSale(String(req.params.id), req.body || {}, /** @type {any} */ (req.user));
    res.json({ status: "success", data: sale });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
