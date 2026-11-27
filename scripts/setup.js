/**
 * One-command first-time setup:  npm run setup
 *
 *   1. creates .env from .env.example (with a random JWT secret) if missing
 *   2. generates the Prisma database client
 *   3. creates the SQLite database (prisma/pos.db) from schema.prisma
 *   4. loads demo data (users, vehicles, customers, a few sales)
 *
 * Safe to run again — it never overwrites an existing .env, and the demo
 * data step only adds what is missing.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const root = path.join(__dirname, "..");
const envPath = path.join(root, ".env");
const examplePath = path.join(root, ".env.example");

function step(title, command) {
  console.log(`\n▶ ${title}`);
  execSync(command, { cwd: root, stdio: "inherit" });
}

if (!fs.existsSync(envPath)) {
  const example = fs.readFileSync(examplePath, "utf8");
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(envPath, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
  console.log("✔ Created .env (with a random JWT_SECRET)");
} else {
  console.log("✔ .env already exists — leaving it as it is");
}

try {
  step("Generating the database client", "npx prisma generate");
  step("Creating the database tables", "npx prisma db push");
  step("Adding demo data", "node prisma/seed.js");
  console.log("\n✅ Setup finished. Start the app with:  npm run dev");
  console.log("   Then open http://localhost:5173 and sign in as admin@dealer.lk / admin123\n");
} catch {
  console.error("\n❌ Setup stopped because a step failed (see the message above).");
  console.error("   Common fix: delete prisma/pos.db and run  npm run setup  again.\n");
  process.exit(1);
}
