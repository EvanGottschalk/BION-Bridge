import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { Providers } from './providers'
import { APP_TITLE, APP_DESCRIPTION, APP_THEME_COLOR, SITE_ICON } from '@/config/ui_config'
import './globals.css'

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  icons: {
    icon: [{ url: SITE_ICON.tab, type: 'image/png', sizes: '256x256' }],
    apple: SITE_ICON.apple,
  },
}

export const viewport: Viewport = {
  themeColor: APP_THEME_COLOR,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  )
}
