# Yekatit 12 Hospital Appointment & Queue Management

A responsive outpatient appointment and queue application built for the Yekatit 12 Hospital assignment proposal. It includes patient, reception, and administrator portals, PostgreSQL migrations, role-aware APIs, and an optional Chapa hosted checkout integration.

All seeded doctors and demo accounts are clearly marked as demonstration data. Appointment fees start disabled. No Chapa credentials or production payment claims are included.

## Features

- Patient registration, email or phone sign-in, profile editing, booking history, appointment cancellation, and same-doctor rescheduling.
- Department and doctor directory with slots generated from weekly shift schedules in `Africa/Addis_Ababa`.
- Transactional slot capacity updates and database uniqueness constraints to prevent duplicate bookings.
- Reception check-in, daily patient search, queue calling, consultation start, and completion.
- Staff-created walk-in appointment records for an available same-day slot, with optional phone lookup against an existing patient record.
- Patient queue number, number ahead, current queue number, and an estimated wait. The patient queue view refreshes every 15 seconds and shows queue numbers only.
- Administrator tools for departments, doctors, fees, schedules, staff roles, accounts, appointments, payment records, and date range reports.
- In-app appointment and queue notifications, database audit logs, protected sessions, basic sign-in rate limits, and role checks on server APIs.
- Chapa v2 hosted checkout, idempotent initialization, server-side payment verification, and signed webhook verification. This is active only after the hospital configures a key and enables fees.

## Run locally

Requirements: Node.js 20.9 or newer, npm, and PostgreSQL 16 or newer. Docker Desktop or Docker Engine is optional for the database container.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the environment file and update server settings as needed:

   ```bash
   cp .env.example .env
   ```

3. Start PostgreSQL. With Docker:

   ```bash
   docker compose up -d db
   ```

   The default local database URL in `.env.example` matches this container. If PostgreSQL is installed directly, create a database named `yekatit12` and set `DATABASE_URL` to its connection string.

4. Apply the checked-in migration and seed demo records:

   ```bash
   npm run db:deploy
   npm run db:seed
   ```

5. Start the app:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

Demo accounts (seeded by `npm run db:seed`):

| Role | Email | Password |
| --- | --- | --- |
| Patient | `patient@yekatit12.demo` | `Yekatit12Demo!2026` |
| Receptionist | `reception@yekatit12.demo` | `Yekatit12Demo!2026` |
| Administrator | `admin@yekatit12.demo` | `Yekatit12Demo!2026` |

These shared demo credentials are for local coursework demonstrations only. Change or remove them before exposing an instance beyond a trusted demo environment.

## Chapa setup

