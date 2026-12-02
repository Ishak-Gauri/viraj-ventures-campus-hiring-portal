import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Viraaj Ventures · Campus Recruitment", template: "%s · Viraaj Ventures" },
  description: "Viraaj Ventures campus recruitment and online assessment portal",
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/images/favicon.jpeg", type: "image/jpeg" }],
    shortcut: "/images/favicon.jpeg",
    apple: "/images/favicon.jpeg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0b0c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}