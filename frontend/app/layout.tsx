import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CODE QUEST — IEEE Coding Platform",
  description: "Gamified, proctored one-day coding contest.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
