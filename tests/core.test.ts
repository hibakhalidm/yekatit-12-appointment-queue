import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dateIsBookable, isSlotAvailable } from "@/lib/scheduling";
import { localDateKey, localDateParts, localTimeToUtc, weekdayForLocalDate } from "@/lib/time";
import { validChapaSignature, verifiedPaymentMatches } from "@/lib/payments/service";

describe("Addis Ababa appointment scheduling", () => {
  it("converts hospital-local appointment times to UTC correctly", () => {
    expect(localTimeToUtc("2026-12-24", "08:30").toISOString()).toBe("2026-12-24T05:30:00.000Z");
    expect(localDateKey(new Date("2026-12-24T05:30:00.000Z"))).toBe("2026-12-24");
  });

  it("rejects invalid calendar dates and identifies the requested weekday", () => {
    expect(localDateParts("2026-02-31")).toBeNull();
    expect(weekdayForLocalDate("2026-12-24")).toBe(4);
  });

  it("allows a booking date only from today through the 60-day window", () => {
    const now = new Date("2026-12-24T05:00:00.000Z");
    expect(dateIsBookable("2026-12-24", now)).toBe(true);
    expect(dateIsBookable("2026-12-23", now)).toBe(false);
    expect(dateIsBookable("2027-02-23", now)).toBe(false);
    expect(dateIsBookable("2026-02-31", now)).toBe(false);
  });

  it("does not offer full or past appointment slots", () => {
    const now = new Date("2026-12-24T05:00:00.000Z");
    expect(isSlotAvailable({ capacity: 1, bookedCount: 0, activeBookings: 0, startsAt: new Date("2026-12-24T05:30:00.000Z"), now })).toBe(true);
    expect(isSlotAvailable({ capacity: 1, bookedCount: 1, activeBookings: 1, startsAt: new Date("2026-12-24T05:30:00.000Z"), now })).toBe(false);
    expect(isSlotAvailable({ capacity: 1, bookedCount: 0, activeBookings: 0, startsAt: new Date("2026-12-24T04:30:00.000Z"), now })).toBe(false);
  });
});

describe("Chapa server-side payment checks", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("requires exact reference, amount, and currency to match", () => {
    const expected = { merchantReference: "YK12-DEMO-01", amountCents: 12500, currency: "ETB" };
    expect(verifiedPaymentMatches(expected, { merchant_reference: "YK12-DEMO-01", amount: 12500, currency: "ETB" })).toBe(true);
    expect(verifiedPaymentMatches(expected, { merchant_reference: "OTHER", amount: 12500, currency: "ETB" })).toBe(false);
    expect(verifiedPaymentMatches(expected, { merchant_reference: "YK12-DEMO-01", amount: 12000, currency: "ETB" })).toBe(false);
    expect(verifiedPaymentMatches(expected, { merchant_reference: "YK12-DEMO-01", amount: 12500, currency: "USD" })).toBe(false);
  });

  it("accepts the exact HMAC signature and rejects tampered webhook bytes", () => {
    const secret = "test-webhook-secret";
    vi.stubEnv("CHAPA_WEBHOOK_SECRET", secret);
    const rawBody = Buffer.from('{"webhook_type":"payment","event":"payment.success"}');
    const signature = createHmac("sha256", secret).update(rawBody).digest("hex");
    expect(validChapaSignature(rawBody, signature)).toBe(true);
    expect(validChapaSignature(Buffer.from(`${rawBody.toString()} `), signature)).toBe(false);
    expect(validChapaSignature(rawBody, null)).toBe(false);
  });
});
