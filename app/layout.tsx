import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bankify India — Your money, in one place",
  description: "A personal finance dashboard with clearly labeled simulated Indian bank accounts and payments.",
  icons: {
    icon: "/icons/logo.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
