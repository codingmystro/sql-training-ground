import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TopNav } from "@/components/TopNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "SQL Training Ground — Adaptive MySQL 8 & PostgreSQL 16 Practice",
  description:
    "Offline-first adaptive SQL training ground with strict edge-case grading on real MySQL 8 and PostgreSQL 16 engines.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <TopNav />
          <main>{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
}
