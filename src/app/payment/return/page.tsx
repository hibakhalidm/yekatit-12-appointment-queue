import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { PaymentReturn } from "@/components/PaymentReturn";

type Props = { searchParams: Promise<{ reference?: string }> };

export default async function PaymentReturnPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { reference } = await searchParams;
  return <PaymentReturn reference={reference || ""} />;
}
