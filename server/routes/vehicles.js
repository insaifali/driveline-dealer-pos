/**
 * Vehicle stock routes
 *   GET    /api/vehicles            list + filters (search, status, categoryId, condition)
 *   GET    /api/vehicles/summary    stock counts and value
 *   GET    /api/vehicles/:id        one vehicle with history
 *   POST   /api/vehicles            add vehicle          (MANAGER)
 *   PUT    /api/vehicles/:id        edit vehicle         (MANAGER)
 *   PATCH  /api/vehicles/:id/status reserve / release    (any signed-in user)
 *   DELETE /api/vehicles/:id        delete (never sold)  (MANAGER)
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
  VEHICLE_STATUSES,
  CONDITIONS,
  FUEL_TYPES,
  TRANSMISSIONS,
  AGING_STOCK_DAYS,
  createHttpError,
  toNumber,
  cleanString,
  getQueryString,
  getQueryInt,
} = require("../services/constants");

/**
 * @param {Record<string, unknown>} q
 */
function buildWhere(q) {
  /** @type {any[]} */
  const and = [];
  const search = cleanString(getQueryString(q.search));
  if (search) {
    // SQLite LIKE (used by `contains`) is case-insensitive for ASCII.
    and.push({
      OR: [
        { make: { contains: search } },
        { model: { contains: search } },
        { variant: { contains: search } },
        { stockNo: { contains: search } },
        { chassisNo: { contains: search } },
        { regNo: { contains: search } },
        { color: { contains: search } },
      ],
    });
  }
  const status = getQueryString(q.status);
  if (status === "IN_STOCK") and.push({ status: { in: ["AVAILABLE", "RESERVED"] } });
  else if (status && VEHICLE_STATUSES.includes(status)) and.push({ status });
  const categoryId = getQueryString(q.categoryId);
  if (categoryId) and.push({ categoryId });
  const condition = getQueryString(q.condition);
  if (condition && CONDITIONS.includes(condition)) and.push({ condition });
  return and.length ? { AND: and } : {};
}

/**
 * Validate + normalise the vehicle form.
 * @param {any} body
 * @param {boolean} isCreate
 */
function parseVehicle(body, isCreate) {
  /** @type {Record<string, any>} */
  const data = {};
  const has = (/** @type {string} */ k) => Object.prototype.hasOwnProperty.call(body, k);

  for (const key of ["make", "model", "chassisNo"]) {
    if (isCreate || has(key)) {
      const v = cleanString(body[key]);
      if (!v) throw createHttpError(`${key === "chassisNo" ? "Chassis number" : key[0].toUpperCase() + key.slice(1)} is required`, 400);
      data[key] = key === "chassisNo" ? v.toUpperCase() : v;
    }
  }
  for (const key of ["variant", "color", "engineNo", "notes"]) {
    if (has(key)) data[key] = cleanString(body[key]);
  }
  if (has("regNo")) data.regNo = cleanString(body.regNo)?.toUpperCase() || null;
  if (has("stockNo")) {
    const s = cleanString(body.stockNo);
    if (s) data.stockNo = s.toUpperCase();
  }

  if (isCreate || has("year")) {
    const year = parseInt(body.year, 10);
    const max = new Date().getFullYear() + 1;
    if (!Number.isInteger(year) || year < 1950 || year > max) {
      throw createHttpError(`Year must be between 1950 and ${max}`, 400);
    }
    data.year = year;
  }
  if (has("mileageKm")) {
    const km = parseInt(body.mileageKm || 0, 10);
    if (!Number.isInteger(km) || km < 0) throw createHttpError("Mileage must be zero or more", 400);
    data.mileageKm = km;
  }
  if (isCreate || has("priceLKR")) {
    const price = toNumber(body.priceLKR);
    if (!(price > 0)) throw createHttpError("Selling price must be above 0", 400);
    data.priceLKR = price;
  }
  if (has("costPriceLKR")) {
    const cost = toNumber(body.costPriceLKR);
    if (cost < 0) throw createHttpError("Cost price must be zero or more", 400);
    data.costPriceLKR = cost;
  }
  /** @type {Array<[string, readonly string[]]>} */
  const enums = [
    ["fuelType", FUEL_TYPES],
    ["transmission", TRANSMISSIONS],
    ["condition", CONDITIONS],
  ];
  for (const [key, allowed] of enums) {
    if (has(key) && body[key] !== undefined && body[key] !== "") {
      if (!allowed.includes(body[key])) throw createHttpError(`Invalid ${key}`, 400);
      data[key] = body[key];
    }
  }
  if (isCreate || has("categoryId")) {
    if (!body.categoryId) throw createHttpError("Choose a vehicle type", 400);
    data.categoryId = body.categoryId;
  }
  return data;
}

