import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GreenVision",
  description: "Monitoramento de usinas solares",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
