import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bright Smile Dental — AI Receptionist Demo",
  description: "Talk to Ava, our AI receptionist, and book a dental appointment in real time.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
