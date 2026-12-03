import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Header } from "@/components/Header";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-face" });

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export const metadata: Metadata = {
  title: "Relist: secondhand marketplace + Scout buyer agent",
  description: "A test marketplace with simulated sellers, and an AI buyer agent that searches, negotiates and brings you options.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <Header />
        <main className="container page">{children}</main>
        <footer className="footer">
          <div className="container">
            Relist is a test marketplace: every listing and seller is simulated. Sellers are played by a language model with private
            terms; see the Seller lab.
          </div>
        </footer>
      </body>
    </html>
  );
}
