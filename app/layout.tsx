import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GameForge — AI Game Studio",
  description: "Plan, prototype, and build small games with an AI agent.",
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
