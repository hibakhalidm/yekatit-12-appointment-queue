import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, jsonError, readJson, requireSameOrigin } from "@/lib/http";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const setting = await prisma.systemSetting.findUnique({ where: { key: "appointmentFeesEnabled" } });
    return NextResponse.json({ appointmentFeesEnabled: setting?.value === "true", chapaConfigured: Boolean(process.env.CHAPA_SECRET_KEY) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const admin = await requireUser(["ADMIN"]);
    const body = await readJson(request);
    if (typeof body.appointmentFeesEnabled !== "boolean") throw new HttpError(400, "Choose whether appointment fees are enabled.");
    if (body.appointmentFeesEnabled && !process.env.CHAPA_SECRET_KEY) throw new HttpError(409, "Configure the Chapa private key before enabling appointment fees.");
    await prisma.systemSetting.upsert({ where: { key: "appointmentFeesEnabled" }, update: { value: String(body.appointmentFeesEnabled) }, create: { key: "appointmentFeesEnabled", value: String(body.appointmentFeesEnabled) } });
    await prisma.auditLog.create({ data: { actorId: admin.id, action: "settings.fees_changed", targetType: "SystemSetting", targetId: "appointmentFeesEnabled", metadata: { enabled: body.appointmentFeesEnabled } } });
    return NextResponse.json({ appointmentFeesEnabled: body.appointmentFeesEnabled });
  } catch (error) {
    return jsonError(error);
  }
}
