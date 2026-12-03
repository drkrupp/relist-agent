import type { Metadata } from "next";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Relist: secondhand marketplace + Scout buyer agent",
  description: "A test marketplace with simulated sellers, and an AI buyer agent that searches, negotiates and brings you options.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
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
