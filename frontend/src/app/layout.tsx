import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Resilience OS — Supply Chain Operations Console",
  description: "Predict shipment delays, map supply chain dependencies, and compare recovery plans.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} dark`}>
      <body className="font-sans antialiased bg-black text-zinc-200 selection:bg-zinc-700 selection:text-white">
        {children}
      </body>
    </html>
  );
}
