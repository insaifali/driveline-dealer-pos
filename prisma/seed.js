/**
 * Demo data for first run: users, vehicle types, vehicles, customers and a
 * few past sales so the dashboard has something to show.
 * Safe to run more than once (upserts; demo sales only added to an empty DB).
 */
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();
const DAY = 86400000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);

// CHANGE THESE PASSWORDS in any real deployment.
const users = [
  { name: "Admin", email: "admin@dealer.lk", password: "admin123", role: "ADMIN" },
  { name: "Nimal Perera", email: "manager@dealer.lk", password: "manager123", role: "MANAGER" },
  { name: "Kasun Silva", email: "sales@dealer.lk", password: "sales123", role: "SALES" },
];

const categories = ["Car", "SUV", "Van", "Pickup", "Motorcycle", "Three-wheeler"];

// [stockNo, type, make, model, variant, year, color, chassisNo, engineNo, regNo,
//  km, fuel, gear, condition, cost, price, daysInStock]
const vehicles = [
  ["STK-0001", "Car", "Toyota", "Aqua", "G Grade", 2018, "Pearl white", "NHP10-6789012", "1NZ-A12345", "CBK-4521", 48000, "HYBRID", "AUTO", "RECONDITIONED", 7350000, 7950000, 12],
  ["STK-0002", "SUV", "Honda", "Vezel", "RS Sensing", 2019, "Crystal black", "RU3-1234567", "LEB-B22341", null, 32000, "HYBRID", "AUTO", "RECONDITIONED", 10900000, 11750000, 75],
  ["STK-0003", "Car", "Suzuki", "Wagon R", "FZ Stingray", 2020, "Silver", "MH55S-445566", "R06A-C33456", null, 21000, "HYBRID", "AUTO", "RECONDITIONED", 5600000, 6150000, 8],
  ["STK-0004", "Car", "Toyota", "Prius", "S Touring", 2017, "Dark blue", "ZVW50-8899001", "2ZR-D44567", "CAW-9087", 61000, "HYBRID", "AUTO", "USED", 8200000, 8850000, 94],
  ["STK-0005", "Car", "Nissan", "Leaf", "X", 2018, "Red", "ZE1-0098765", "EM57-E55678", null, 39000, "ELECTRIC", "AUTO", "RECONDITIONED", 6900000, 7400000, 30],
  ["STK-0006", "SUV", "Mitsubishi", "Montero Sport", "GLS", 2016, "Graphite", "KS3W-2233445", "4N15-F66789", "WP-KX-2210", 89000, "DIESEL", "AUTO", "USED", 15500000, 16900000, 41],
  ["STK-0007", "Pickup", "Toyota", "Hilux", "Revo 2.4", 2021, "Super white", "GUN125-778899", "2GD-G77890", null, 18000, "DIESEL", "MANUAL", "RECONDITIONED", 17800000, 19250000, 19],
  ["STK-0008", "Van", "Toyota", "HiAce KDH", "Super GL", 2015, "White", "KDH201-556677", "1KD-H88901", "PH-6543", 142000, "DIESEL", "MANUAL", "USED", 9800000, 10600000, 66],
  ["STK-0009", "Car", "Suzuki", "Alto", "VXR", 2025, "Fire red", "MA3FB41S-11223", "K10C-I99012", null, 0, "PETROL", "MANUAL", "BRAND_NEW", 4250000, 4650000, 5],
  ["STK-0010", "Three-wheeler", "Bajaj", "RE", "4-stroke", 2025, "Green", "MD2A14AZ-33445", "AZM-J10123", null, 0, "PETROL", "MANUAL", "BRAND_NEW", 1650000, 1850000, 3],
  ["STK-0011", "Motorcycle", "Honda", "Dio", "Deluxe", 2025, "Matte grey", "ME4JF-556600", "JF89E-K21234", null, 0, "PETROL", "AUTO", "BRAND_NEW", 690000, 765000, 22],
  ["STK-0012", "SUV", "Toyota", "Land Cruiser Prado", "TX-L", 2014, "Black", "TRJ150-990011", "2TR-L32345", "CAA-1188", 118000, "PETROL", "AUTO", "USED", 27500000, 29900000, 120],
  // Already sold (demo history)
  ["STK-0013", "Car", "Toyota", "Vitz", "F Safety", 2018, "White", "KSP130-112233", "1KR-M43456", "CAX-3344", 52000, "PETROL", "AUTO", "RECONDITIONED", 5300000, 5850000, 45],
  ["STK-0014", "Car", "Honda", "Fit", "GP5 Hybrid", 2017, "Blue", "GP5-3344556", "LEB-N54567", "CAQ-7781", 64000, "HYBRID", "AUTO", "USED", 5450000, 5950000, 50],
  ["STK-0015", "SUV", "Suzuki", "Vitara", "Brezza", 2022, "Orange", "MA3NYF-667788", "K15B-O65678", null, 12000, "PETROL", "AUTO", "RECONDITIONED", 9300000, 9990000, 60],
];

