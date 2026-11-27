/**
 * Dealership profile stored in the Setting table (key/value).
 */
/** @type {import("@prisma/client").PrismaClient} */
const prisma = require("../db");
const { createHttpError, cleanString } = require("./constants");

const DEFAULT_PROFILE = Object.freeze({
  dealerName: "DriveLine Motors",
  address: "No. 120, Galle Road, Colombo 03",
  phone: "011 234 5678",
  email: "sales@driveline.lk",
  businessRegNo: "",
  invoiceFooter: "Thank you for choosing us. Drive safely!",
});

const KEYS = Object.keys(DEFAULT_PROFILE);

async function getDealerProfile() {
  const rows = await prisma.setting.findMany({ where: { key: { in: KEYS } } });
  /** @type {Record<string, string>} */
  const profile = { ...DEFAULT_PROFILE };
  for (const row of rows) profile[row.key] = row.value;
  return profile;
}

/** @param {Record<string, unknown>} body */
async function saveDealerProfile(body) {
  const name = cleanString(body.dealerName);
  if (!name) throw createHttpError("Dealership name is required", 400);
  await prisma.$transaction(
    KEYS.filter((k) => Object.prototype.hasOwnProperty.call(body, k)).map((key) => {
      const value = cleanString(body[key]) || "";
      return prisma.setting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      });
    }),
  );
  return getDealerProfile();
}

module.exports = { getDealerProfile, saveDealerProfile, DEFAULT_PROFILE };
