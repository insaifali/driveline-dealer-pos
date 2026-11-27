/**
 * AI insight routes (MANAGER+)
 *   POST /api/insights/refresh — generate a fresh AI summary of the dashboard
 */
/** @type {import("express")} */
const express = require("express");
const router = express.Router();
const { buildOverview } = require("./dashboard");
const { generateInsight } = require("../services/llmInsight");

const MIN_INTERVAL_MS = 60_000;
let lastForcedAt = 0;

router.post("/refresh", async (_req, res, next) => {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      res.status(400).json({
        status: "error",
        message: "Add ANTHROPIC_API_KEY to your .env file and restart the server to use AI insights.",
      });
      return;
    }
    const wait = MIN_INTERVAL_MS - (Date.now() - lastForcedAt);
    if (wait > 0) {
      res.status(429).json({
        status: "error",
        message: `Please wait ${Math.ceil(wait / 1000)} seconds before refreshing again.`,
      });
      return;
    }
    lastForcedAt = Date.now();
    const overview = await buildOverview();
    const insight = await generateInsight(overview, { force: true });
    res.json({ status: "success", data: insight });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