const customers = [
  { name: "Ruwan Jayasinghe", nic: "198512345678", phone: "077 123 4567", email: "ruwan.j@gmail.com", address: "45 Temple Road, Maharagama" },
  { name: "Fathima Rizwan", nic: "199076543210", phone: "071 765 4321", email: null, address: "12/3 Station Road, Wattala" },
  { name: "Chaminda Fernando", nic: "880123456V", phone: "076 555 0101", email: "chaminda.f@yahoo.com", address: "8 Lake Drive, Kurunegala" },
];

async function main() {
  for (const u of users) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role },
      create: { name: u.name, email: u.email, role: u.role, passwordHash },
    });
  }

  const categoryIds = {};
  for (const name of categories) {
    const existing = await prisma.category.findFirst({ where: { name } });
    categoryIds[name] = (existing || (await prisma.category.create({ data: { name } }))).id;
  }

  for (const row of vehicles) {
    const [stockNo, type, make, model, variant, year, color, chassisNo, engineNo, regNo,
      mileageKm, fuelType, transmission, condition, cost, price, days] = row;
    const data = {
      categoryId: categoryIds[type], make, model, variant, year, color, chassisNo, engineNo,
      regNo, mileageKm, fuelType, transmission, condition, costPriceLKR: cost, priceLKR: price,
    };
    const exists = await prisma.vehicle.findUnique({ where: { stockNo } });
    if (!exists) {
      const v = await prisma.vehicle.create({
        data: { ...data, stockNo, status: "AVAILABLE", createdAt: daysAgo(days) },
      });
      await prisma.vehicleLog.create({
        data: { vehicleId: v.id, action: "ADDED", note: "Demo stock", loggedAt: daysAgo(days) },
      });
    }
  }

  const customerIds = [];
  for (const c of customers) {
    const saved = await prisma.customer.upsert({ where: { nic: c.nic }, update: {}, create: c });
    customerIds.push(saved.id);
  }

  // Demo sales — only when the database has none yet.
  if ((await prisma.sale.count()) === 0) {
    const salesUser = await prisma.user.findUnique({ where: { email: "sales@dealer.lk" } });
    const year = new Date().getFullYear();
    const demo = [
      { stockNo: "STK-0013", customer: 0, days: 2, method: "CASH", status: "COMPLETED", discount: 50000,
        addOns: [["Registration & number plates", 85000]] },
      { stockNo: "STK-0014", customer: 1, days: 9, method: "LEASING", status: "PENDING", discount: 0,
        addOns: [["Comprehensive insurance (1 year)", 145000]], finance: "LB Finance", down: 1800000 },
      { stockNo: "STK-0015", customer: 2, days: 34, method: "BANK_TRANSFER", status: "COMPLETED", discount: 90000,
        addOns: [["Accessories pack (mats, tint, reverse camera)", 65000]] },
    ];
    let n = 0;
    for (const d of demo) {
      n += 1;
      const vehicle = await prisma.vehicle.findUnique({ where: { stockNo: d.stockNo } });
      const addOnsTotal = d.addOns.reduce((s, [, a]) => s + a, 0);
      const total = Number(vehicle.priceLKR) + addOnsTotal - d.discount;
      const createdAt = daysAgo(d.days);
      await prisma.sale.create({
        data: {
          invoiceNo: `INV-${year}-${String(n).padStart(5, "0")}`,
          vehicleId: vehicle.id,
          customerId: customerIds[d.customer],
          userId: salesUser.id,
          vehiclePriceLKR: vehicle.priceLKR,
          addOnsLKR: addOnsTotal,
          discountLKR: d.discount,
          totalLKR: total,
          status: d.status,
          createdAt,
          items: { create: d.addOns.map(([description, amountLKR]) => ({ description, amountLKR })) },
          payment: {
            create: {
              method: d.method,
              status: d.status,
              amountLKR: total,
              ...(d.method === "CASH" && { receivedLKR: total, changeLKR: 0 }),
              ...(d.method === "LEASING" && {
                financeCompany: d.finance,
                downPaymentLKR: d.down,
                financeAmountLKR: total - d.down,
              }),
              createdAt,
              ...(d.status === "COMPLETED" && { settledAt: createdAt }),
            },
          },
        },
      });
      await prisma.vehicle.update({ where: { id: vehicle.id }, data: { status: "SOLD" } });
      await prisma.vehicleLog.create({ data: { vehicleId: vehicle.id, action: "SOLD", note: "Demo sale", loggedAt: createdAt } });
    }
    // One reserved vehicle for the demo
    await prisma.vehicle.update({ where: { stockNo: "STK-0006" }, data: { status: "RESERVED" } });
  }

  console.log("Seed complete. Sign in with admin@dealer.lk / admin123");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  });
