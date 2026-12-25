# Chapa payment flow

The app uses Chapa API v2 hosted checkout and does not include credentials.

1. The patient chooses an appointment slot. The server reads the fee from the doctor record and fee enablement from `SystemSetting`.
2. In one PostgreSQL transaction, the server reserves the slot and creates a 15-minute `PENDING_PAYMENT` appointment and a `PENDING` payment attempt.
3. The backend sends Chapa `POST /v2/payments/hosted` with the private key, an idempotency key, merchant reference, ETB amount in integer cents, customer details, return URL, and appointment description.
4. The patient is sent to the provider’s returned `checkout_url`. The app stores that URL and the provider reference.
5. The return page calls the app API. The server performs `GET /v2/payments/{reference}/verify`, then checks `data.status`, amount, currency, and merchant reference.
6. The webhook endpoint checks `x-chapa-signature` against HMAC-SHA256 of the exact raw request body, stores a delivery hash, and uses the same server verification flow. Duplicate deliveries are acknowledged without repeating fulfillment.
7. Only a verified success can mark the payment paid. If a payment succeeds after its reservation was released, the system records the payment but leaves the appointment unconfirmed and asks the patient to contact reception.

Fees are disabled by default. The administrator UI cannot enable them without a server-side `CHAPA_SECRET_KEY`. No payment is considered real until the hospital has an approved merchant account and supplies valid test or live credentials. A Chapa return redirect or query parameter is never sufficient evidence of payment.
