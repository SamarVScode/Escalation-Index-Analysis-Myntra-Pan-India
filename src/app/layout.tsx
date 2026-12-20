import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { WorkspaceProvider } from "@/components/providers/WorkspaceContext";
import { AppShell } from "@/components/shell/AppShell";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Escalation Intelligence — Pan-India Operations BI",
  description: "Real-time weighted Escalation Index (/1k) analytics, trend monitoring, and diagnostics.",
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('esc_theme') || 'light';
    var isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased selection:bg-blue-500/20">
        <AppProviders>
          <WorkspaceProvider>
            <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
              <AppShell>{children}</AppShell>
            </Suspense>
          </WorkspaceProvider>
        </AppProviders>
      </body>
    </html>
  );
}
