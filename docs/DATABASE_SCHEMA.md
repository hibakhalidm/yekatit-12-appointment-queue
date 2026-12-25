# Database schema overview

The Prisma schema models patient appointments, scheduling, staff access, payments, and queues in PostgreSQL. Database timestamps are stored consistently; outpatient schedule dates and queue date keys use `Africa/Addis_Ababa`.

## Tables

| Model | Purpose | Important integrity rules |
| --- | --- | --- |
| `User` | Login identity and patient/admin/receptionist role. | Unique email and optional phone; active flag; indexed role. |
| `PatientProfile` | Minimal patient profile data and an optional internal walk-in phone. | One profile per patient account; walk-in phone is indexed for staff lookup. |
| `StaffProfile` | Staff identifier and title. | One per staff account; unique employee ID. |
| `Session` | Opaque server session token hashes. | Unique token hash and expiry index. |
| `Department` | Public outpatient departments. | Unique name and short code. |
| `Doctor` | Doctor directory and optional fee in ETB cents. | Department foreign key; active and search indexes. |
| `DoctorSchedule` | Recurring weekday shifts and daily slot rules. | One schedule per doctor/weekday. |
| `AppointmentSlot` | Generated appointment time and capacity. | Unique doctor/start time; atomic booked count. |
| `Appointment` | Booking, status, patient, doctor, slot, and reference. | Unique reference; indexed by doctor/date and patient/date. Doctor/start time uniqueness prevents two appointments at the same doctor slot; conditional slot capacity prevents overbooking. Cancelled history does not block a patient from booking the released slot again. |
| `Payment` | Provider-neutral payment attempt and checkout details. | Unique merchant and provider references. |
| `PaymentEvent` | Authenticated webhook deliveries. | Unique SHA-256 delivery hash to ignore duplicate payloads. |
| `QueueEntry` | Check-in and queue transitions. | Unique appointment and doctor/date/queue number. |
| `Notification` | In-app appointment and queue notices. | Indexed user/unread/time. |
| `SystemSetting` | Operational settings such as fee enablement. | Unique setting key. |
| `AuditLog` | Administrator and reception actions. | Indexed actor and target history. |

## Booking and queue transactions

Booking releases expired unpaid holds, performs a conditional slot update where capacity remains, then creates the appointment in one serializable transaction. `doctorId + startsAt` uniqueness and the conditional slot update provide a second line of protection. There is no permanent `patientId + slotId` uniqueness constraint because that would prevent rebooking after cancellation.

Reception check-in creates a queue entry for the current Addis Ababa date. Queue advances follow `WAITING → CALLED → IN_CONSULTATION → COMPLETED`. A patient can see their own queue state and anonymous queue numbers only.

Payment callbacks are authenticated before the payload is processed. A webhook event triggers provider verification and only then updates the payment record. Appointment/payment state changes are idempotent.
