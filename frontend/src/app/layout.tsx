import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";

import { SiteNav, SiteNavLinks } from "@/components/site-nav";
import { toggleClass } from "@/components/toggle-link";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Brew Room Monitor", template: "%s · Brew Room Monitor" },
  description: "Brewing room conditions and yeast insights",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="border-b bg-card">
          {/* Below sm: brand and Sign out on one row, the links full width under them. */}
          <div className="mx-auto grid w-full max-w-4xl grid-cols-2 items-center gap-y-1 px-4 py-2 sm:flex sm:gap-4 sm:px-6">
            <Link href="/" className="text-heading">
              Brew Room Monitor
            </Link>
            <div className="col-span-2 row-start-2">
              <Suspense fallback={<SiteNavLinks current={null} />}>
                <SiteNav />
              </Suspense>
            </div>
            {/* A plain <a>, not <Link>: the SDK's logout route must not be prefetched. */}
            <a
              href="/auth/logout"
              className={`${toggleClass(false, "default")} col-start-2 row-start-1 justify-self-end sm:ml-auto`}
            >
              Sign out
            </a>
          </div>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
