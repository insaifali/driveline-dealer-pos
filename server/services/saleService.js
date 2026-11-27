/**
 * Sale Service — everything that changes money or vehicle status lives here.
 * Routes only validate the request shape and call these functions.
 *
 *   createSale()     one atomic transaction: customer → vehicle SOLD → sale
 *                    + add-ons + payment. If any step fails nothing is saved.
 *   settlePayment()  manager confirms a pending bank transfer / cheque /
 *                    leasing payment has been received.
 *   cancelSale()     manager voids a sale; the vehicle goes back on sale.
 */
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("../db");
const { localWrite } = require("./syncEngine");
const { calculateDeal } = require("./dealCalculator");
const { createHttpError, cleanString } = require("./constants");

/**
 * Strip nested relation objects so outbox payloads are flat table rows.
 * @param {any} row
 */
function flat(row) {
  if (!row || typeof row !== "object") return row;
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v instanceof Date || typeof v !== "object") {
      out[k] = v;
    } else if ("toNumber" in v) {
      out[k] = v.toString(); // Prisma Decimal
    }
  }
  return out;
}

/**
 * Next invoice number for this year: INV-2026-00001, INV-2026-00002 …
 * @param {any} tx
 */
async function nextInvoiceNo(tx) {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const last = await tx.sale.findFirst({
    where: { invoiceNo: { startsWith: prefix } },
    orderBy: { invoiceNo: "desc" },
    select: { invoiceNo: true },
  });
  const lastNumber = last ? parseInt(last.invoiceNo.slice(prefix.length), 10) : 0;
  return `${prefix}${String((lastNumber || 0) + 1).padStart(5, "0")}`;
}

/**
 * Find an existing customer by id, or create one from the given details.
 * Re-uses an existing customer when the NIC already exists.
 * @param {any} tx
 * @param {{ id?: string, name?: string, nic?: string, phone?: string, email?: string, address?: string }} input
 * @returns {Promise<{ customer: any, created: boolean }>}
 */
async function resolveCustomer(tx, input) {
  if (!input) throw createHttpError("Select or add a customer", 400);

  if (input.id) {
    const existing = await tx.customer.findUnique({ where: { id: input.id } });
    if (!existing) throw createHttpError("Customer not found", 404);
    return { customer: existing, created: false };
  }

  const name = cleanString(input.name);
  const phone = cleanString(input.phone);
  const nic = cleanString(input.nic)?.toUpperCase() || null;
  if (!name || !phone) {
    throw createHttpError("Customer name and phone number are required", 400);
  }

  if (nic) {
    const byNic = await tx.customer.findUnique({ where: { nic } });
    if (byNic) return { customer: byNic, created: false };
  }

  const customer = await tx.customer.create({
    data: {
      name,
      phone,
      nic,
      email: cleanString(input.email),
      address: cleanString(input.address),
    },
  });
  return { customer, created: true };
}

const SALE_INCLUDE = {
  vehicle: { include: { category: true } },
  customer: true,
  user: { select: { id: true, name: true, role: true } },
  items: true,
  payment: true,
};

/**
 * @param {{ vehicleId: string, customer: any, addOns?: any[], discountLKR?: any,
 *           tradeInLKR?: any, tradeInDetails?: string, notes?: string, payment: any }} body
 * @param {{ id: string, role: string }} user
 */
async function createSale(body, user) {
  if (!body?.vehicleId) throw createHttpError("Select a vehicle to sell", 400);

  const attempt = () =>
    localWrite({
      operation: "INSERT",
      entity: "Sale",
      write: async (tx) => {
        const vehicle = await tx.vehicle.findUnique({ where: { id: body.vehicleId } });
        if (!vehicle) throw createHttpError("Vehicle not found", 404);
        if (vehicle.status === "SOLD") {
          throw createHttpError(`${vehicle.make} ${vehicle.model} (${vehicle.stockNo}) is already sold`, 409);
        }

        // All pricing is recomputed here from the vehicle's stored price.
        const deal = calculateDeal(body, vehicle, user.role);
        const { customer, created } = await resolveCustomer(tx, body.customer);

        // Conditional update guards against two people selling the same
        // vehicle at the same moment: only one update can match.
        const claimed = await tx.vehicle.updateMany({
          where: { id: vehicle.id, status: { in: ["AVAILABLE", "RESERVED"] } },
          data: { status: "SOLD" },
        });
        if (claimed.count === 0) {
          throw createHttpError("This vehicle was just sold by someone else", 409);
        }

        const invoiceNo = await nextInvoiceNo(tx);
        const sale = await tx.sale.create({
          data: {
            invoiceNo,
            vehicleId: vehicle.id,
            customerId: customer.id,
            userId: user.id,
            vehiclePriceLKR: deal.vehiclePriceLKR,
            addOnsLKR: deal.addOnsLKR,
            discountLKR: deal.discountLKR,
            tradeInLKR: deal.tradeInLKR,
            tradeInDetails: deal.tradeInDetails,
            totalLKR: deal.totalLKR,
            status: deal.saleStatus,
            notes: cleanString(body.notes),
            items: { create: deal.addOns },
            payment: {
              create: {
                ...deal.payment,
                ...(deal.payment.status === "COMPLETED" && { settledAt: new Date() }),
              },
            },
          },
          include: SALE_INCLUDE,
        });

        await tx.vehicleLog.create({
          data: {
            vehicleId: vehicle.id,
            action: "SOLD",
            note: `${invoiceNo} to ${customer.name}`,
          },
        });

        return { sale, customerCreated: created };
      },
      getEntityId: (r) => r.sale.id,
      payload: (r) => flat(r.sale),
      related: (r) => [
        ...(r.customerCreated
          ? [{ entity: "Customer", entityId: r.sale.customer.id, operation: /** @type {const} */ ("INSERT"), payload: flat(r.sale.customer) }]
          : []),
        { entity: "Vehicle", entityId: r.sale.vehicleId, operation: "UPDATE", payload: { status: "SOLD" } },
        { entity: "Payment", entityId: r.sale.payment.id, operation: "INSERT", payload: flat(r.sale.payment) },
        ...r.sale.items.map((/** @type {any} */ it) => ({
          entity: "SaleItem",
          entityId: it.id,
          operation: /** @type {const} */ ("INSERT"),
          payload: flat(it),
        })),
      ],
    });

  try {
    return (await attempt()).sale;
  } catch (error) {
    // Two terminals generated the same invoice number at the same time —
    // the unique index rejected one; retry once with the next number.
    const err = /** @type {any} */ (error);
    if (err?.code === "P2002" && String(err?.meta?.target || "").includes("invoiceNo")) {
      return (await attempt()).sale;
    }
    throw error;
  }
}

