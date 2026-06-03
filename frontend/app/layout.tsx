import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "OpSoft - ระบบบัญชีและการผลิต",
  description: "OpSoft Accounting & Production Management System - Premium Dashboard",
  keywords: ["accounting", "production", "ERP", "opsoft"],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body className="antialiased">{children}</body>
    </html>
  )
}
