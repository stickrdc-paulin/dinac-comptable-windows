import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DINAC Comptable",
  description:
    "Logiciel de comptabilité DINAC — marché UNESCO/RDC/ED/DN/03/2026",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