The integration follows the [Chapa v2 hosted checkout](https://docs.chapa.global/docs/v2/integrations/accept-payment) flow. Checkout initialization happens on the server with a private key, returns Chapa’s hosted URL, and uses ETB in integer cents. A return from checkout is treated only as a signal. The server calls Chapa’s [verification endpoint](https://docs.chapa.global/docs/v2/integrations/verify-payment) and checks payment status, amount, currency, and merchant reference before it marks the appointment paid.

1. Create or access the hospital’s Chapa merchant account and obtain a **test-mode private key**. The project does not contain invented credentials. Follow Chapa’s current merchant onboarding and production activation requirements directly with Chapa.
2. Set `CHAPA_SECRET_KEY` in the server environment. Keep it out of browser code and source control. `CHAPA_BASE_URL` defaults to `https://api.chapa.global`.
3. Set `APP_URL` to the app’s public origin. `CHAPA_RETURN_URL` defaults to `/payment/return`; the app adds the payment reference to it.
4. In Chapa, configure a payment webhook with **Chapa Signature** authentication at `https://your-host/api/webhooks/chapa` and place its webhook secret in `CHAPA_WEBHOOK_SECRET`. The endpoint validates the exact raw request bytes with HMAC-SHA256 and deduplicates repeated deliveries.
5. In the administrator portal, configure a fee in ETB for each doctor and enable appointment fees. The setting cannot be enabled when the server has no Chapa private key. The system rejects fees below the provider’s minimum amount.
6. Test using Chapa test credentials before any production activation. Do not use live credentials for classroom testing.

The v2 webhook documentation says to verify authenticated notifications with the payment verification API before fulfillment; this app does so. It does not accept success query parameters as proof of payment. It never collects card numbers, PINs, OTPs, or wallet passwords.

Cancelled or expired paid bookings are not automatically refunded. A late verified payment is recorded and flagged to the patient to contact reception; hospital staff must reconcile refunds under the hospital’s payment policy. Payment method availability and merchant approval depend on the hospital’s Chapa account. A working production gateway cannot be claimed until the hospital supplies valid credentials and completes provider activation.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. |
| `APP_URL` | Public origin used for the provider return URL. |
| `CHAPA_SECRET_KEY` | Server-only Chapa test or live private key. |
| `CHAPA_BASE_URL` | Chapa API host; defaults to the official v2 host. |
| `CHAPA_RETURN_URL` | Optional return path or URL; defaults to `/payment/return`. |
| `CHAPA_WEBHOOK_SECRET` | Secret used to validate the `x-chapa-signature` HMAC header. |
| `APPOINTMENT_FEES_ENABLED` | Optional seed-time initial setting. Fees are false by default and can be changed by an administrator after the key is configured. |

Never commit `.env` files or merchant keys.

## Database model

The schema is in [prisma/schema.prisma](prisma/schema.prisma), with a PostgreSQL migration in `prisma/migrations/`. It includes users, patient/staff profiles, sessions, departments, doctors, weekly schedules, generated appointment slots, appointments, payments, payment events, queue entries, notifications, system settings, and audit logs.

- Appointments point to a specific generated slot. `doctorId + startsAt` has a unique constraint; historical cancellations do not block the same patient from rebooking a released slot.
- A transaction increments the slot’s booked count only if capacity remains, then creates the appointment. Cancellation and expired payment holds release that count.
- Appointment timestamps are stored as PostgreSQL timestamps and interpreted in `Africa/Addis_Ababa` for schedules and queue dates. The date selector uses Gregorian dates and also shows the corresponding Ethiopian calendar date.
- Queue numbers are unique per doctor and Addis Ababa local date. Patient responses expose queue numbers and status, never another patient’s identity.

## Testing and checks

```bash
npm run typecheck
npm test
npm run build
```

The unit tests cover Addis Ababa time conversion, date validity and booking windows, slot capacity, Chapa reference/amount/currency matching, and webhook HMAC validation. Database-backed HTTP checks against a temporary PostgreSQL instance covered patient registration and email/phone sign-in, concurrent booking of one slot (one request succeeded and the other was rejected), cancellation and rebooking, rescheduling, reception check-in and queue transitions, walk-in registration and absent status, role-restricted routes, and fee enablement without a configured Chapa key.

The following checks still need external provider or device access: Chapa sandbox checkout, payment success/failure callbacks, repeated real webhook delivery, and manual review on mobile devices. Those flows need a Chapa test key and a publicly reachable webhook URL; no payment success was simulated.

## Prepare a deployment

The app runs as a standard Node.js service backed by PostgreSQL. For a server or hosting account you control:

1. Provision PostgreSQL 16+, then set `DATABASE_URL` to its private connection string.
2. Set a stable HTTPS `APP_URL`. Store database and Chapa credentials in the host's secret manager, never in the repository or a browser environment.
3. Install with `npm ci`, then run `npm run db:deploy` and `npm run build`.
4. Start the app with `npm run start` behind the host's HTTPS termination. Keep the database off the public internet, restrict it to the app, and configure backups before accepting real patient records.
5. Do not run the demo seed command in a production database. Replace demo accounts and establish a staff account recovery process first.

No hosting account, domain, or GitHub remote was supplied, so this workspace is prepared for deployment but has not been published or provisioned. For an optional student-hosted demo, the GitHub Student Developer Pack currently lists Azure credit and selected free services. Microsoft says the adult offer requires full-time enrollment at an accredited degree-granting institution, academic verification, and no card at signup; verify local signup and service-region availability from Ethiopia. Credit and free-service quotas are limited, and Azure disables/cancels the subscription when credit is exhausted or the 12-month period ends unless it is renewed or upgraded. Treat this as temporary demo capacity, not a production commitment. [Pack offers](https://education.github.com/pack), [Azure eligibility and offer terms](https://learn.microsoft.com/en-us/azure/education-hub/access-education-hub), [Azure expiry behavior](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/azurestudents-subscription-disabled).

## Budget and GitHub Student Developer Pack

For local development, this project uses open-source packages and PostgreSQL. The checked-in Docker Compose file runs PostgreSQL locally, so the coursework demo does not require a paid database or hosting service.

The [GitHub Student Developer Pack](https://education.github.com/pack) review below was checked on 24 December 2026. It is an optional source of student benefits, not a required runtime dependency. GitHub says its Pack benefits are for verified students and partner terms can differ or change. The page currently lists free GitHub Pro for students and an Azure offer with $100 credit and access to free Azure services for eligible students.

| Option | Student eligibility | Ethiopia and card notes | Limits and overage behavior |
| --- | --- | --- | --- |
| GitHub Free for source control | No student eligibility required for a basic account; GitHub Education verification is needed for student-only Pro benefits. | GitHub’s public Pack page does not list Ethiopia-specific restrictions. Check the Education portal for student benefits. A card is not needed for basic GitHub Free. | Personal Free accounts can use unlimited public repositories and unlimited private repositories with some feature limits. This project needs Git hosting only and does not enable Actions. Standard Actions runners are free on public repositories; private runner and storage quotas apply, and extra metered use may be billed if a payment method is on file. With no valid payment method, metered usage is blocked at the quota. [GitHub plan details](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). |
| Azure for Students, optional demo hosting | Microsoft currently requires age 18+, full-time attendance at an accredited degree-granting higher-education institution, and academic-status verification. | Microsoft’s offer states no credit card is required. Its public eligibility page does not provide an Ethiopia-specific availability guarantee; confirm signup and required service regions from Ethiopia. | Microsoft documents $100 credit for 12 months and select free service quantities. Credit exhaustion or expiry disables/cancels the student subscription and deployed resources; continuing requires renewal if eligible or an explicit pay-as-you-go upgrade. Treat this as temporary classroom capacity, not a permanently free production host. |
| Student Pack partner domain offers | Verified GitHub Education student plus the partner’s own account terms. | Partner availability, card checks, renewal prices, and Ethiopia restrictions can vary; check the offer at redemption. This app does not depend on a domain offer. | A promotional free term may end; verify renewal and expiry before claiming an offer. |

The Student Pack is not a promise that every service is available in Ethiopia or remains free. No hosting service is purchased or provisioned by this repository. Chapa payment processing charges are separate from hosting costs and are not included in any claim that the local demo is free.

## Production hardening checklist

- Use a managed or secured PostgreSQL deployment, TLS, unpredictable session tokens, and encrypted backups.
- Replace demo seed data and demo passwords. Keep patient data out of demo screenshots and test fixtures.
- Move rate limiting to a shared store when using multiple app instances; the included limiter is process-local.
- Confirm hospital policy for appointment fees, cancellations, refunds, patient identity, and staff access before enabling production use.
- Configure Chapa live credentials, production webhook, merchant approval, and monitoring only after the hospital authorizes it.
- Add a verified staff sign-in and account recovery process before using real patient accounts.

This project is an assignment-ready demonstration and is not a certified clinical records system.