/**
 * Mark a pending payment as received (bank transfer arrived, cheque cleared,
 * leasing company released funds).
 * @param {string} saleId
 * @param {{ reference?: string }} body
 */
async function settlePayment(saleId, body = {}) {
  return localWrite({
    operation: "UPDATE",
    entity: "Sale",
    write: async (tx) => {
      const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { payment: true } });
      if (!sale || !sale.payment) throw createHttpError("Sale not found", 404);
      if (sale.status === "CANCELLED") throw createHttpError("This sale was cancelled", 409);
      if (sale.payment.status === "COMPLETED") {
        throw createHttpError("Payment is already marked as received", 409);
      }
      const reference = cleanString(body.reference);
      await tx.payment.update({
        where: { id: sale.payment.id },
        data: {
          status: "COMPLETED",
          settledAt: new Date(),
          ...(reference && { reference }),
        },
      });
      return tx.sale.update({
        where: { id: sale.id },
        data: { status: "COMPLETED" },
        include: SALE_INCLUDE,
      });
    },
    payload: (s) => flat(s),
    related: (s) => [
      { entity: "Payment", entityId: s.payment.id, operation: "UPDATE", payload: flat(s.payment) },
    ],
  });
}

/**
 * Void a sale and put the vehicle back on sale.
 * @param {string} saleId
 * @param {{ reason?: string }} body
 * @param {{ id: string }} user
 */
async function cancelSale(saleId, body, user) {
  const reason = cleanString(body?.reason);
  if (!reason) throw createHttpError("Give a reason for cancelling the sale", 400);

  return localWrite({
    operation: "UPDATE",
    entity: "Sale",
    write: async (tx) => {
      const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { payment: true } });
      if (!sale) throw createHttpError("Sale not found", 404);
      if (sale.status === "CANCELLED") throw createHttpError("Sale is already cancelled", 409);

      if (sale.payment) {
        await tx.payment.update({
          where: { id: sale.payment.id },
          data: { status: "CANCELLED" },
        });
      }
      await tx.vehicle.update({ where: { id: sale.vehicleId }, data: { status: "AVAILABLE" } });
      await tx.vehicleLog.create({
        data: {
          vehicleId: sale.vehicleId,
          action: "SALE_CANCELLED",
          note: `${sale.invoiceNo}: ${reason}`,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "SALE_CANCELLED",
          metadata: JSON.stringify({ saleId: sale.id, invoiceNo: sale.invoiceNo, reason }),
        },
      });
      const note = sale.notes ? `${sale.notes}\nCancelled: ${reason}` : `Cancelled: ${reason}`;
      return tx.sale.update({
        where: { id: sale.id },
        data: { status: "CANCELLED", cancelledAt: new Date(), notes: note },
        include: SALE_INCLUDE,
      });
    },
    payload: (s) => flat(s),
    related: (s) => [
      { entity: "Vehicle", entityId: s.vehicleId, operation: "UPDATE", payload: { status: "AVAILABLE" } },
      ...(s.payment
        ? [{ entity: "Payment", entityId: s.payment.id, operation: /** @type {const} */ ("UPDATE"), payload: flat(s.payment) }]
        : []),
    ],
  });
}

/** @param {string} id */
async function getSale(id) {
  const sale = await prisma.sale.findUnique({ where: { id }, include: SALE_INCLUDE });
  if (!sale) throw createHttpError("Sale not found", 404);
  return sale;
}

/**
 * Sales staff don't see the vehicle's cost price.
 * @param {any} sale
 * @param {string | undefined} role
 */
function saleForRole(sale, role) {
  if (!sale?.vehicle || role !== "SALES") return sale;
  const { costPriceLKR: _hidden, ...vehicle } = sale.vehicle;
  return { ...sale, vehicle };
}

module.exports = { saleForRole, createSale, settlePayment, cancelSale, getSale, flat, SALE_INCLUDE };
