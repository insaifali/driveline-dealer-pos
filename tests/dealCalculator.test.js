/**
 * Unit tests for the deal calculator (run with: npm test)
 */
const { calculateDeal } = require("../server/services/dealCalculator");

const vehicle = { priceLKR: "7950000" };
const cash = (receivedLKR) => ({ method: "CASH", receivedLKR });

describe("calculateDeal", () => {
  test("adds add-ons and subtracts discount and trade-in", () => {
    const d = calculateDeal(
      {
        addOns: [{ description: "Registration", amountLKR: 85000 }],
        discountLKR: 100000,
        tradeInLKR: 2000000,
        tradeInDetails: "2012 Toyota Axio",
        payment: cash(6000000),
      },
      vehicle,
      "MANAGER",
    );
    expect(d.addOnsLKR).toBe(85000);
    expect(d.subtotalLKR).toBe(7935000);
    expect(d.totalLKR).toBe(5935000);
    expect(d.payment.changeLKR).toBe(65000);
    expect(d.saleStatus).toBe("COMPLETED");
  });

  test("ignores any total sent by the client", () => {
    const d = calculateDeal({ totalLKR: 1, payment: cash(7950000) }, vehicle, "SALES");
    expect(d.totalLKR).toBe(7950000);
  });

  test("rejects cash that is short", () => {
    expect(() => calculateDeal({ payment: cash(7000000) }, vehicle, "SALES")).toThrow(/short/);
  });

  test("limits sales executives to the discount cap", () => {
    expect(() => calculateDeal({ discountLKR: 500000, payment: cash(9e6) }, vehicle, "SALES")).toThrow(/manager/);
    expect(calculateDeal({ discountLKR: 397500, payment: cash(9e6) }, vehicle, "SALES").totalLKR).toBe(7552500);
    expect(calculateDeal({ discountLKR: 500000, payment: cash(9e6) }, vehicle, "MANAGER").totalLKR).toBe(7450000);
  });

  test("rejects a discount above the vehicle price", () => {
    expect(() => calculateDeal({ discountLKR: 8000000, payment: cash(0) }, vehicle, "ADMIN")).toThrow(/more than the vehicle price/);
  });

  test("needs trade-in details and caps trade-in at the deal amount", () => {
    expect(() => calculateDeal({ tradeInLKR: 100, payment: cash(9e6) }, vehicle, "MANAGER")).toThrow(/trade-in/i);
    expect(() =>
      calculateDeal({ tradeInLKR: 9e6, tradeInDetails: "x", payment: cash(0) }, vehicle, "MANAGER"),
    ).toThrow(/Trade-in value cannot/);
  });

  test("a trade-in that covers everything needs no payment", () => {
    const d = calculateDeal({ tradeInLKR: 7950000, tradeInDetails: "Swap", payment: { method: "CARD" } }, vehicle, "MANAGER");
    expect(d.totalLKR).toBe(0);
    expect(d.saleStatus).toBe("COMPLETED");
  });

  test("bank transfer and cheque stay pending; cheque needs a number", () => {
    expect(calculateDeal({ payment: { method: "BANK_TRANSFER" } }, vehicle, "SALES").saleStatus).toBe("PENDING");
    expect(() => calculateDeal({ payment: { method: "CHEQUE" } }, vehicle, "SALES")).toThrow(/cheque/);
    expect(calculateDeal({ payment: { method: "CHEQUE", reference: "004512" } }, vehicle, "SALES").payment.status).toBe("PENDING");
  });

  test("leasing splits down payment and financed amount", () => {
    const d = calculateDeal(
      { payment: { method: "LEASING", financeCompany: "LB Finance", downPaymentLKR: 1950000 } },
      vehicle,
      "SALES",
    );
    expect(d.payment.downPaymentLKR).toBe(1950000);
    expect(d.payment.financeAmountLKR).toBe(6000000);
    expect(d.saleStatus).toBe("PENDING");
    expect(() => calculateDeal({ payment: { method: "LEASING", downPaymentLKR: 1 } }, vehicle, "SALES")).toThrow(/finance company/);
    expect(() =>
      calculateDeal({ payment: { method: "LEASING", financeCompany: "X", downPaymentLKR: 7950000 } }, vehicle, "SALES"),
    ).toThrow(/Down payment/);
  });

  test("validates add-ons and payment method", () => {
    expect(() => calculateDeal({ addOns: [{ description: "", amountLKR: 5 }], payment: cash(9e6) }, vehicle, "SALES")).toThrow(/description/);
    expect(() => calculateDeal({ addOns: [{ description: "Tint", amountLKR: 0 }], payment: cash(9e6) }, vehicle, "SALES")).toThrow(/amount/);
    expect(() => calculateDeal({ payment: { method: "BITCOIN" } }, vehicle, "SALES")).toThrow(/payment method/);
    expect(() => calculateDeal({ discountLKR: -5, payment: cash(9e6) }, vehicle, "SALES")).toThrow(/zero or more/);
  });
});
