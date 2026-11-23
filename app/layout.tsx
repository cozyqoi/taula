import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "./components/language-provider";
import { Header } from "./components/header";
export const metadata: Metadata = {
  title: "TAULA — TAULA LAULA",
  description: "TAULA — твой путь в горы начинается здесь. Алматы и окрестности.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body><LanguageProvider><Header/>{children}</LanguageProvider></body></html>;
}
