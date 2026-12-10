"use client";

import { useEffect, useState } from "react";
import { Bell, ChevronDown, Home, LogOut, Medal, Moon, Settings, Smartphone, Sun, Trash2, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { addDoc, collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import LanguagePicker from "@/components/LanguagePicker";
import AnimatedButton from "@/components/AnimatedButton";
import OpportunityCard from "@/components/OpportunityCard";
import DigitalVolunteerCard from "@/components/DigitalVolunteerCard";
import { isPlatformAdmin } from "@/lib/admin";

const demoOpportunities = (t) => [
  { id:"1", title:t("ui.dashboard.demoCleanup"), category:t("ui.dashboard.demoEnvironment"), location:t("ui.dashboard.demoSoukAhras"), date:"2026-11-28", spots:18, image:"https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=900&q=80", isFull:false },
  { id:"2", title:t("ui.dashboard.demoChildren"), category:t("ui.dashboard.demoEducation"), location:t("ui.dashboard.demoAnnaba"), date:"2026-12-05", spots:0, image:"https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=900&q=80", isFull:true },
  { id:"3", title:t("ui.dashboard.demoFood"), category:t("ui.dashboard.demoRelief"), location:t("ui.dashboard.demoConstantine"), date:"2026-12-12", spots:32, image:"https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=900&q=80", isFull:false }
];

const compressChallengeImage = (file, t) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  const image = new window.Image();
  reader.onerror = () => reject(new Error(t("ui.dashboard.readChallengeImage")));
  reader.onload = () => {
    image.onerror = () => reject(new Error(t("ui.dashboard.unsupportedChallengeImage")));
    image.onload = () => {
      const scale = Math.min(1, 720 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error(t("ui.dashboard.compressChallengeImages")));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let quality = 0.62;
      let dataUrl = canvas.toDataURL("image/jpeg", quality);
      while (dataUrl.length > 150000 && quality > 0.3) {
        quality -= 0.08;
        dataUrl = canvas.toDataURL("image/jpeg", quality);
      }
      if (dataUrl.length > 150000) {
        reject(new Error(t("ui.dashboard.challengeImageTooLarge")));
        return;
      }
      resolve(dataUrl);
    };
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

export default function Dashboard() {
  const { user, profile, logout, deleteAccount } = useAuth();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [opportunities, setOpportunities] = useState([]);
  const displayedOpportunities = firebaseEnabled ? opportunities : demoOpportunities(t);
  const [completedRecords, setCompletedRecords] = useState([]);
  const [showAllOpportunities, setShowAllOpportunities] = useState(false);
  const [showAllCompleted, setShowAllCompleted] = useState(false);
  const upcomingOpportunities = (firebaseEnabled ? opportunities : demoOpportunities(t))
    .filter((opportunity) => opportunity.isCompleted !== true)
    .filter((opportunity) => opportunity.isHidden !== true);
  const publicCompletedInitiatives = (firebaseEnabled ? opportunities : [])
    .filter((opportunity) => opportunity.isCompleted === true)
    .filter((opportunity) => opportunity.isHidden !== true);
  const legacyCompletedInitiatives = (firebaseEnabled ? completedRecords : [])
    .filter((record) => !publicCompletedInitiatives.some((item) => item.completedInitiativeId === record.id))
    .map((record) => ({
      id:`completed-${record.id}`,
      title:record.title,
      category:record.category,
      location:record.location,
      date:record.date,
      startTime:record.time,
      spots:0,
      isFull:true,
      isCompleted:true,
      isHidden:false,
      image:record.images?.[0] || "/logo.jpg",
      images:record.images || [],
      description:record.description,
      achievementReport:record.achievementReport,
      taggedVolunteers:record.taggedVolunteers || [],
      participants:record.taggedVolunteers || [],
      completedInitiativeId:record.id,
    }));
  const completedInitiatives = [...publicCompletedInitiatives, ...legacyCompletedInitiatives];
  const visibleUpcomingOpportunities = showAllOpportunities ? upcomingOpportunities : upcomingOpportunities.slice(0, 4);
  const visibleCompletedInitiatives = showAllCompleted ? completedInitiatives : completedInitiatives.slice(0, 4);
  const [monthlyWinners, setMonthlyWinners] = useState([]);
  const [privateNotifications, setPrivateNotifications] = useState([]);
  const [broadcastNotifications, setBroadcastNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [liveStats, setLiveStats] = useState({ volunteers: 0, initiatives: 0, impact: 0 });
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [suggestionTitle, setSuggestionTitle] = useState("");
  const [personalRegistrations, setPersonalRegistrations] = useState([]);
  const [profileNotice] = useState(() =>
    typeof window !== "undefined" ? window.sessionStorage.getItem("moubadir-profile-notice") || "" : ""
  );
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [challengeProof, setChallengeProof] = useState("");
  const [challengeSubmissions, setChallengeSubmissions] = useState([]);
  const [weeklyChallenges, setWeeklyChallenges] = useState([]);
  const [challengeTitle, setChallengeTitle] = useState("");
  const [challengeDate, setChallengeDate] = useState("");
  const [challengeImages, setChallengeImages] = useState([]);
  const [challengeError, setChallengeError] = useState("");
  const [mobilePreview, setMobilePreview] = useState(false);
  const [activeView, setActiveView] = useState("home");
  const [isAdmin] = useState(() => isPlatformAdmin(user, profile));
  const now = new Date();
  const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const userId = user?.uid;
  useEffect(() => {
    window.sessionStorage.removeItem("moubadir-profile-notice");
  }, []);

  useEffect(() => {
    const syncView = () => setActiveView(window.location.hash === "#my-card" ? "my-card" : "home");
    syncView();
    window.addEventListener("hashchange", syncView);
    return () => window.removeEventListener("hashchange", syncView);
  }, []);

  const navigateHome = (event) => {
    event.preventDefault();
    setActiveView("home");
    if (window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    window.scrollTo({ top:0, behavior:"smooth" });
  };

  const navigateToCard = (event) => {
    event.preventDefault();
    setActiveView("my-card");
    if (window.location.hash !== "#my-card") window.history.pushState(null, "", "#my-card");
    window.scrollTo({ top:0, behavior:"smooth" });
  };

  const navigateToSection = (sectionId) => (event) => {
    event.preventDefault();
    setActiveView("home");
    window.history.pushState(null, "", `/#${sectionId}`);
    window.setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior:"smooth" }), 0);
  };

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    return onSnapshot(
      query(collection(db, "opportunities"), orderBy("createdAt", "desc")),
      (snapshot) => setOpportunities(snapshot.docs
        .map((item) => ({ id:item.id, ...item.data() }))
        .filter((item) => item.isHidden !== true)),
      (error) => setNotificationError(error.message)
    );
  }, []);

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    return onSnapshot(
      collection(db, "completedInitiatives"),
      (snapshot) => setCompletedRecords(snapshot.docs.map((item) => ({ id:item.id, ...item.data() }))),
      (error) => setNotificationError(error.message)
    );
  }, []);

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    const volunteersUnsub = onSnapshot(collection(db, "users"), (snap) =>
      setLiveStats((current) => ({ ...current, volunteers: snap.size }))
    );
    const opportunitiesUnsub = onSnapshot(collection(db, "opportunities"), (snap) =>
      setLiveStats((current) => ({ ...current, initiatives: snap.size }))
    );
    const registrationsUnsub = onSnapshot(collection(db, "registrations"), (snap) =>
      setLiveStats((current) => ({ ...current, impact: snap.size }))
    );
    const suggestionsUnsub = onSnapshot(query(collection(db, "suggestions"), orderBy("votes", "desc")), (snap) =>
      setSuggestions(snap.docs.map((item) => ({ id:item.id, ...item.data() })))
    );
    const challengesUnsub = onSnapshot(query(collection(db, "weeklyChallenges"), orderBy("createdAt", "desc")), (snap) =>
      setWeeklyChallenges(snap.docs.map((item) => ({ id:item.id, ...item.data() })))
    );
    return () => {
      volunteersUnsub();
      opportunitiesUnsub();
      registrationsUnsub();
      suggestionsUnsub();
      challengesUnsub();
    };
  }, []);

  useEffect(() => {
    if (!firebaseEnabled || !userId) return undefined;
    const handleError = (error) => setNotificationError(error.message);
    const unsubscribeScores = onSnapshot(
      query(collection(db, "monthlyScores"), where("monthId", "==", monthId)),
      (snapshot) => {
        const winners = snapshot.docs
          .map((item) => item.data())
          .filter((item) => Number(item.points) > 0)
          .sort((left, right) => Number(right.points) - Number(left.points))
          .slice(0, 3);
        setMonthlyWinners(winners);
      },
      handleError
    );
    const unsubscribePrivate = onSnapshot(
      query(collection(db, "notifications"), where("recipientId", "==", userId), orderBy("createdAt", "desc")),
      (snapshot) => setPrivateNotifications(snapshot.docs.map((item) => ({ id:item.id, ...item.data() }))),
      handleError
    );
    const unsubscribeBroadcast = onSnapshot(
      query(collection(db, "notifications"), where("recipientId", "==", "all"), orderBy("createdAt", "desc")),
      (snapshot) => setBroadcastNotifications(snapshot.docs.map((item) => ({ id:item.id, ...item.data() }))),
      handleError
    );
    const unsubscribeRegistrations = onSnapshot(
      query(collection(db, "registrations"), where("userId", "==", userId)),
      (snapshot) => setPersonalRegistrations(snapshot.docs.map((item) => ({ id:item.id, ...item.data() }))),
      handleError
    );
    const unsubscribeChallenges = onSnapshot(
      query(collection(db, "challengeSubmissions"), where("userId", "==", userId)),
      (snapshot) => setChallengeSubmissions(snapshot.docs.map((item) => ({ id:item.id, ...item.data() }))),
      handleError
    );
    return () => {
      unsubscribeScores();
      unsubscribePrivate();
      unsubscribeBroadcast();
      unsubscribeRegistrations();
      unsubscribeChallenges();
    };
  }, [userId, monthId]);

  const notifications = [...privateNotifications, ...broadcastNotifications]
    .sort((left, right) => (right.createdAt?.toDate?.().getTime() || 0) - (left.createdAt?.toDate?.().getTime() || 0))
    .slice(0, 20);

  const downloadMonthlyCertificate = (winner, position) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 800;
    const context = canvas.getContext("2d");
    if (!context) {
      setNotificationError(t("ui.dashboard.certificateError"));
      return;
    }
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#064e3b");
    gradient.addColorStop(1, "#0d9488");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#fbbf24";
    context.lineWidth = 12;
    context.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);
    context.textAlign = "center";
    context.fillStyle = "#ffffff";
    context.font = "bold 62px Cairo, Arial";
    context.fillText(t("ui.dashboard.certificateTitle"), canvas.width / 2, 205);
    context.font = "bold 36px Cairo, Arial";
    context.fillText(`${t("ui.dashboard.position")} ${position}`, canvas.width / 2, 300);
    context.font = "bold 46px Cairo, Arial";
    context.fillText(winner.name || t("ui.dashboard.volunteer"), canvas.width / 2, 410);
    context.font = "28px Cairo, Arial";
    context.fillText(t("ui.dashboard.certificateMessage"), canvas.width / 2, 510);
    context.fillText(`${monthId} · ${winner.points} ${t("ui.dashboard.pointsUnit")}`, canvas.width / 2, 585);
    const link = document.createElement("a");
    link.download = `moubadir-certificate-${winner.uid || position}-${monthId}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const submitChallenge = async (event) => {
    event.preventDefault();
    setChallengeError("");
    try {
      if (!challengeTitle.trim() || !challengeDate || challengeImages.length === 0) {
        throw new Error(t("ui.dashboard.challengeRequired"));
      }
      const publicChallengeId = String(Date.now());
      const submission = {
        challengeTitle: challengeTitle.trim(),
        challengeDate,
        images: challengeImages,
        proofText: challengeProof.trim(),
        userId: userId,
        userName: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
        photoURL: profile?.photoURL || "",
        wilaya: profile?.wilaya || "",
        points: 10,
        status: "pending",
        createdAt: serverTimestamp(),
      };
      if (firebaseEnabled) {
        const batch = writeBatch(db);
        const publicRef = doc(collection(db, "weeklyChallenges"));
        const reviewRef = doc(collection(db, "challengeSubmissions"));
        batch.set(publicRef, submission);
        batch.set(reviewRef, { ...submission, publicChallengeId:publicRef.id });
        await batch.commit();
      } else {
        setWeeklyChallenges((items) => [{ id:publicChallengeId, ...submission, createdAt:null }, ...items]);
      }
      setChallengeTitle("");
      setChallengeDate("");
      setChallengeImages([]);
      setChallengeProof("");
    } catch (error) {
      setChallengeError(error.message || t("ui.dashboard.challengeSubmitError"));
    }
  };

  const submitSuggestion = async (event) => {
    event.preventDefault();
    if (!suggestionTitle.trim()) return;
    const record = {
      title: suggestionTitle.trim(),
      authorId: user?.uid,
      authorName: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
      authorPhoto: profile?.photoURL || "",
      authorWilaya: profile?.wilaya || "",
      votes: 0,
      supportedBy: [],
      status: "pending",
      createdAt: serverTimestamp(),
    };
    if (firebaseEnabled) await addDoc(collection(db, "suggestions"), record);
    else setSuggestions((items) => [{ id:String(Date.now()), ...record, createdAt:null }, ...items]);
    setSuggestionTitle("");
    setSuggestionOpen(false);
  };

  const voteSuggestion = async (suggestion) => {
    if (!firebaseEnabled) {
      setSuggestions((items) => items.map((item) => item.id === suggestion.id
        ? { ...item, votes:Number(item.votes || 0) + (item.supportedBy?.includes(userId) ? 0 : 1),
            supportedBy:[...(item.supportedBy || []), userId].filter(Boolean) }
        : item));
      return;
    }
    if (suggestion.supportedBy?.includes(userId)) return;
    await runTransaction(db, async (transaction) => {
      const suggestionRef = doc(db, "suggestions", suggestion.id);
      const suggestionSnap = await transaction.get(suggestionRef);
      if (!suggestionSnap.exists()) throw new Error(t("ui.dashboard.suggestionMissing"));
      const data = suggestionSnap.data();
      const supporters = data.supportedBy || [];
      if (supporters.includes(userId)) return;
      transaction.update(suggestionRef, {
        votes:Number(data.votes || 0) + 1,
        supportedBy:[...supporters, userId],
      });
    });
  };

  return (
    <div className={`app-shell${mobilePreview ? " is-mobile-preview" : ""}`}>
      <header className="navbar">
        <Link href="/" className="nav-logo"><Image src="/logo.jpg" alt="Rise & Lead" width={62} height={62} /></Link>
        <nav>
          <Link href="/" className={activeView === "home" ? "active" : ""} onClick={navigateHome}><Home size={17} />{t("common.home")}</Link>
          <Link href="/#opportunities" onClick={navigateToSection("opportunities")}>{t("ui.dashboard.latest")}</Link>
          <Link href="#my-card" className={activeView === "my-card" ? "active" : ""} onClick={navigateToCard}>{t("ui.dashboard.myCard")}</Link>
          <Link href="/settings">{t("ui.dashboard.settings")}</Link>
          {isAdmin && <Link href="/admin">{t("ui.dashboard.admin")}</Link>}
        </nav>
        <div className="nav-actions">
          <button type="button" className="icon-button mobile-preview-toggle" onClick={() => setMobilePreview((value) => !value)} aria-pressed={mobilePreview} aria-label={mobilePreview ? t("ui.dashboard.stopPreview") : t("ui.dashboard.previewMobile")}>
            <Smartphone size={19} /><span className="mobile-preview-label">{mobilePreview ? t("ui.dashboard.normalView") : t("ui.dashboard.previewMobile")}</span>
          </button>
          <LanguagePicker compact />
          <button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? t("ui.dashboard.lightMode") : t("ui.dashboard.darkMode")}>
            {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <div className="notifications-wrapper">
            <button className="icon-button" onClick={() => setNotificationsOpen((open) => !open)} aria-label={t("common.notifications")} aria-expanded={notificationsOpen}>
              <Bell size={20} />{notifications.length > 0 && <span />}
            </button>
            {notificationsOpen && (
              <div className="notification-panel" dir="rtl">
                <h3>{t("common.notifications")}</h3>
                {notificationError && <p className="notification-error">{t("ui.dashboard.notificationLoadError")}: {notificationError}</p>}
                {notifications.length === 0
                  ? <p className="notification-empty">{t("ui.dashboard.noNotifications")}</p>
                  : notifications.map((notification) => (
                    <article key={notification.id}>
                      <strong>{notification.title}</strong>
                      <p>{notification.message}</p>
                    </article>
                  ))}
              </div>
            )}
          </div>
          <div className="profile-menu-wrapper">
            <button
              type="button"
              className="nav-profile profile-menu-trigger"
              onClick={() => setProfileMenuOpen((open) => !open)}
              aria-expanded={profileMenuOpen}
              aria-label={t("ui.dashboard.accountMenu")}
            >
              {profile?.photoURL ? <Image src={profile.photoURL} alt="" width={38} height={38} unoptimized /> : <UserRound size={20} />}
              <strong>{profile?.name || t("ui.dashboard.volunteer")}</strong>
              <ChevronDown size={14} />
            </button>
            {profileMenuOpen && (
              <div className="profile-menu-panel" dir="rtl">
                <div className="profile-menu-user">
                  <div className="profile-menu-avatar">
                    {profile?.photoURL ? <Image src={profile.photoURL} alt="" fill sizes="58px" unoptimized /> : <UserRound />}
                  </div>
                  <div>
                    <strong>{profile?.name} {profile?.surname}</strong>
                    <span>{profile?.serialNumber || "MBD-2026-0000"}</span>
                  </div>
                </div>
                <div className="profile-menu-details">
                  <span>{t("ui.dashboard.wilaya")}: {profile?.wilaya || t("ui.dashboard.undefined")}</span>
                  <span>{t("ui.dashboard.points")}: {profile?.points ?? 0}</span>
                  <span>{t("ui.dashboard.participations")}: {personalRegistrations.length}</span>
                </div>
                {Array.isArray(profile?.participationActivities) && profile.participationActivities.length > 0 && (
                  <div className="profile-menu-participations">
                    <strong>{t("ui.dashboard.myParticipations")}</strong>
                    {profile.participationActivities.slice(0, 4).map((activity) => (
                      <span key={activity.opportunityId || activity.title}>{activity.title}</span>
                    ))}
                  </div>
                )}
                <Link href="/settings" onClick={() => setProfileMenuOpen(false)}>{t("ui.dashboard.editSettings")}</Link>
                <button type="button" onClick={logout}><LogOut size={16} />{t("ui.dashboard.logout")}</button>
                <button
                  type="button"
                  className="profile-delete"
                  onClick={async () => {
                    if (window.confirm(t("ui.dashboard.deleteAccountConfirm"))) {
                      try { await deleteAccount(); } catch (error) { setNotificationError(error.message); }
                    }
                  }}
                ><Trash2 size={16} />{t("ui.dashboard.deleteAccount")}</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {activeView === "my-card" ? (
        <main className="dashboard my-card-page">
          <section id="my-card" className="my-card-section">
            <div className="section-heading"><div><span>{t("ui.dashboard.digitalCard")}</span><h1>{t("ui.dashboard.myCard")}</h1></div></div>
            <DigitalVolunteerCard user={user} profile={profile} />
          </section>
        </main>
      ) : (
        <main className="dashboard">
          {profileNotice && <p className="profile-save-warning" role="status">{profileNotice}</p>}
          <section className="hero-section">
            <div className="hero-banner">
              <div className="hero-content">
                <span>{t("hero.eyebrow")}</span>
                <h1>{t("hero.title").split("\n").map((line) => <span key={line}>{line}<br /></span>)}</h1>
                <AnimatedButton onClick={() => document.querySelector("#opportunities")?.scrollIntoView({ behavior:"smooth" })}>{t("hero.action")}</AnimatedButton>
              </div>
              <div className="hero-art"><div className="person">▲</div><div className="art-ring" /></div>
            </div>
          </section>
          <div className="monthly-leader digital-id-monthly">
            <div><Medal size={20} /><h3>{t("ui.dashboard.monthlyWinners")}</h3></div>
            {monthlyWinners.length > 0
              ? monthlyWinners.map((winner, index) => (
                <p key={winner.uid || winner.name}>
                  <strong>{[t("ui.dashboard.first"), t("ui.dashboard.second"), t("ui.dashboard.third")][index]} · {winner.name || t("ui.dashboard.volunteer")}</strong>
                  <span>{winner.points} {t("ui.dashboard.pointsUnit")}</span>
                  <button type="button" className="certificate-download" onClick={() => downloadMonthlyCertificate(winner, [t("ui.dashboard.first"), t("ui.dashboard.second"), t("ui.dashboard.third")][index])}>{t("ui.dashboard.downloadCertificate")}</button>
                </p>
              ))
              : <p className="monthly-leader-empty">{t("ui.dashboard.noScores")}</p>}
            {monthlyWinners.length > 0 && !monthlyWinners.some((winner) => winner.uid === userId) && <p className="next-month-message">{t("ui.dashboard.betterNextTime")}</p>}
          </div>

          <section className="volunteer-strip">
          <div><span className="strip-icon"><UserRound /></span><div><b>{t("common.volunteer")}</b><p>{t("ui.dashboard.volunteerPitch")}</p></div></div>
          <AnimatedButton>{t("ui.dashboard.beginJourney")}</AnimatedButton>
          </section>

        <section className="impact-stats" aria-label={t("ui.dashboard.impactStats")}>
          <article className="impact-stat"><strong>{firebaseEnabled ? liveStats.volunteers : "120+"}</strong><span>{t("ui.dashboard.registeredVolunteers")}</span></article>
          <article className="impact-stat"><strong>{firebaseEnabled ? liveStats.initiatives : displayedOpportunities.length}</strong><span>{t("ui.dashboard.activeInitiatives")}</span></article>
          <article className="impact-stat"><strong>{firebaseEnabled ? liveStats.impact : "340+"}</strong><span>{t("ui.dashboard.impactOpportunities")}</span></article>
        </section>

        <section id="opportunities" className="opportunities">
          <div className="section-heading"><div><span>{t("ui.dashboard.participationMakesDifference")}</span><h2>{t("ui.dashboard.latest")}</h2></div>
            {upcomingOpportunities.length > 4 && (
              <button type="button" className="section-show-all" onClick={() => setShowAllOpportunities((value) => !value)}>
                {showAllOpportunities ? t("ui.dashboard.showLess") : t("ui.dashboard.showAll")}
              </button>
            )}
          </div>
          <div className="opportunity-grid">
            {visibleUpcomingOpportunities.map((opportunity) => <OpportunityCard key={opportunity.id} opportunity={opportunity} />)}
          </div>
        </section>

        <section id="completed-opportunities" className="opportunities completed-opportunities">
          <div className="section-heading"><div><span>{t("ui.dashboard.participationMakesDifference")}</span><h2>{t("ui.admin.completedInitiatives")}</h2></div>
            {completedInitiatives.length > 4 && (
              <button type="button" className="section-show-all" onClick={() => setShowAllCompleted((value) => !value)}>
                {showAllCompleted ? t("ui.dashboard.showLess") : t("ui.dashboard.showAll")}
              </button>
            )}
          </div>
          {completedInitiatives.length > 0 ? (
            <div className="opportunity-grid">
              {visibleCompletedInitiatives.map((opportunity) => <OpportunityCard key={opportunity.id} opportunity={opportunity} />)}
            </div>
          ) : (
            <p className="empty-section">{t("ui.admin.noneCompleted")}</p>
          )}
        </section>

        <section className="suggestions-section challenge-section">
          <div className="section-heading">
            <div><span>{t("ui.dashboard.weeklyEyebrow")}</span><h2>{t("ui.dashboard.weeklyChallenge")}</h2></div>
          </div>
          <form onSubmit={submitChallenge} className="suggestion-form">
            <input value={challengeTitle} onChange={(event) => setChallengeTitle(event.target.value)} placeholder={t("ui.dashboard.challengeTitle")} required />
            <input type="date" value={challengeDate} onChange={(event) => setChallengeDate(event.target.value)} required />
            <input type="file" accept="image/*" multiple required onChange={async (event) => {
              const files = Array.from(event.target.files || []);
              if (files.length > 4) {
                setChallengeError(t("ui.dashboard.challengeImageLimit"));
                event.target.value = "";
                return;
              }
              try {
                const images = await Promise.all(files.map((file) => compressChallengeImage(file, t)));
                setChallengeImages(images);
                setChallengeError("");
              } catch (error) {
                setChallengeError(error.message);
              }
            }} />
            <input value={challengeProof} onChange={(event) => setChallengeProof(event.target.value)} placeholder={t("ui.dashboard.proofPlaceholder")} />
            <AnimatedButton type="submit">{t("ui.dashboard.submitProof")}</AnimatedButton>
          </form>
          {challengeError && <p className="form-error" role="alert">{challengeError}</p>}
          {challengeSubmissions.map((item) => (
            <p className="challenge-status" key={item.id}>
              {item.status === "approved" ? t("ui.dashboard.challengeApproved") : item.status === "rejected" ? t("ui.dashboard.challengeRejected") : t("ui.dashboard.challengePending")}
            </p>
          ))}
          <div className="weekly-challenge-grid">
            {weeklyChallenges
              .filter((challenge) => challenge.status === "approved" || !challenge.status)
              .map((challenge) => (
              <article className="weekly-challenge-card" key={challenge.id}>
                <h3>{challenge.challengeTitle}</h3>
                <p>{challenge.userName} · {challenge.wilaya || t("ui.dashboard.algeria")} · {challenge.challengeDate}</p>
                <div>{(challenge.images || []).map((image, index) => <Image key={index} src={image} alt={`${t("ui.dashboard.challengePhotoAlt")} ${challenge.challengeTitle}`} width={140} height={100} unoptimized />)}</div>
              </article>
            ))}
          </div>
        </section>

        <section className="suggestions-section">
          <div className="section-heading"><div><span>{t("ui.dashboard.suggestionEyebrow")}</span><h2>{t("ui.dashboard.suggestionTitle")}</h2></div><button type="button" className="animated-button" onClick={() => setSuggestionOpen((open) => !open)}>{t("ui.dashboard.newSuggestion")}</button></div>
          {suggestionOpen && (
            <form onSubmit={submitSuggestion} className="suggestion-form">
              <input value={suggestionTitle} onChange={(event) => setSuggestionTitle(event.target.value)} placeholder={t("ui.dashboard.suggestionPlaceholder")} required />
              <AnimatedButton type="submit">{t("ui.dashboard.publishSuggestion")}</AnimatedButton>
            </form>
          )}
          <div className="suggestion-grid">
            {suggestions
              .filter((suggestion) => suggestion.authorId === userId || suggestion.status === "approved" || !suggestion.status)
              .map((suggestion) => (
              <article className="suggestion-card" key={suggestion.id}>
                <div className="suggestion-author">
                  {suggestion.authorPhoto
                    ? <Image src={suggestion.authorPhoto} alt="" width={38} height={38} unoptimized />
                    : <span>{suggestion.authorName?.[0] || "م"}</span>}
                  <div><strong>{suggestion.authorName || t("ui.dashboard.volunteer")}</strong><small>{suggestion.authorWilaya || t("ui.dashboard.volunteerLocationUnknown")}</small></div>
                </div>
                <h3>{suggestion.title}</h3>
                {suggestion.authorId === userId && suggestion.status && suggestion.status !== "approved" && (
                  <p className="challenge-status">
                    {suggestion.status === "rejected" ? t("ui.admin.rejected") : t("ui.admin.pendingApproval")}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => voteSuggestion(suggestion)}
                  disabled={suggestion.status === "pending" || suggestion.status === "rejected" || suggestion.supportedBy?.includes(userId)}
                >
                  {suggestion.status === "pending" ? t("ui.admin.pendingApproval")
                    : suggestion.status === "rejected" ? t("ui.admin.rejected")
                      : suggestion.supportedBy?.includes(userId) ? t("ui.dashboard.supported")
                        : `${t("ui.dashboard.support")} • ${suggestion.votes || 0}`}
                </button>
              </article>
            ))}
          </div>
        </section>
        </main>
      )}

      <footer>
        <Image src="/logo.jpg" alt="Rise & Lead" width={48} height={48} />
        <p>Copyright © 2026 by Ayan</p>
        <div><Link href="/policies">{t("ui.dashboard.footerPolicies")}</Link><Link href="/contact">{t("ui.dashboard.contact")}</Link></div>
      </footer>

      <nav className="bottom-nav" style={{ gridTemplateColumns:`repeat(${isAdmin ? 5 : 4}, minmax(0, 1fr))` }}>
        <Link href="/" className={activeView === "home" ? "active" : ""} onClick={navigateHome}><Home /><span>{t("common.home")}</span></Link>
        <Link href="/#completed-opportunities" onClick={navigateToSection("completed-opportunities")}><Medal /><span>{t("ui.admin.completedInitiatives")}</span></Link>
        <Link href="#my-card" className={activeView === "my-card" ? "active" : ""} onClick={navigateToCard}><UserRound /><span>{t("ui.dashboard.myCard")}</span></Link>
        <Link href="/settings"><Settings /><span>{t("ui.dashboard.settings")}</span></Link>
        {isAdmin && <Link href="/admin"><Settings /><span>{t("ui.dashboard.admin")}</span></Link>}
      </nav>
    </div>
  );
}
