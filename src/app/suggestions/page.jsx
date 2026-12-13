"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Home, Settings, UserRound } from "lucide-react";
import { collection, doc, onSnapshot, runTransaction } from "firebase/firestore";
import moubadirLogo from "../../../LOGO.png";
import { db, firebaseEnabled } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { isPlatformAdmin } from "@/lib/admin";
import AuthPage from "@/components/AuthPage";
import InstitutionalTopbar from "@/components/InstitutionalTopbar";
import SuggestionCard from "@/components/SuggestionCard";

export default function SuggestionsPage() {
  const { user, profile, loading } = useAuth();
  const { t } = useLanguage();
  const [suggestions, setSuggestions] = useState([]);
  const [error, setError] = useState("");
  const isAdmin = isPlatformAdmin(user, profile);
  const userId = user?.uid;

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    return onSnapshot(
      collection(db, "suggestions"),
      (snapshot) => setSuggestions(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (loadError) => setError(loadError.message)
    );
  }, []);

  const visibleSuggestions = suggestions
    .filter((suggestion) => isAdmin || suggestion.status === "approved" || !suggestion.status || suggestion.authorId === userId)
    .sort((left, right) => (right.createdAt?.toDate?.().getTime() || 0) - (left.createdAt?.toDate?.().getTime() || 0));

  const voteSuggestion = async (suggestion) => {
    if (!firebaseEnabled || suggestion.supportedBy?.includes(userId)) return;
    await runTransaction(db, async (transaction) => {
      const suggestionRef = doc(db, "suggestions", suggestion.id);
      const suggestionSnap = await transaction.get(suggestionRef);
      if (!suggestionSnap.exists()) throw new Error(t("ui.dashboard.suggestionMissing"));
      const data = suggestionSnap.data();
      const supporters = data.supportedBy || [];
      if (supporters.includes(userId)) return;
      transaction.update(suggestionRef, {
        votes: Number(data.votes || 0) + 1,
        supportedBy: [...supporters, userId],
      });
    });
  };

  if (loading) {
    return <main className="loading-screen" aria-busy="true"><div className="loading-card" /></main>;
  }
  if (!user || !profile) return <AuthPage />;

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
        <section className="suggestions-section">
          <div className="section-heading">
            <div>
              <span>{t("ui.dashboard.suggestionEyebrow")}</span>
              <h1>{t("suggestions.allTitle")}</h1>
              <p>{t("suggestions.allDescription")}</p>
            </div>
            <Link href="/" className="animated-button">{t("suggestions.returnHome")}</Link>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {visibleSuggestions.length > 0 ? (
            <div className="suggestion-grid">
              {visibleSuggestions.map((suggestion) => (
                <SuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  userId={userId}
                  userName={`${profile.name || ""} ${profile.surname || ""}`.trim()}
                  isAdmin={isAdmin}
                  t={t}
                  onVote={voteSuggestion}
                  onDeleted={(id) => setSuggestions((items) => items.filter((item) => item.id !== id))}
                />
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
