import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Celeray — Celebrate Everyone. Earn on Yours.",
  description: "Nigeria's community birthday rewards platform. Contribute for others. Earn on your birthday. Powered by $CELY on Solana.",
  keywords: "birthday rewards, Nigeria fintech, $CELY, crypto, ajo, community savings",
  openGraph: {
    title: "Celeray — Celebrate Everyone. Earn on Yours.",
    description: "Nigeria's community birthday rewards platform. Join the testnet. Earn $CELY.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}