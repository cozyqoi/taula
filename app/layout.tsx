import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "TAULA — TAULA LAULA",
  description: "TAULA — твой путь в горы начинается здесь. Алматы и окрестности.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
