/**
 * AI Insight Service (optional)
 *
 * Turns the dashboard numbers into 2-3 plain-English suggestions for the
 * sales manager, using the Claude API. Needs ANTHROPIC_API_KEY in .env —
 * without it the rest of the system works normally and the dashboard simply
 * shows how to switch it on.
 *
 * Cost control:
 *   - same numbers as last time  → reuse the cached text (no API call)
 *   - cached text younger than AI_INSIGHT_MAX_AGE_HOURS → reuse it
 *   - API down / offline → reuse the last cached text
 */
const crypto = require("crypto");
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("../db");

const MODEL = process.env.AI_INSIGHT_MODEL || "claude-sonnet-4-6";
const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";
const MAX_AGE_HOURS = Number(process.env.AI_INSIGHT_MAX_AGE_HOURS ?? 12);

/** @param {any} overview */
function buildFacts(overview) {
  const s = overview.summary;
  const lines = [
    `This month: ${s.monthUnits} vehicles sold, LKR ${Math.round(s.monthValueLKR).toLocaleString("en-LK")} sales value, LKR ${Math.round(s.monthGrossProfitLKR).toLocaleString("en-LK")} gross profit.`,
    `Stock: ${overview.stock.available} available, ${overview.stock.reserved} reserved.`,
    `Payments waiting: ${overview.pendingPayments.count} (LKR ${Math.round(overview.pendingPayments.valueLKR).toLocaleString("en-LK")}).`,
    `Best sellers (6 months): ${overview.topModels.map((m) => `${m.name} x${m.units}`).join(", ") || "none yet"}.`,
    `Vehicles in stock over ${overview.agingDays} days: ${overview.agingStock.map((v) => `${v.name} (${v.daysInStock} days)`).join(", ") || "none"}.`,
    `Monthly units, oldest first: ${overview.monthlyTrend.map((m) => `${m.label} ${m.units}`).join(", ")}.`,
  ];
  return lines.join("\n");
}

/** @param {string} facts */
function hash(facts) {
  return crypto.createHash("sha256").update(facts).digest("hex").slice(0, 16);
}

async function getActive() {
  return prisma.aIInsight.findFirst({ where: { stale: false }, orderBy: { generatedAt: "desc" } });
}

/** @param {any} row @param {boolean} fromCache */
function toResult(row, fromCache) {
  return row ? { narrative: row.narrative, generatedAt: row.generatedAt, fromCache } : null;
}

/** @param {string} facts */
async function callClaude(facts) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not set");
  const prompt = `You advise the sales manager of a vehicle dealership in Sri Lanka.
Here are the current figures:
${facts}

Write 3 short, practical suggestions the manager can act on this week.
Rules: one suggestion per line, each under 25 words, mention specific models or numbers where useful,
plain text only (no markdown, no bullets, no headings).`;

  const response = await fetch(ANTHROPIC_API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 300,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Claude API error ${response.status}: ${body.slice(0, 200)}`);
  }
  const data = await response.json();
  const text = data?.content?.[0]?.text;
  if (!text) throw new Error("Claude API returned an empty response");
  return text.trim();
}

async function getCachedInsight() {
  return toResult(await getActive(), true);
}

/**
 * @param {any} overview   result of buildOverview()
 * @param {{ force?: boolean }} [options]
 */
async function generateInsight(overview, options = {}) {
  const facts = buildFacts(overview);
  const inputHash = hash(facts);
  const cached = await getActive();

  if (!options.force && cached) {
    const ageHours = (Date.now() - new Date(cached.generatedAt).getTime()) / 3600000;
    if (cached.inputHash === inputHash || ageHours < MAX_AGE_HOURS) {
      return toResult(cached, true);
    }
  }
  if (!process.env.ANTHROPIC_API_KEY) return toResult(cached, true);

  try {
    const narrative = await callClaude(facts);
    const saved = await prisma.$transaction(async (tx) => {
      await tx.aIInsight.updateMany({ where: { stale: false }, data: { stale: true } });
      return tx.aIInsight.create({ data: { narrative, inputHash, modelUsed: MODEL } });
    });
    return toResult(saved, false);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[AIInsight] Generation failed, using cache:", message);
    return toResult(cached, true);
  }
}

module.exports = { getCachedInsight, generateInsight };
