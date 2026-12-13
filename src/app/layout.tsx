import type { Metadata } from "next";
import "./globals.css";
import moubadirLogo from "../../LOGO.png";
import { LanguageProvider } from "@/context/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://moubadir.example";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  alternates: { canonical: siteUrl },
  title: { default: "Moubadir | Algerian Volunteering Platform", template: "%s | Moubadir" },
  description: "Discover volunteering opportunities, track your contributions, and help build a stronger community in Algeria.",
  keywords: ["volunteering Algeria", "volunteer opportunities", "Rise and Lead", "Moubadir"],
  openGraph: {
    title: "Moubadir | Algerian Volunteering Platform",
    description: "The community volunteering platform for Algeria.",
    type: "website",
    locale: "en_US",
    images: [moubadirLogo.src],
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
