import { NextResponse } from "next/server";
import { ensureSlotsForDate } from "@/lib/scheduling";
import { jsonError, HttpError } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const doctorId = searchParams.get("doctorId");
    const date = searchParams.get("date");
    if (!doctorId || !date) throw new HttpError(400, "Choose a doctor and date.");
    return NextResponse.json({ slots: await ensureSlotsForDate(doctorId, date) });
  } catch (error) {
    return jsonError(error);
  }
}
