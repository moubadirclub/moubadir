"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import moubadirLogo from "../../LOGO.png";
import AuthPage from "@/components/AuthPage";
import Dashboard from "@/components/Dashboard";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export default function Home() {
  const { user, profile, loading, registrationPending } = useAuth();
  const { t } = useLanguage();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 4600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.title = `${t("ui.splash.title")} | Moubadir`;
  }, [t]);

  if (showSplash) {
    return (
      <main className="intro-splash" aria-label={t("ui.splash.welcome")}>
        <div className="intro-content">
          <div className="intro-institution-lines" aria-label={t("brand.institutions")}>
            <p>{t("brand.republic")}</p>
            <p>{t("brand.ministry")}</p>
            <p>{t("brand.youthLeaders")}</p>
            <p>{t("brand.youthCenter")}</p>
          </div>
          <div className="intro-brand-reveal">
            <div className="intro-mark">
              <Image src={moubadirLogo} alt={t("ui.splash.title")} width={112} height={150} priority />
              <span />
            </div>
            <h1>{t("ui.splash.title")}</h1>
            <p>{t("ui.splash.subtitle")}</p>
          </div>
        </div>
        <div className="intro-progress" aria-hidden="true"><span /></div>
      </main>
    );
  }
  if (loading) {
    return (
      <main className="loading-screen" aria-label={t("ui.splash.loading")} aria-busy="true">
        <section className="loading-card">
          <div className="loading-logo"><Image src={moubadirLogo} alt="" width={68} height={68} /></div>
          <div className="loading-skeleton long" />
          <div className="loading-skeleton short" />
          <div className="loading-skeleton long" />
        </section>
      </main>
    );
  }
  if (!user || (registrationPending && !profile)) return <AuthPage />;
  return <Dashboard />;
}
