"use client";

import { useEffect, useState } from "react";
import { Bell, ChevronDown, Home, LogOut, Medal, Moon, Settings, Sun, Trash2, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { addDoc, collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, where } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import LanguagePicker from "@/components/LanguagePicker";
import AnimatedButton from "@/components/AnimatedButton";
import OpportunityCard from "@/components/OpportunityCard";
import DigitalVolunteerCard from "@/components/DigitalVolunteerCard";

const demoOpportunities = [
  { id:"1", title:"حملة تنظيف محيط وادي سوق أهراس", category:"بيئة", location:"سوق أهراس، الجزائر", date:"28 نوفمبر 2026", spots:18, image:"https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=900&q=80", isFull:false },
  { id:"2", title:"دعم الأطفال في مخيمات الصيف", category:"تعليم", location:"عنابة، الجزائر", date:"5 ديسمبر 2026", spots:0, image:"https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=900&q=80", isFull:true },
  { id:"3", title:"توزيع الطعام للأسر المحتاجة", category:"إغاثة", location:"قسنطينة، الجزائر", date:"12 ديسمبر 2026", spots:32, image:"https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=900&q=80", isFull:false }
];

export default function Dashboard() {
  const { user, profile, logout, deleteAccount } = useAuth();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [opportunities, setOpportunities] = useState(demoOpportunities);
  const [monthlyLeader, setMonthlyLeader] = useState(null);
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
  const now = new Date();
  const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const userId = user?.uid;
  useEffect(() => {
    window.sessionStorage.removeItem("moubadir-profile-notice");
  }, []);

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
    return () => {
      volunteersUnsub();
      opportunitiesUnsub();
      registrationsUnsub();
      suggestionsUnsub();
    };
  }, []);

  useEffect(() => {
    if (!firebaseEnabled || !userId) return undefined;
    const handleError = (error) => setNotificationError(error.message);
    const unsubscribeScores = onSnapshot(
      query(collection(db, "monthlyScores"), where("monthId", "==", monthId)),
      (snapshot) => {
        const leader = snapshot.docs
          .map((item) => item.data())
          .filter((item) => Number(item.points) > 0)
          .sort((left, right) => Number(right.points) - Number(left.points))[0];
        setMonthlyLeader(leader || null);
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

  const submitChallenge = async (event) => {
    event.preventDefault();
    if (!challengeProof.trim()) return;
    const submission = {
      challengeTitle: "تحدي الأسبوع - إنجاز تطوعي سريع",
      proofText: challengeProof.trim(),
      userId: userId,
      userName: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
      points: 10,
      status: "pending",
      createdAt: serverTimestamp(),
    };
    if (firebaseEnabled) await addDoc(collection(db, "challengeSubmissions"), submission);
    setChallengeProof("");
  };

  const submitSuggestion = async (event) => {
    event.preventDefault();
    if (!suggestionTitle.trim()) return;
    const record = {
      title: suggestionTitle.trim(),
      authorId: user?.uid,
      authorName: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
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
      if (!suggestionSnap.exists()) throw new Error("الاقتراح غير موجود.");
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
    <div className="app-shell">
      <header className="navbar">
        <Link href="/" className="nav-logo"><Image src="/logo.jpg" alt="Rise & Lead" width={62} height={62} /></Link>
        <nav>
          <Link href="/" className="active"><Home size={17} />{t("common.home")}</Link>
          <Link href="#opportunities">{t("common.opportunities")}</Link>
          <Link href="/settings">الإعدادات</Link>
          <Link href="/admin">{t("common.admin")}</Link>
        </nav>
        <div className="nav-actions">
          <LanguagePicker compact />
          <button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الليلي"}>
            {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <div className="notifications-wrapper">
            <button className="icon-button" onClick={() => setNotificationsOpen((open) => !open)} aria-label={t("common.notifications")} aria-expanded={notificationsOpen}>
              <Bell size={20} />{notifications.length > 0 && <span />}
            </button>
            {notificationsOpen && (
              <div className="notification-panel" dir="rtl">
                <h3>{t("common.notifications")}</h3>
                {notificationError && <p className="notification-error">تعذر تحميل التحديثات: {notificationError}</p>}
                {notifications.length === 0
                  ? <p className="notification-empty">لا توجد إشعارات جديدة.</p>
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
              aria-label="قائمة حساب المتطوع"
            >
              {profile?.photoURL ? <Image src={profile.photoURL} alt="" width={38} height={38} unoptimized /> : <UserRound size={20} />}
              <strong>{profile?.name || "متطوع"}</strong>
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
                  <span>الولاية: {profile?.wilaya || "غير محدد"}</span>
                  <span>النقاط: {profile?.points ?? 0}</span>
                  <span>المشاركات: {personalRegistrations.length}</span>
                </div>
                {Array.isArray(profile?.participationActivities) && profile.participationActivities.length > 0 && (
                  <div className="profile-menu-participations">
                    <strong>مشاركتي في المبادرات</strong>
                    {profile.participationActivities.slice(0, 4).map((activity) => (
                      <span key={activity.opportunityId || activity.title}>{activity.title}</span>
                    ))}
                  </div>
                )}
                <Link href="/settings" onClick={() => setProfileMenuOpen(false)}>تغيير كلمة السر والإعدادات</Link>
                <button type="button" onClick={logout}><LogOut size={16} />تسجيل الخروج</button>
                <button
                  type="button"
                  className="profile-delete"
                  onClick={async () => {
                    if (window.confirm("هل تريد حذف حسابك نهائياً؟ لا يمكن التراجع عن هذا الإجراء.")) {
                      try { await deleteAccount(); } catch (error) { setNotificationError(error.message); }
                    }
                  }}
                ><Trash2 size={16} />حذف الحساب نهائياً</button>
              </div>
            )}
          </div>
        </div>
      </header>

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
          <aside className="volunteer-card-column">
            <DigitalVolunteerCard user={user} profile={profile} />
            <div className="monthly-leader digital-id-monthly">
              <div><Medal size={20} /><h3>لوحة الشرف الأسبوعية والشهرية</h3></div>
              {monthlyLeader
                ? <p><strong>{monthlyLeader.name || "متطوع"}</strong><span>{monthlyLeader.points} نقطة</span></p>
                : <p className="monthly-leader-empty">لم تُسجل نقاط هذا الشهر بعد.</p>}
            </div>
          </aside>
        </section>

        <section className="volunteer-strip">
          <div><span className="strip-icon"><UserRound /></span><div><b>{t("common.volunteer")}</b><p>شارك بخبراتك، اربح الأثر وارفع مجتمعك.</p></div></div>
          <AnimatedButton>أبدأ رحلتك التطوعية</AnimatedButton>
        </section>

        <section className="impact-stats" aria-label="إحصاءات الأثر الجماعي">
          <article className="impact-stat"><strong>{firebaseEnabled ? liveStats.volunteers : "120+"}</strong><span>متطوع مسجل</span></article>
          <article className="impact-stat"><strong>{firebaseEnabled ? liveStats.initiatives : opportunities.length}</strong><span>مبادرة نشطة</span></article>
          <article className="impact-stat"><strong>{firebaseEnabled ? liveStats.impact : "340+"}</strong><span>فرصة أثر محقق</span></article>
        </section>

        <section id="opportunities" className="opportunities">
          <div className="section-heading"><div><span>المشاركة تصنع الفرق</span><h2>{t("common.opportunities")}</h2></div><Link href="#opportunities">عرض الكل ←</Link></div>
          <div className="opportunity-grid">
            {opportunities.map((opportunity) => <OpportunityCard key={opportunity.id} opportunity={opportunity} />)}
          </div>
        </section>

        <section className="suggestions-section challenge-section">
          <div className="section-heading">
            <div><span>إنجاز سريع يصنع فرقاً</span><h2>التحدي الأسبوعي</h2></div>
          </div>
          <form onSubmit={submitChallenge} className="suggestion-form">
            <input value={challengeProof} onChange={(event) => setChallengeProof(event.target.value)} placeholder="أرسل رابط إثبات الإنجاز أو وصفه المختصر" required />
            <AnimatedButton type="submit">رفع الإثبات للمراجعة</AnimatedButton>
          </form>
          {challengeSubmissions.map((item) => (
            <p className="challenge-status" key={item.id}>
              {item.status === "approved" ? "تم اعتماد التحدي ومنح النقاط" : item.status === "rejected" ? "تم رفض الإثبات" : "إثباتك قيد مراجعة الأدمن"}
            </p>
          ))}
        </section>

        <section className="suggestions-section">
          <div className="section-heading"><div><span>صوتك يصنع المبادرة</span><h2>اقترح مبادرة</h2></div><button type="button" className="animated-button" onClick={() => setSuggestionOpen((open) => !open)}>اقتراح جديد</button></div>
          {suggestionOpen && (
            <form onSubmit={submitSuggestion} className="suggestion-form">
              <input value={suggestionTitle} onChange={(event) => setSuggestionTitle(event.target.value)} placeholder="ما المبادرة التي تريد اقتراحها؟" required />
              <AnimatedButton type="submit">نشر الاقتراح</AnimatedButton>
            </form>
          )}
          <div className="suggestion-grid">
            {suggestions.map((suggestion) => (
              <article className="suggestion-card" key={suggestion.id}>
                <h3>{suggestion.title}</h3>
                <p>بقلم {suggestion.authorName || "متطوع"}</p>
                <button type="button" onClick={() => voteSuggestion(suggestion)} disabled={suggestion.supportedBy?.includes(userId)}>
                  {suggestion.supportedBy?.includes(userId) ? "تم التأييد" : `تأييد • ${suggestion.votes || 0}`}
                </button>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer>
        <Image src="/logo.jpg" alt="Rise & Lead" width={48} height={48} />
        <p>Copyright © 2026 by Ayan</p>
        <div><Link href="/policies">السياسات</Link><Link href="/contact">تواصل معنا</Link></div>
      </footer>

      <nav className="bottom-nav">
        <Link href="/" className="active"><Home /><span>{t("common.home")}</span></Link>
        <Link href="#opportunities"><Medal /><span>فرص</span></Link>
        <button onClick={() => { setNotificationsOpen(true); window.scrollTo({ top:0, behavior:"smooth" }); }}><Bell /><span>{t("common.notifications")}</span></button>
        <Link href="/admin"><Settings /><span>{t("common.admin")}</span></Link>
      </nav>
    </div>
  );
}
