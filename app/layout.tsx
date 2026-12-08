import type { Metadata } from "next";
import "./globals.css";
import { TopBar } from "@/components/TopBar";

export const metadata: Metadata = {
  title: "Career Agent · interview demo",
  description: "An independent rebuild of an AI career agent's product flow, extended with GitHub candidate insights.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="demo-banner">
          <b>Interview demo.</b> An independent rebuild of Elip&apos;s public product flow, written from scratch, plus a new GitHub insights feature. Not affiliated with Elip.
        </div>
        <TopBar />
        {children}
      </body>
    </html>
  );
}
