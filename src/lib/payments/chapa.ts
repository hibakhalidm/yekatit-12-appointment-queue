import type { InitializePaymentInput, InitializedPayment, PaymentProvider } from "@/lib/payments/types";
import { HttpError } from "@/lib/http";

function apiBase() {
  return (process.env.CHAPA_BASE_URL || "https://api.chapa.global").replace(/\/$/, "");
}

function secretKey() {
  const key = process.env.CHAPA_SECRET_KEY;
  if (!key) throw new HttpError(503, "Appointment fees are not available until the hospital configures its Chapa merchant key.");
  return key;
}

async function readProviderResponse(response: Response) {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new HttpError(502, "Chapa returned an unreadable response.");
  }
  if (!response.ok) throw new HttpError(502, "Chapa could not complete this payment request. Please try again.");
  return body as Record<string, unknown>;
}

export const chapaProvider: PaymentProvider = {
  name: "CHAPA",
  async initializePayment(input: InitializePaymentInput): Promise<InitializedPayment> {
    const response = await fetch(`${apiBase()}/v2/payments/hosted`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey()}`,
        "Content-Type": "application/json",
        "Idempotency-Key": input.merchantReference,
      },
      body: JSON.stringify({
        amount: input.amountCents,
        currency: "ETB",
        merchant_reference: input.merchantReference,
        customer: {
          first_name: input.customer.firstName,
          last_name: input.customer.lastName,
          email: input.customer.email,
          ...(input.customer.phoneNumber ? { phone_number: input.customer.phoneNumber.replace(/^\+/, "") } : {}),
        },
        return_url: input.returnUrl,
        meta: { description: input.description, system: "yekatit12-appointments" },
        customization: { title: "Yekatit 12 Hospital", description: input.description },
      }),
      cache: "no-store",
    });
    const body = await readProviderResponse(response);
    const data = body.data as Record<string, unknown> | undefined;
    const checkoutUrl = data?.checkout_url;
    if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://")) {
      throw new HttpError(502, "Chapa did not return a valid hosted checkout URL.");
    }
    const providerReference = new URL(checkoutUrl).pathname.split("/").filter(Boolean).at(-1) ?? null;
    return { checkoutUrl, providerReference };
  },
  async verifyPayment(reference: string) {
    const response = await fetch(`${apiBase()}/v2/payments/${encodeURIComponent(reference)}/verify`, {
      method: "GET",
      headers: { Authorization: `Bearer ${secretKey()}` },
      cache: "no-store",
    });
    return readProviderResponse(response);
  },
};
