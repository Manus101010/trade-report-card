import "./globals.css";
import Providers from "./providers";

export const metadata = {
  title: "Trading Report Card",
  description: "A report card for any Solana wallet. Data by CoinGecko API.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
