/**
 * Customer routes
 *   GET    /api/customers          search by name / phone / NIC
 *   GET    /api/customers/:id      customer + purchase history
 *   POST   /api/customers          add customer
 *   PUT    /api/customers/:id      edit customer
 *   DELETE /api/customers/:id      delete (only if no sales)  (MANAGER)
 */
/** @type {import("express")} */
const express = require("express");
const router = express.Router();
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("../db");
const { localWrite } = require("../services/syncEngine");
const { requireRole } = require("../middleware/auth");
const { flat } = require("../services/saleService");
const {
  createHttpError,
  cleanString,
  getQueryString,
  getQueryInt,
  toNumber,
} = require("../services/constants");

/** @param {any} body @param {boolean} isCreate */
function parseCustomer(body, isCreate) {
  /** @type {Record<string, any>} */
  const data = {};
  const has = (/** @type {string} */ k) => Object.prototype.hasOwnProperty.call(body, k);
  if (isCreate || has("name")) {
    data.name = cleanString(body.name);
    if (!data.name) throw createHttpError("Customer name is required", 400);
  }
  if (isCreate || has("phone")) {
    data.phone = cleanString(body.phone);
    if (!data.phone) throw createHttpError("Phone number is required", 400);
  }
  if (has("nic")) data.nic = cleanString(body.nic)?.toUpperCase() || null;
  if (has("email")) {
    const email = cleanString(body.email);
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw createHttpError("Email address looks wrong", 400);
    data.email = email ? email.toLowerCase() : null;
  }
  if (has("address")) data.address = cleanString(body.address);
  return data;
}

/** @param {any} err */
function translateUnique(err) {
  if (err?.code === "P2002") return createHttpError("A customer with this NIC already exists", 409);
  return err;
}

// GET /api/customers?search=
router.get("/", async (req, res, next) => {
  try {
    const search = cleanString(getQueryString(req.query.search));
    const take = Math.min(getQueryInt(req.query.take, 100), 500);
    const where = search
      ? {
          OR: [
            { name: { contains: search } },
            { phone: { contains: search } },
            { nic: { contains: search } },
            { email: { contains: search } },
          ],
        }
      : {};
    const customers = await prisma.customer.findMany({
      where,
      take,
      orderBy: { name: "asc" },
      include: {
        sales: { where: { status: { not: "CANCELLED" } }, select: { totalLKR: true, createdAt: true } },
      },
    });
    res.json({
      status: "success",
      data: customers.map(({ sales, ...c }) => ({
        ...c,
        purchases: sales.length,
        totalSpentLKR: sales.reduce((s, x) => s + toNumber(x.totalLKR), 0),
        lastPurchaseAt: sales.reduce(
          (/** @type {Date|null} */ d, x) => (!d || x.createdAt > d ? x.createdAt : d),
          null,
        ),
      })),
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/customers/:id
router.get("/:id", async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: String(req.params.id) },
      include: {
        sales: {
          orderBy: { createdAt: "desc" },
          include: { vehicle: { select: { make: true, model: true, year: true, stockNo: true } }, payment: true },
        },
      },
    });
    if (!customer) throw createHttpError("Customer not found", 404);
    res.json({ status: "success", data: customer });
  } catch (error) {
    next(error);
  }
});

// POST /api/customers
router.post("/", async (req, res, next) => {
  try {
    const data = parseCustomer(req.body || {}, true);
    const customer = await localWrite({
      operation: "INSERT",
      entity: "Customer",
      write: (tx) => tx.customer.create({ data: /** @type {any} */ (data) }),
      payload: (c) => flat(c),
    });
    res.status(201).json({ status: "success", data: customer });
  } catch (error) {
    next(translateUnique(error));
  }
});

// PUT /api/customers/:id
router.put("/:id", async (req, res, next) => {
  try {
    const data = parseCustomer(req.body || {}, false);
    const customer = await localWrite({
      operation: "UPDATE",
      entity: "Customer",
      write: (tx) => tx.customer.update({ where: { id: String(req.params.id) }, data }),
      payload: (c) => flat(c),
    });
    res.json({ status: "success", data: customer });
  } catch (error) {
    next(translateUnique(error));
  }
});

// DELETE /api/customers/:id
router.delete("/:id", requireRole("MANAGER"), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await localWrite({
      operation: "DELETE",
      entity: "Customer",
      write: async (tx) => {
        const count = await tx.sale.count({ where: { customerId: id } });
        if (count > 0) throw createHttpError("This customer has sales on record and can't be deleted", 409);
        return tx.customer.delete({ where: { id } });
      },
    });
    res.json({ status: "success", message: "Customer deleted" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
