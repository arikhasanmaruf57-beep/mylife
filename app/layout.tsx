import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "MyLife AI", description: "One application to organize your entire life." };
export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
