"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Home, Settings, UserRound } from "lucide-react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import moubadirLogo from "../../../LOGO.png";
import { db, firebaseEnabled } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import AuthPage from "@/components/AuthPage";
import InstitutionalTopbar from "@/components/InstitutionalTopbar";

export default function ChallengesPage() {
  const { user, profile, loading } = useAuth();
  const { t } = useLanguage();
  const [challenges, setChallenges] = useState([]);
  const [coreMemberIds, setCoreMemberIds] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    return onSnapshot(
      query(collection(db, "weeklyChallenges"), orderBy("createdAt", "desc")),
      (snapshot) => setChallenges(snapshot.docs.map((item) => ({ id:item.id, ...item.data() }))),
      (loadError) => setError(loadError.message)
    );
  }, []);

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    return onSnapshot(
      collection(db, "coreMembers"),
      (snapshot) => setCoreMemberIds(snapshot.docs.map((item) => item.id)),
      (loadError) => setError(loadError.message)
    );
  }, []);

  if (loading) return <main className="loading-screen" aria-busy="true"><div className="loading-card" /></main>;
  if (!user || !profile) return <AuthPage />;

  const visibleChallenges = challenges
    .filter((challenge) => challenge.status === "approved" || !challenge.status)
    .filter((challenge) => !coreMemberIds.includes(challenge.userId));

  return (
    <div className="app-shell">
      <InstitutionalTopbar />
      <header className="navbar suggestions-navbar">
        <Link href="/" className="nav-brand">
          <Image src={moubadirLogo} alt="" width={50} height={50} />
          <strong>مبادر</strong>
        </Link>
        <nav aria-label={t("suggestions.mainNavigation")}>
          <Link href="/"><Home size={17} />{t("common.home")}</Link>
          <Link href="/#opportunities">{t("ui.dashboard.latest")}</Link>
          <Link href="/#my-card"><UserRound size={17} />{t("ui.dashboard.myCard")}</Link>
          <Link href="/settings"><Settings size={17} />{t("ui.dashboard.settings")}</Link>
        </nav>
      </header>
      <main className="dashboard suggestions-directory">
        <section className="suggestions-section challenge-section">
          <div className="section-heading">
            <div>
              <span>{t("ui.dashboard.weeklyEyebrow")}</span>
              <h1>{t("ui.dashboard.weeklyChallenge")}</h1>
            </div>
            <Link href="/" className="animated-button">{t("suggestions.returnHome")}</Link>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {visibleChallenges.length > 0 ? (
            <div className="weekly-challenge-grid">
              {visibleChallenges.map((challenge) => (
                <article className="weekly-challenge-card" key={challenge.id}>
                  <h3>{challenge.challengeTitle}</h3>
                  <p>{challenge.userName} · {challenge.wilaya || t("ui.dashboard.algeria")} · {challenge.challengeDate}</p>
                  <div>
                    {(challenge.images || []).map((image, index) => (
                      <Image key={index} src={image} alt={`${t("ui.dashboard.challengePhotoAlt")} ${challenge.challengeTitle}`} width={140} height={100} unoptimized />
                    ))}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-section">{t("suggestions.empty")}</p>
          )}
        </section>
      </main>
      <nav className="bottom-nav" aria-label={t("suggestions.mainNavigation")}>
        <Link href="/"><Home /><span>{t("common.home")}</span></Link>
        <Link href="/#opportunities"><span>{t("ui.dashboard.latest")}</span></Link>
        <Link href="/#my-card"><UserRound /><span>{t("ui.dashboard.myCard")}</span></Link>
        <Link href="/settings"><Settings /><span>{t("ui.dashboard.settings")}</span></Link>
      </nav>
    </div>
  );
}
