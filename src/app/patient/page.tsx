import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { PatientDashboard } from "@/components/PatientDashboard";

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function PatientPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "ADMIN") redirect("/admin");
  if (user.role === "RECEPTIONIST") redirect("/reception");
  const { tab } = await searchParams;
  return <PatientDashboard user={user} initialTab={tab} />;
}
