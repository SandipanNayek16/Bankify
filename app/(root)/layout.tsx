import IndianBankify from "@/components/IndianBankify";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <>
    <IndianBankify />
    {children}
  </>;
}