/**
 * Cost price and margin are for managers only — strip them for sales staff.
 * @param {any} vehicle
 * @param {any} req
 */
function forRole(vehicle, req) {
  if (!vehicle || req.user?.role !== "SALES") return vehicle;
  const { costPriceLKR: _hidden, ...rest } = vehicle;
  return rest;
}

/** @param {any} tx */
async function nextStockNo(tx) {
  const rows = await tx.vehicle.findMany({
    where: { stockNo: { startsWith: "STK-" } },
    select: { stockNo: true },
  });
  const max = rows.reduce((m, /** @type {any} */ r) => {
    const n = parseInt(r.stockNo.slice(4), 10);
    return Number.isNaN(n) ? m : Math.max(m, n);
  }, 0);
  return `STK-${String(max + 1).padStart(4, "0")}`;
}

/** Friendly message for duplicate chassis / reg / stock numbers. @param {any} err */
function translateUnique(err) {
  if (err?.code === "P2002") {
    const target = String(err?.meta?.target || "");
    if (target.includes("chassisNo")) return createHttpError("Another vehicle already has this chassis number", 409);
    if (target.includes("regNo")) return createHttpError("Another vehicle already has this registration number", 409);
    if (target.includes("stockNo")) return createHttpError("Another vehicle already has this stock number", 409);
  }
  return err;
}

// GET /api/vehicles
router.get("/", async (req, res, next) => {
  try {
    const skip = getQueryInt(req.query.skip, 0);
    const take = Math.min(getQueryInt(req.query.take, 200), 500);
    const where = buildWhere(req.query);
    const [vehicles, total] = await Promise.all([
      prisma.vehicle.findMany({
        where,
        skip,
        take,
        include: { category: true },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      }),
      prisma.vehicle.count({ where }),
    ]);
    res.json({ status: "success", data: vehicles.map((v) => forRole(v, req)), pagination: { skip, take, total } });
  } catch (error) {
    next(error);
  }
});

