"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import AuthPage from "@/components/AuthPage";
import Dashboard from "@/components/Dashboard";
import { useAuth } from "@/context/AuthContext";

export default function Home() {
  const { user, profile, loading } = useAuth();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 1800);
    return () => window.clearTimeout(timer);
  }, []);

  if (showSplash) {
    return (
      <main className="intro-splash" aria-label="مرحباً في مبادر">
        <div className="intro-mark">
          <Image src="/logo.jpg" alt="مبادر" width={116} height={116} priority />
          <span />
        </div>
        <h1>مبادر</h1>
        <p>معاً نصنع الأثر</p>
        <div className="intro-progress" aria-hidden="true"><span /></div>
      </main>
    );
  }
  if (loading) {
    return (
      <main className="loading-screen" aria-label="جارٍ تحميل المنصة" aria-busy="true">
        <section className="loading-card">
          <div className="loading-logo"><Image src="/logo.jpg" alt="" width={68} height={68} /></div>
          <div className="loading-skeleton long" />
          <div className="loading-skeleton short" />
          <div className="loading-skeleton long" />
        </section>
      </main>
    );
  }
  if (!user || !profile) return <AuthPage />;
  return <Dashboard />;
}
