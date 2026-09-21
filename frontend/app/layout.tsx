import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CODE QUEST — IEEE Sanjivani University Student Branch",
  description:
    "A gamified, proctored one-day coding contest by the IEEE Student Branch, Sanjivani University.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Load fonts at runtime (not build time) so builds never block on
            a network font fetch. Maps to the --font-* CSS variables used by
            Tailwind's fontFamily config. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700;800;900&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body">{children}</body>
    </html>
  );
}
