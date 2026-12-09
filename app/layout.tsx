export const metadata = {
  title: "Trading Report Card",
  description: "A report card for any Solana wallet. Data by CoinGecko API.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