// GET /api/vehicles/summary
router.get("/summary", async (req, res, next) => {
  try {
    const inStock = await prisma.vehicle.findMany({
      where: { status: { in: ["AVAILABLE", "RESERVED"] } },
      select: { status: true, priceLKR: true, costPriceLKR: true, createdAt: true },
    });
    const agingCutoff = Date.now() - AGING_STOCK_DAYS * 86400000;
    res.json({
      status: "success",
      data: {
        inStock: inStock.length,
        available: inStock.filter((v) => v.status === "AVAILABLE").length,
        reserved: inStock.filter((v) => v.status === "RESERVED").length,
        sold: await prisma.vehicle.count({ where: { status: "SOLD" } }),
        stockValueLKR: inStock.reduce((s, v) => s + toNumber(v.priceLKR), 0),
        ...(req.user?.role !== "SALES" && {
          stockCostLKR: inStock.reduce((s, v) => s + toNumber(v.costPriceLKR), 0),
        }),
        aging: inStock.filter((v) => v.createdAt.getTime() < agingCutoff).length,
        agingDays: AGING_STOCK_DAYS,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/vehicles/:id
router.get("/:id", async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: String(req.params.id) },
      include: {
        category: true,
        logs: { orderBy: { loggedAt: "desc" }, take: 30 },
        sales: {
          orderBy: { createdAt: "desc" },
          select: { id: true, invoiceNo: true, status: true, totalLKR: true, createdAt: true, customer: { select: { name: true } } },
        },
      },
    });
    if (!vehicle) throw createHttpError("Vehicle not found", 404);
    res.json({ status: "success", data: forRole(vehicle, req) });
  } catch (error) {
    next(error);
  }
});

// POST /api/vehicles
router.post("/", requireRole("MANAGER"), async (req, res, next) => {
  try {
    const data = parseVehicle(req.body || {}, true);
    const vehicle = await localWrite({
      operation: "INSERT",
      entity: "Vehicle",
      write: async (tx) => {
        const category = await tx.category.findUnique({ where: { id: data.categoryId } });
        if (!category) throw createHttpError("Vehicle type not found", 400);
        if (!data.stockNo) data.stockNo = await nextStockNo(tx);
        const created = await tx.vehicle.create({
          data: /** @type {any} */ ({ ...data, status: "AVAILABLE" }),
          include: { category: true },
        });
        await tx.vehicleLog.create({
          data: { vehicleId: created.id, action: "ADDED", note: `Added to stock at LKR ${toNumber(created.priceLKR).toLocaleString("en-LK")}` },
        });
        return created;
      },
      payload: (v) => flat(v),
    });
    res.status(201).json({ status: "success", data: vehicle });
  } catch (error) {
    next(translateUnique(error));
  }
});

// PUT /api/vehicles/:id
router.put("/:id", requireRole("MANAGER"), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = parseVehicle(req.body || {}, false);
    const vehicle = await localWrite({
      operation: "UPDATE",
      entity: "Vehicle",
      write: async (tx) => {
        const current = await tx.vehicle.findUnique({ where: { id } });
        if (!current) throw createHttpError("Vehicle not found", 404);
        if (current.status === "SOLD" && data.priceLKR !== undefined && toNumber(current.priceLKR) !== data.priceLKR) {
          throw createHttpError("A sold vehicle's price can't be changed — the invoice is already issued", 409);
        }
        const updated = await tx.vehicle.update({ where: { id }, data, include: { category: true } });
        if (data.priceLKR !== undefined && toNumber(current.priceLKR) !== data.priceLKR) {
          await tx.vehicleLog.create({
            data: {
              vehicleId: id,
              action: "PRICE_CHANGE",
              note: `LKR ${toNumber(current.priceLKR).toLocaleString("en-LK")} → LKR ${data.priceLKR.toLocaleString("en-LK")}`,
            },
          });
        }
        return updated;
      },
      payload: (v) => flat(v),
    });
    res.json({ status: "success", data: vehicle });
  } catch (error) {
    next(translateUnique(error));
  }
});

// PATCH /api/vehicles/:id/status  { status: "AVAILABLE" | "RESERVED", note? }
router.patch("/:id/status", async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { status } = req.body || {};
    if (!["AVAILABLE", "RESERVED"].includes(status)) {
      throw createHttpError("Status can only be set to available or reserved here", 400);
    }
    const note = cleanString(req.body?.note);
    const vehicle = await localWrite({
      operation: "UPDATE",
      entity: "Vehicle",
      write: async (tx) => {
        const current = await tx.vehicle.findUnique({ where: { id } });
        if (!current) throw createHttpError("Vehicle not found", 404);
        if (current.status === "SOLD") {
          throw createHttpError("This vehicle is sold. Cancel the sale to put it back in stock.", 409);
        }
        if (current.status === status) return tx.vehicle.findUnique({ where: { id }, include: { category: true } });
        await tx.vehicleLog.create({
          data: {
            vehicleId: id,
            action: status === "RESERVED" ? "RESERVED" : "RELEASED",
            note: note || `${req.user?.name || "User"} marked it ${status.toLowerCase()}`,
          },
        });
        return tx.vehicle.update({ where: { id }, data: { status }, include: { category: true } });
      },
      payload: (v) => flat(v),
    });
    res.json({ status: "success", data: forRole(vehicle, req) });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/vehicles/:id
router.delete("/:id", requireRole("MANAGER"), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await localWrite({
      operation: "DELETE",
      entity: "Vehicle",
      write: async (tx) => {
        const saleCount = await tx.sale.count({ where: { vehicleId: id } });
        if (saleCount > 0) {
          throw createHttpError("This vehicle has sales on record and can't be deleted", 409);
        }
        await tx.vehicleLog.deleteMany({ where: { vehicleId: id } });
        return tx.vehicle.delete({ where: { id } });
      },
    });
    res.json({ status: "success", message: "Vehicle deleted" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
