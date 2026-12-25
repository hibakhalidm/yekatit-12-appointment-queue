import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { ReceptionDashboard } from "@/components/ReceptionDashboard";

export default async function ReceptionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "PATIENT") redirect("/patient");
  if (user.role === "ADMIN") redirect("/admin");
  return <ReceptionDashboard user={user} />;
}
