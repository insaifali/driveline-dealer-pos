/**
 * Hardware Routes — optional thermal receipt printer.
 *   GET  /api/hardware/printer/status
 *   POST /api/hardware/print-receipt  { saleId }
 * Printer failures never affect a sale that is already saved.
 */
/** @type {import("express")} */
const express = require("express");
const router = express.Router();
const { printReceiptFromSale, getPrinterStatus } = require("../services/hardware/printerRegistry");
const { getSale } = require("../services/saleService");
const { getDealerProfile } = require("../services/dealerProfile");
const { createHttpError } = require("../services/constants");

router.get("/printer/status", (_req, res, next) => {
  try {
    res.json({ status: "success", data: getPrinterStatus() });
  } catch (error) {
    next(error);
  }
});

router.post("/print-receipt", async (req, res, next) => {
  try {
    const { saleId } = req.body || {};
    if (!saleId) throw createHttpError("saleId is required", 400);
    const sale = await getSale(String(saleId));
    const result = await printReceiptFromSale(sale, await getDealerProfile());
    res.json({ status: "success", data: result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
