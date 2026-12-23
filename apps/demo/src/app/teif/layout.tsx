import type { Metadata } from "next";
import { Literata } from "next/font/google";
import "./teif.css";

const literata = Literata({ subsets: ["latin"], variable: "--serif" });

export const metadata: Metadata = {
  title: "Tunisian e-invoice checker (TEIF, El Fatoora)",
  description:
    "Find the mistakes in a Tunisian e-invoice before you send it. Free, in French and English. The file never leaves your browser.",
};

// Its own root layout: the checkout demo keeps its look, this page has another.
export default function TeifLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={literata.variable}>
      <body>{children}</body>
    </html>
  );
}
