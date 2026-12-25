import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const departments = [
    { code: "CARD", name: "Cardiology", description: "Heart and cardiovascular care", icon: "heart-pulse", color: "rose" },
    { code: "PED", name: "Pediatrics", description: "Medical care for infants and children", icon: "baby", color: "blue" },
    { code: "ORTH", name: "Orthopedics", description: "Bone, joint, and mobility care", icon: "bone", color: "amber" },
    { code: "DERM", name: "Dermatology", description: "Skin, hair, and nail care", icon: "scan-face", color: "violet" },
    { code: "GEN", name: "General Medicine", description: "Primary outpatient consultations", icon: "stethoscope", color: "teal" }
  ];

  for (const department of departments) {
    await prisma.department.upsert({ where: { code: department.code }, update: department, create: department });
  }

  const departmentByCode = Object.fromEntries((await prisma.department.findMany()).map((d) => [d.code, d]));
  const doctors = [
    { firstName: "Mekdes", lastName: "Bekele", specialty: "Cardiologist", departmentCode: "CARD", bio: "Special interest in preventive heart care." },
    { firstName: "Dawit", lastName: "Tadesse", specialty: "Pediatrician", departmentCode: "PED", bio: "Supports children and families through every stage of care." },
    { firstName: "Selam", lastName: "Hailu", specialty: "Orthopedic Surgeon", departmentCode: "ORTH", bio: "Focused on mobility, recovery, and joint health." },
    { firstName: "Abel", lastName: "Girma", specialty: "Dermatologist", departmentCode: "DERM", bio: "Provides comprehensive skin health consultations." },
    { firstName: "Rahel", lastName: "Worku", specialty: "General Physician", departmentCode: "GEN", bio: "Primary care and general outpatient consultations." }
  ];
  for (const item of doctors) {
    const { departmentCode, ...doctorData } = item;
    const doctor = await prisma.doctor.upsert({
      where: { id: `demo-${departmentCode.toLowerCase()}` },
      update: { ...doctorData, departmentId: departmentByCode[departmentCode].id, demoRecord: true },
      create: { id: `demo-${departmentCode.toLowerCase()}`, ...doctorData, departmentId: departmentByCode[departmentCode].id, demoRecord: true }
    });
    const weekdays = [1, 2, 3, 4, 5];
    for (const weekday of weekdays) {
      await prisma.doctorSchedule.upsert({
        where: { doctorId_weekday: { doctorId: doctor.id, weekday } },
        update: { startTime: "08:30", endTime: "12:30", slotDurationMinutes: 20, dailyCapacity: 12, active: true },
        create: { doctorId: doctor.id, weekday, startTime: "08:30", endTime: "12:30", slotDurationMinutes: 20, dailyCapacity: 12 }
      });
    }
  }

  const demoPassword = await bcrypt.hash("Yekatit12Demo!2026", 12);
  const accounts = [
    { email: "patient@yekatit12.demo", firstName: "Abebe", lastName: "Kebede", role: "PATIENT", phone: "+251911000001" },
    { email: "reception@yekatit12.demo", firstName: "Hana", lastName: "Tesfaye", role: "RECEPTIONIST", phone: "+251911000002" },
    { email: "admin@yekatit12.demo", firstName: "Meron", lastName: "Alemu", role: "ADMIN", phone: "+251911000003" }
  ];

  for (const account of accounts) {
    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: { firstName: account.firstName, lastName: account.lastName, role: account.role, passwordHash: demoPassword, active: true },
      create: { ...account, passwordHash: demoPassword }
    });
    if (account.role === "PATIENT") {
      await prisma.patientProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    } else {
      await prisma.staffProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, employeeId: `DEMO-${account.role}`, title: account.role === "ADMIN" ? "Hospital administrator" : "Receptionist" } });
    }
  }

  const feesInitiallyEnabled = process.env.APPOINTMENT_FEES_ENABLED === "true" && Boolean(process.env.CHAPA_SECRET_KEY);
  await prisma.systemSetting.upsert({ where: { key: "appointmentFeesEnabled" }, update: { value: String(feesInitiallyEnabled) }, create: { key: "appointmentFeesEnabled", value: String(feesInitiallyEnabled) } });
  await prisma.systemSetting.upsert({ where: { key: "queueAverageMinutes" }, update: { value: "20" }, create: { key: "queueAverageMinutes", value: "20" } });
}

main().finally(async () => prisma.$disconnect());
