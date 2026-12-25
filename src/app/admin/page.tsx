import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AdminDashboard } from "@/components/AdminDashboard";

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function AdminPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect(user.role === "RECEPTIONIST" ? "/reception" : "/patient");
  const { tab } = await searchParams;
  return <AdminDashboard user={user} initialTab={tab} />;
}
