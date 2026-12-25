import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Yekatit 12 Hospital | Appointments & Queue",
  description: "Book outpatient appointments and keep track of your visit at Yekatit 12 Hospital.",
  applicationName: "Yekatit 12 Hospital",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
