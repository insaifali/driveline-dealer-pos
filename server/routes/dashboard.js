/**
 * Dashboard Routes (MANAGER+)
 *   GET /api/dashboard/overview — all numbers for the dashboard screen
 */
/** @type {import("express")} */
const express = require("express");
const router = express.Router();
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("../db");
const { getCachedInsight } = require("../services/llmInsight");
const {
  AGING_STOCK_DAYS,
  toNumber,
  money,
  startOfDay,
  endOfDay,
  toDateKey,
} = require("../services/constants");

const DAY_MS = 86400000;

/**
 * Gross profit on the vehicle itself: price − discount − cost.
 * Add-ons are treated as pass-through (registration, insurance …) and a
 * trade-in is an asset swap, so neither changes the vehicle margin.
 * @param {any} sale
 */
function grossProfit(sale) {
  return (
    toNumber(sale.vehiclePriceLKR) -
    toNumber(sale.discountLKR) -
    toNumber(sale.vehicle?.costPriceLKR)
  );
}

/**
 * Build all dashboard figures. Exported so the AI insight route can reuse it.
 */
async function buildOverview() {
  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonthsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const weekStart = startOfDay(new Date(now.getTime() - 6 * DAY_MS));

  // Every non-cancelled sale in the last six months — small enough for a
  // dealership to aggregate in memory, and keeps the maths in one place.
  const sales = await prisma.sale.findMany({
    where: { status: { not: "CANCELLED" }, createdAt: { gte: sixMonthsStart, lte: todayEnd } },
    include: {
      vehicle: { select: { make: true, model: true, costPriceLKR: true } },
      payment: { select: { method: true, status: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const monthSales = sales.filter((s) => s.createdAt >= monthStart);
  const todaySales = sales.filter((s) => s.createdAt >= todayStart);

  const summary = {
    todayUnits: todaySales.length,
    todayValueLKR: money(todaySales.reduce((t, s) => t + toNumber(s.totalLKR), 0)),
    monthUnits: monthSales.length,
    monthValueLKR: money(monthSales.reduce((t, s) => t + toNumber(s.totalLKR), 0)),
    monthGrossProfitLKR: money(monthSales.reduce((t, s) => t + grossProfit(s), 0)),
    monthCollectedLKR: money(
      monthSales
        .filter((s) => s.payment?.status === "COMPLETED")
        .reduce((t, s) => t + toNumber(s.totalLKR), 0),
    ),
  };

  // Daily trend — last 7 days (local dates)
  const byDay = new Map();
  for (const s of sales) {
    if (s.createdAt < weekStart) continue;
    const key = toDateKey(s.createdAt);
    const cur = byDay.get(key) || { value: 0, units: 0 };
    cur.value += toNumber(s.totalLKR);
    cur.units += 1;
    byDay.set(key, cur);
  }
  const dailyTrend = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    const key = toDateKey(d);
    const cur = byDay.get(key) || { value: 0, units: 0 };
    dailyTrend.push({
      date: key,
      label: new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(d),
      valueLKR: money(cur.value),
      units: cur.units,
    });
  }

  // Monthly trend — last 6 months
  const monthlyTrend = [];
  for (let i = 0; i < 6; i += 1) {
    const start = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - 4 + i, 1);
    const inMonth = sales.filter((s) => s.createdAt >= start && s.createdAt < end);
    monthlyTrend.push({
      month: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
      label: new Intl.DateTimeFormat("en-US", { month: "short" }).format(start),
      units: inMonth.length,
      valueLKR: money(inMonth.reduce((t, s) => t + toNumber(s.totalLKR), 0)),
    });
  }

  // Payment mix — this month
  /** @type {Map<string, { method: string, count: number, valueLKR: number }>} */
  const mix = new Map();
  for (const s of monthSales) {
    const method = s.payment?.method || "UNKNOWN";
    const cur = mix.get(method) || { method, count: 0, valueLKR: 0 };
    cur.count += 1;
    cur.valueLKR += toNumber(s.totalLKR);
    mix.set(method, cur);
  }
  const mixTotal = Array.from(mix.values()).reduce((t, m) => t + m.valueLKR, 0);
  const paymentMix = Array.from(mix.values())
    .map((m) => ({
      ...m,
      valueLKR: money(m.valueLKR),
      percentage: mixTotal ? Math.round((m.valueLKR / mixTotal) * 100) : 0,
    }))
    .sort((a, b) => b.valueLKR - a.valueLKR);

  // Best-selling models — last 6 months
  /** @type {Map<string, { name: string, units: number }>} */
  const models = new Map();
  for (const s of sales) {
    const name = `${s.vehicle.make} ${s.vehicle.model}`;
    const cur = models.get(name) || { name, units: 0 };
    cur.units += 1;
    models.set(name, cur);
  }
  const topModels = Array.from(models.values()).sort((a, b) => b.units - a.units).slice(0, 5);

  // Stock position
  const inStock = await prisma.vehicle.findMany({
    where: { status: { in: ["AVAILABLE", "RESERVED"] } },
    select: {
      id: true, stockNo: true, make: true, model: true, year: true,
      status: true, priceLKR: true, costPriceLKR: true, createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });
  const stock = {
    available: inStock.filter((v) => v.status === "AVAILABLE").length,
    reserved: inStock.filter((v) => v.status === "RESERVED").length,
    valueLKR: money(inStock.reduce((t, v) => t + toNumber(v.priceLKR), 0)),
    costLKR: money(inStock.reduce((t, v) => t + toNumber(v.costPriceLKR), 0)),
  };
  const agingStock = inStock
    .map((v) => ({
      id: v.id,
      stockNo: v.stockNo,
      name: `${v.year} ${v.make} ${v.model}`,
      status: v.status,
      priceLKR: toNumber(v.priceLKR),
      daysInStock: Math.floor((now.getTime() - v.createdAt.getTime()) / DAY_MS),
    }))
    .filter((v) => v.daysInStock >= AGING_STOCK_DAYS)
    .slice(0, 6);

  // Payments still waiting to be received
  const pending = await prisma.sale.findMany({
    where: { status: "PENDING" },
    include: {
      payment: true,
      customer: { select: { name: true } },
      vehicle: { select: { make: true, model: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const pendingPayments = {
    count: pending.length,
    valueLKR: money(pending.reduce((t, s) => t + toNumber(s.totalLKR), 0)),
    items: pending.slice(0, 6).map((s) => ({
      id: s.id,
      invoiceNo: s.invoiceNo,
      customer: s.customer.name,
      vehicle: `${s.vehicle.make} ${s.vehicle.model}`,
      method: s.payment?.method,
      financeCompany: s.payment?.financeCompany,
      amountLKR: toNumber(s.totalLKR),
      daysWaiting: Math.floor((now.getTime() - s.createdAt.getTime()) / DAY_MS),
    })),
  };

  const recent = await prisma.sale.findMany({
    orderBy: { createdAt: "desc" },
    take: 6,
    include: {
      customer: { select: { name: true } },
      vehicle: { select: { make: true, model: true, year: true } },
      payment: { select: { method: true } },
    },
  });
  const recentSales = recent.map((s) => ({
    id: s.id,
    invoiceNo: s.invoiceNo,
    createdAt: s.createdAt,
    customer: s.customer.name,
    vehicle: `${s.vehicle.year} ${s.vehicle.make} ${s.vehicle.model}`,
    method: s.payment?.method || null,
    totalLKR: toNumber(s.totalLKR),
    status: s.status,
  }));

  return {
    summary,
    stock,
    dailyTrend,
    monthlyTrend,
    paymentMix,
    topModels,
    agingStock,
    agingDays: AGING_STOCK_DAYS,
    pendingPayments,
    recentSales,
  };
}

router.get("/overview", async (_req, res, next) => {
  try {
    const overview = await buildOverview();
    const insight = await getCachedInsight();
    res.json({
      status: "success",
      data: {
        ...overview,
        aiInsight: insight,
        aiApiKeyConfigured: !!process.env.ANTHROPIC_API_KEY,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
module.exports.buildOverview = buildOverview;
