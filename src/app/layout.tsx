import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://moubadir.example";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  alternates: { canonical: siteUrl },
  title: { default: "مبادر - منصة التطوع الجزائرية", template: "%s | مبادر" },
  description: "منصة قيادة للتطوع في الجزائر — اكتشف فرص التطوع وسجّل مساهماتك وشارك في بناء مجتمع أقوى.",
  keywords: ["تطوع الجزائر", "فرص التطوع", "volunteering Algeria", "Rise and Lead", "بجاية"],
  openGraph: {
    title: "مبادر - منصة التطوع",
    description: "منصة التطوع المجتمعي الرسمية",
    type: "website",
    locale: "ar_DZ",
    images: ["/logo.jpg"],
  },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>
        <LanguageProvider>
          <ThemeProvider>
            <AuthProvider>{children}</AuthProvider>
          </ThemeProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
