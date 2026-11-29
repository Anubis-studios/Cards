import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/components/CartProvider";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "Cards Marketplace";

export const metadata: Metadata = {
  title: storeName,
  description: "A multi-vendor marketplace for trading cards and accessories.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body><CartProvider>{children}</CartProvider></body>
    </html>
  );
}
