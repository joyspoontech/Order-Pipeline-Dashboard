import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PO Dispatch Dashboard | Joyspoon",
  description: "Purchase Order dispatch tracking and live stock management dashboard for Joyspoon warehouse operations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
