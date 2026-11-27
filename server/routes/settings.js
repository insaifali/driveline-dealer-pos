/**
 * Dealership profile (shown on invoices and receipts)
 *   GET /api/settings   any signed-in user
 *   PUT /api/settings   ADMIN only
 */
/** @type {import("express")} */
const express = require("express");
const router = express.Router();
const { requireRole } = require("../middleware/auth");
const { getDealerProfile, saveDealerProfile } = require("../services/dealerProfile");

router.get("/", async (_req, res, next) => {
  try {
    res.json({ status: "success", data: await getDealerProfile() });
  } catch (error) {
    next(error);
  }
});

router.put("/", requireRole("ADMIN"), async (req, res, next) => {
  try {
    res.json({ status: "success", data: await saveDealerProfile(req.body || {}) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
