"use client";

import { useEffect, useState } from "react";
import { Bell, Camera, ChevronDown, Home, LogOut, Medal, Moon, Settings, Smartphone, Sun, Trash2, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import moubadirLogo from "../../LOGO.png";
import { addDoc, collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import AnimatedButton from "@/components/AnimatedButton";
import OpportunityCard from "@/components/OpportunityCard";
import DigitalVolunteerCard from "@/components/DigitalVolunteerCard";
import InstitutionalTopbar from "@/components/InstitutionalTopbar";
import SuggestionCard from "@/components/SuggestionCard";
import QrScannerModal from "@/components/QrScannerModal";
import { isPlatformAdmin } from "@/lib/admin";
import { getVisibleSuggestions } from "@/lib/suggestions";
import ministryLogo from "../../leadr.png";
import youthLeadersLogo from "../../DZ_young.png";
import youthCenterLogo from "../../dar_chabab.png";

const demoOpportunities = (t) => [
  { id:"1", title:t("ui.dashboard.demoCleanup"), category:t("ui.dashboard.demoEnvironment"), location:t("ui.dashboard.demoSoukAhras"), date:"2026-11-28", spots:18, image:"https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=900&q=80", isFull:false },
  { id:"2", title:t("ui.dashboard.demoChildren"), category:t("ui.dashboard.demoEducation"), location:t("ui.dashboard.demoAnnaba"), date:"2026-12-05", spots:0, image:"https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=900&q=80", isFull:true },
  { id:"3", title:t("ui.dashboard.demoFood"), category:t("ui.dashboard.demoRelief"), location:t("ui.dashboard.demoConstantine"), date:"2026-12-12", spots:32, image:"https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=900&q=80", isFull:false }
];

const qrFeedbackCopy = {
  ar: { scan:"ماسح QR", processing:"جارٍ التحقق من الرمز وإضافة النقاط...", invalid:"رمز QR غير صالح أو غير مفعّل.", duplicate:"تم استرداد هذا الرمز مسبقاً ولا يمكن استخدامه مرة أخرى.", core:"الأعضاء الأساسيون غير مؤهلين لاسترداد نقاط QR.", success:"تمت إضافة {points} نقطة إلى رصيدك.", unavailable:"استرداد النقاط متاح عند الاتصال بقاعدة Firestore.", failed:"تعذر إضافة النقاط. حاول مجدداً." },
  en: { scan:"Scan QR", processing:"Verifying the code and adding points...", invalid:"This QR code is invalid or inactive.", duplicate:"You have already redeemed this code.", core:"Core members are not eligible to redeem QR points.", success:"{points} points were added to your balance.", unavailable:"Point redemption requires a Firestore connection.", failed:"Unable to add points. Please try again." },
  fr: { scan:"Scanner QR", processing:"Vérification du code et ajout des points...", invalid:"Ce code QR est invalide ou inactif.", duplicate:"Vous avez déjà utilisé ce code.", core:"Les membres principaux ne peuvent pas échanger de points QR.", success:"{points} points ont été ajoutés à votre solde.", unavailable:"L’échange de points nécessite une connexion Firestore.", failed:"Impossible d’ajouter les points. Réessayez." },
};

const getInitiativeTimestamp = (initiative) => {
  const date = initiative.date?.toDate?.() || (initiative.date ? new Date(initiative.date) : null);
  const dateTimestamp = date?.getTime?.();
  if (Number.isFinite(dateTimestamp) && dateTimestamp > 0) return dateTimestamp;
  const createdAt = initiative.createdAt?.toDate?.() || (initiative.createdAt ? new Date(initiative.createdAt) : null);
  const createdTimestamp = createdAt?.getTime?.();
  return Number.isFinite(createdTimestamp) ? createdTimestamp : 0;
};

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
  const { language, t } = useLanguage();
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
      image:record.images?.[0] || moubadirLogo.src,
      images:record.images || [],
      description:record.description,
      achievementReport:record.achievementReport,
      taggedVolunteers:record.taggedVolunteers || [],
      participants:record.taggedVolunteers || [],
      completedInitiativeId:record.id,
    }));
  const completedInitiatives = [...publicCompletedInitiatives, ...legacyCompletedInitiatives]
    .sort((left, right) => getInitiativeTimestamp(right) - getInitiativeTimestamp(left));
  const visibleUpcomingOpportunities = showAllOpportunities ? upcomingOpportunities : upcomingOpportunities.slice(0, 4);
  const visibleCompletedInitiatives = showAllCompleted ? completedInitiatives : completedInitiatives.slice(0, 3);
  const [monthlyWinners, setMonthlyWinners] = useState([]);
  const [monthlyWinnerConfig, setMonthlyWinnerConfig] = useState(null);
  const [monthlySectionVisible, setMonthlySectionVisible] = useState(true);
  const [privateNotifications, setPrivateNotifications] = useState([]);
  const [broadcastNotifications, setBroadcastNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [liveStats, setLiveStats] = useState({ volunteers: 0, initiatives: 0, impact: 0 });
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(firebaseEnabled);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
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
  const [coreMembers, setCoreMembers] = useState([]);
  const [challengeTitle, setChallengeTitle] = useState("");
  const [challengeDate, setChallengeDate] = useState("");
  const [challengeImages, setChallengeImages] = useState([]);
  const [challengeError, setChallengeError] = useState("");
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrFeedback, setQrFeedback] = useState(null);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [activeView, setActiveView] = useState("home");
  const [isAdmin] = useState(() => isPlatformAdmin(user, profile));
  const now = new Date();
  const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const userId = user?.uid;
  const visibleSuggestions = getVisibleSuggestions(suggestions, { isAdmin, userId });
  const addChallengeLabel = language === "fr" ? "Ajouter un défi" : language === "en" ? "Add challenge" : "إضافة تحدي";
  const qrCopy = qrFeedbackCopy[language] || qrFeedbackCopy.ar;
  const coreMemberIdSet = new Set(coreMembers.map((member) => member.uid));
  const coreMemberNames = new Set(coreMembers
    .map((member) => `${member.name || ""} ${member.surname || ""}`.trim().toLowerCase())
    .filter(Boolean));
  const isCoreEntrant = (entry) => coreMemberIdSet.has(entry.uid)
    || coreMemberNames.has(String(entry.name || "").trim().toLowerCase());
  const storedProfileTitle = String(profile?.customTitle || profile?.roleTitle || "").trim();
  const profileTitle = storedProfileTitle && storedProfileTitle !== "متطوع"
    ? storedProfileTitle
    : t("ui.core.defaultTitle");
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
    const coreMembersUnsub = onSnapshot(
      collection(db, "coreMembers"),
      (snap) => setCoreMembers(snap.docs.map((item) => ({ uid:item.id, ...item.data() }))),
      (error) => setNotificationError(error.message)
    );
    const opportunitiesUnsub = onSnapshot(collection(db, "opportunities"), (snap) =>
      setLiveStats((current) => ({ ...current, initiatives: snap.size }))
    );
    const registrationsUnsub = onSnapshot(collection(db, "registrations"), (snap) =>
      setLiveStats((current) => ({ ...current, impact: snap.size }))
    );
    const suggestionsUnsub = onSnapshot(
      collection(db, "suggestions"),
      (snap) => {
        setSuggestions(snap.docs.map((item) => ({ id:item.id, ...item.data() })));
        setSuggestionsError("");
        setSuggestionsLoading(false);
      },
      (error) => {
        setSuggestionsError(error.message);
        setSuggestionsLoading(false);
      }
    );
    const challengesUnsub = onSnapshot(query(collection(db, "weeklyChallenges"), orderBy("createdAt", "desc")), (snap) =>
      setWeeklyChallenges(snap.docs.map((item) => ({ id:item.id, ...item.data() })))
    );
    return () => {
      volunteersUnsub();
      coreMembersUnsub();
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
          .sort((left, right) => Number(right.points) - Number(left.points));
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

  useEffect(() => {
    if (!firebaseEnabled || !userId) return undefined;
    const unsubscribeWinners = onSnapshot(
      doc(db, "monthlyWinners", monthId),
      (snapshot) => setMonthlyWinnerConfig(snapshot.exists() ? snapshot.data() : null),
      (error) => setNotificationError(error.message)
    );
    const unsubscribeSettings = onSnapshot(
      doc(db, "monthlyWinnerSettings", "current"),
      (snapshot) => setMonthlySectionVisible(snapshot.exists() ? snapshot.data().visible !== false : true),
      (error) => setNotificationError(error.message)
    );
    return () => {
      unsubscribeWinners();
      unsubscribeSettings();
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
      if (profile?.isCoreMember === true) throw new Error(t("ui.core.notEligibleChallenges"));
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
      setChallengeOpen(false);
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

  const redeemQrPoints = async (rawValue) => {
    setQrScannerOpen(false);
    setQrFeedback({ type:"info", text:qrCopy.processing });
    try {
      if (!user?.uid || !profile) throw new Error(qrCopy.invalid);
      if (!firebaseEnabled) throw new Error(qrCopy.unavailable);
      let payload;
      try {
        payload = JSON.parse(rawValue);
      } catch {
        throw new Error(qrCopy.invalid);
      }
      const allowedPoints = [1, 5, 10, 20, 50];
      if (
        payload?.type !== "moubadir-points"
        || payload.version !== 1
        || !allowedPoints.includes(payload.points)
        || payload.codeId !== `points-${payload.points}`
        || typeof payload.token !== "string"
      ) {
        throw new Error(qrCopy.invalid);
      }

      const userRef = doc(db, "users", user.uid);
      const redemptionRef = doc(db, "users", user.uid, "qrRedemptions", payload.codeId);
      await runTransaction(db, async (transaction) => {
        const [userSnapshot, redemptionSnapshot] = await Promise.all([
          transaction.get(userRef),
          transaction.get(redemptionRef),
        ]);
        if (!userSnapshot.exists()) throw new Error(qrCopy.invalid);
        if (userSnapshot.data().isCoreMember === true) throw new Error(qrCopy.core);
        if (redemptionSnapshot.exists()) throw new Error(qrCopy.duplicate);
        const currentPoints = Number(userSnapshot.data().points || 0);
        transaction.update(userRef, {
          points:currentPoints + payload.points,
          updatedAt:serverTimestamp(),
        });
        transaction.set(redemptionRef, {
          type:"moubadir-points-redemption",
          userId:user.uid,
          qrCodeId:payload.codeId,
          points:payload.points,
          token:payload.token,
          createdAt:serverTimestamp(),
        });
      });
      setQrFeedback({
        type:"success",
        text:qrCopy.success.replace("{points}", String(payload.points)),
      });
    } catch (error) {
      console.error("Unable to redeem QR points.", error);
      const message = error.code === "permission-denied" ? qrCopy.invalid : error.message || qrCopy.failed;
      setQrFeedback({ type:"error", text:message });
    }
  };

  return (
    <div className={`app-shell${mobilePreview ? " is-mobile-preview" : ""}`} id="top">
      <InstitutionalTopbar />
      <header className="navbar">
        <Link href="/" className="nav-brand"><Image src={moubadirLogo} alt="" width={54} height={54} /><strong>مبادر</strong></Link>
        <nav aria-label={t("suggestions.mainNavigation")}>
          <Link href="/" className={activeView === "home" ? "active" : ""} onClick={navigateHome}><Home size={17} />{t("common.home")}</Link>
          <Link href="/#opportunities" onClick={navigateToSection("opportunities")}>{t("ui.dashboard.latest")}</Link>
          <Link href="#my-card" className={activeView === "my-card" ? "active" : ""} onClick={navigateToCard}>{t("ui.dashboard.myCard")}</Link>
          <Link href="/settings">{t("ui.dashboard.settings")}</Link>
        </nav>
        <div className="nav-actions">
          {user?.uid && profile && profile.isCoreMember !== true && (
            <button type="button" className="icon-button qr-scan-trigger" onClick={() => {
              setQrFeedback(null);
              setQrScannerOpen(true);
            }} aria-label={qrCopy.scan}>
              <Camera size={19} /><b>{qrCopy.scan}</b>
            </button>
          )}
          {profile?.isCoreMember === true && <span className="core-member-inline-notice" role="status">{t("ui.core.notEligibleQr")}</span>}
          <button type="button" className="icon-button mobile-preview-toggle" onClick={() => setMobilePreview((value) => !value)} aria-pressed={mobilePreview} aria-label={mobilePreview ? t("ui.dashboard.stopPreview") : t("ui.dashboard.previewMobile")}>
            <Smartphone size={19} /><span className="mobile-preview-label">{mobilePreview ? t("ui.dashboard.normalView") : t("ui.dashboard.previewMobile")}</span>
          </button>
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
                    <span>{profileTitle}</span>
                    {profile?.isCoreMember === true && <span className="core-member-badge">{t("ui.core.memberBadge")}</span>}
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
                {isAdmin && <Link href="/admin" onClick={() => setProfileMenuOpen(false)}>{t("ui.dashboard.admin")}</Link>}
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
          {qrFeedback && <p className={`qr-feedback ${qrFeedback.type}`} role="status">{qrFeedback.text}</p>}
          {profileNotice && <p className="profile-save-warning" role="status">{profileNotice}</p>}
          <section className="hero-section">
            <div className="hero-banner">
              <Image
                src="/hero-banner.jpg"
                alt=""
                fill
                priority
                sizes="(max-width: 900px) 100vw, 820px"
                className="hero-banner-image"
              />
              <div className="hero-content">
                <span>{t("hero.eyebrow")}</span>
                <h1>{t("hero.title").split("\n").map((line) => <span key={line}>{line}<br /></span>)}</h1>
                <AnimatedButton onClick={() => document.querySelector("#opportunities")?.scrollIntoView({ behavior:"smooth" })}>{t("hero.action")}</AnimatedButton>
              </div>
            </div>
          </section>
          {monthlySectionVisible && (() => {
            const winners = Array.isArray(monthlyWinnerConfig?.winners)
              ? monthlyWinnerConfig.winners.filter((winner) => !winner.hidden && !isCoreEntrant(winner))
              : monthlyWinners.filter((winner) => !isCoreEntrant(winner)).slice(0, 3);
            const leaders = Array.isArray(monthlyWinnerConfig?.leaders)
              ? monthlyWinnerConfig.leaders.filter((leader) => !leader.hidden && !isCoreEntrant(leader))
              : monthlyWinners.filter((leader) => !isCoreEntrant(leader)).slice(0, 3);
            const positionLabel = (position, index) => (
              [t("ui.dashboard.first"), t("ui.dashboard.second"), t("ui.dashboard.third")][Number(position || index + 1) - 1]
                || String(position || index + 1)
            );
            return (
              <div className="monthly-leader digital-id-monthly">
                <div><span className="monthly-winner-badge"><Medal size={20} /></span><h3>{t("ui.dashboard.monthlyWinners")}</h3></div>
                {winners.length > 0
                  ? winners.map((winner, index) => (
                    <p key={winner.uid || `${winner.name}-${index}`}>
                      <strong>{positionLabel(winner.position, index)} · {winner.name || t("ui.dashboard.volunteer")}</strong>
                      <span>{winner.points} {t("ui.dashboard.pointsUnit")}</span>
                      {winner.uid && <button type="button" className="certificate-download" onClick={() => downloadMonthlyCertificate(winner, positionLabel(winner.position, index))}>{t("ui.dashboard.downloadCertificate")}</button>}
                    </p>
                  ))
                  : <p className="monthly-leader-empty">{t("ui.dashboard.noScores")}</p>}
                <div className="monthly-leaders-heading"><Medal size={17} /><h3>{t("ui.dashboard.monthlyLeaders")}</h3></div>
                {leaders.length > 0
                  ? leaders.map((leader, index) => (
                    <p key={leader.uid || `${leader.name}-${index}`}>
                      <strong>{positionLabel(leader.position, index)} · {leader.name || t("ui.dashboard.volunteer")}</strong>
                      <span>{leader.points} {t("ui.dashboard.pointsUnit")}</span>
                    </p>
                  ))
                  : <p className="monthly-leader-empty">{t("ui.dashboard.noScores")}</p>}
                {winners.length > 0 && !winners.some((winner) => winner.uid === userId) && <p className="next-month-message">{t("ui.dashboard.betterNextTime")}</p>}
              </div>
            );
          })()}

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
            {completedInitiatives.length > 3 && (
              <button type="button" className="section-show-all" onClick={() => setShowAllCompleted((value) => !value)}>
                {showAllCompleted ? t("ui.dashboard.showLess") : t("suggestions.more")}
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
            {profile?.isCoreMember === true
              ? <p className="core-member-challenge-notice" role="status">{t("ui.core.notEligibleChallenges")}</p>
              : <button type="button" className="animated-button" onClick={() => setChallengeOpen(true)}>{addChallengeLabel}</button>}
          </div>
          {challengeOpen && profile?.isCoreMember !== true && (
          <div className="modal-backdrop challenge-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setChallengeOpen(false);
          }}>
          <form onSubmit={submitChallenge} className="opportunity-modal challenge-modal">
            <button type="button" className="modal-close" onClick={() => setChallengeOpen(false)} aria-label={t("suggestions.cancelEdit")}>×</button>
            <h2>{addChallengeLabel}</h2>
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
          </div>
          )}
          {challengeError && <p className="form-error" role="alert">{challengeError}</p>}
          {challengeSubmissions.map((item) => (
            <p className="challenge-status" key={item.id}>
              {item.status === "approved" ? t("ui.dashboard.challengeApproved") : item.status === "rejected" ? t("ui.dashboard.challengeRejected") : t("ui.dashboard.challengePending")}
            </p>
          ))}
          <div className="weekly-challenge-grid">
            {weeklyChallenges
              .filter((challenge) => challenge.status === "approved" || !challenge.status)
              .filter((challenge) => !coreMemberIdSet.has(challenge.userId))
              .slice(0, 3)
              .map((challenge) => (
              <article className="weekly-challenge-card" key={challenge.id}>
                <h3>{challenge.challengeTitle}</h3>
                <p>{challenge.userName} · {challenge.wilaya || t("ui.dashboard.algeria")} · {challenge.challengeDate}</p>
                <div>{(challenge.images || []).map((image, index) => <Image key={index} src={image} alt={`${t("ui.dashboard.challengePhotoAlt")} ${challenge.challengeTitle}`} width={140} height={100} unoptimized />)}</div>
                <div className="challenge-more">
                  <Link href="/challenges" className="section-show-all">{t("suggestions.more")}</Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="suggestions" className="suggestions-section">
          <div className="section-heading">
            <div><span>{t("ui.dashboard.suggestionEyebrow")}</span><h2>{t("ui.dashboard.suggestionTitle")}</h2></div>
            <div className="suggestion-heading-actions">
              {visibleSuggestions.length > 3 && (
                <button
                  type="button"
                  className="section-show-all"
                  onClick={() => setShowAllSuggestions((showAll) => !showAll)}
                  aria-expanded={showAllSuggestions}
                >
                  {showAllSuggestions ? t("ui.dashboard.showLess") : t("suggestions.more")}
                </button>
              )}
              <Link href="/suggestions" className="section-show-all">{t("suggestions.allTitle")}</Link>
              <button type="button" className="animated-button" onClick={() => setSuggestionOpen((open) => !open)}>{t("ui.dashboard.newSuggestion")}</button>
            </div>
          </div>
          {suggestionOpen && (
            <form onSubmit={submitSuggestion} className="suggestion-form">
              <input value={suggestionTitle} onChange={(event) => setSuggestionTitle(event.target.value)} placeholder={t("ui.dashboard.suggestionPlaceholder")} required />
              <AnimatedButton type="submit">{t("ui.dashboard.publishSuggestion")}</AnimatedButton>
            </form>
          )}
          {suggestionsError && (
            <p className="form-error" role="alert">{t("suggestions.loadError")}: {suggestionsError}</p>
          )}
          {suggestionsLoading ? (
            <p className="empty-section" aria-live="polite">{t("suggestions.loading")}</p>
          ) : visibleSuggestions.length > 0 ? (
            <div className="suggestion-grid">
              {(showAllSuggestions ? visibleSuggestions : visibleSuggestions.slice(0, 3)).map((suggestion) => (
                <SuggestionCard
                  key={suggestion.id}
                  suggestion={suggestion}
                  userId={userId}
                  userName={`${profile?.name || ""} ${profile?.surname || ""}`.trim()}
                  isAdmin={isAdmin}
                  t={t}
                  onVote={voteSuggestion}
                  onDeleted={(id) => setSuggestions((items) => items.filter((item) => item.id !== id))}
                />
              ))}
            </div>
          ) : <p className="empty-section">{t("suggestions.empty")}</p>}
        </section>
        </main>
      )}

      <footer className="site-footer">
        <div className="footer-main">
          <section className="footer-brand">
            <Image src={moubadirLogo} alt="مبادر" width={74} height={100} />
            <p>{t("footer.platformDescription")}</p>
          </section>
          <section className="footer-link-column">
            <h2>{t("footer.institutions")}</h2>
            <span>{t("brand.republic")}</span>
            <span>{t("brand.ministry")}</span>
            <span>{t("brand.youthOffice")}</span>
            <span>{t("brand.youthLeaders")}</span>
            <span>{t("brand.youthCenter")}</span>
          </section>
          <section className="footer-link-column">
            <h2>{t("footer.platformLinks")}</h2>
            <Link href="/">{t("common.home")}</Link>
            <Link href="/#opportunities">{t("ui.dashboard.latest")}</Link>
            <Link href="/suggestions">{t("suggestions.allTitle")}</Link>
            <Link href="/policies">{t("ui.dashboard.footerPolicies")}</Link>
            <Link href="/contact">{t("ui.dashboard.contact")}</Link>
          </section>
          <section className="footer-social-column">
            <h2>{t("footer.followUs")}</h2>
            <p>{t("footer.socialDescription")}</p>
            <div className="footer-social-links">
              <a href="https://www.facebook.com/share/1E7PAArLo5/" target="_blank" rel="noreferrer" aria-label="Facebook">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" />
                </svg>
              </a>
              <a href="https://www.instagram.com/_moubadir?bqrl=MXhrZno5eTVldXY1NA==" target="_blank" rel="noreferrer" aria-label="Instagram">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="18" cy="6" r="1" fill="currentColor" stroke="none" />
                </svg>
              </a>
            </div>
          </section>
        </div>
        <section className="footer-partners">
          <h2>{t("footer.partners")}</h2>
          <div className="footer-partner-logos">
            <div className="footer-partner-logo">
              <Image src={ministryLogo} alt={t("brand.ministry")} width={66} height={66} />
              <span>{t("brand.ministry")}</span>
            </div>
            <div className="footer-partner-logo">
              <Image src={youthLeadersLogo} alt={t("brand.youthLeaders")} width={66} height={66} />
              <span>{t("brand.youthLeaders")}</span>
            </div>
            <div className="footer-partner-logo">
              <Image src={youthCenterLogo} alt={t("brand.youthCenter")} width={66} height={66} />
              <span>{t("brand.youthCenter")}</span>
            </div>
          </div>
        </section>
        <div className="footer-bottom">
          <p>© 2026 مبادر · Copyright by Ayan</p>
          <button type="button" onClick={() => window.scrollTo({ top:0, behavior:"smooth" })}>{t("footer.backToTop")} ↑</button>
        </div>
      </footer>

      <nav className="bottom-nav" aria-label={t("suggestions.mainNavigation")}>
        <Link href="/" className={activeView === "home" ? "active" : ""} onClick={navigateHome}><Home /><span>{t("common.home")}</span></Link>
        <Link href="/#opportunities" onClick={navigateToSection("opportunities")}><Medal /><span>{t("ui.dashboard.latest")}</span></Link>
        <Link href="#my-card" className={activeView === "my-card" ? "active" : ""} onClick={navigateToCard}><UserRound /><span>{t("ui.dashboard.myCard")}</span></Link>
        <Link href="/settings"><Settings /><span>{t("ui.dashboard.settings")}</span></Link>
      </nav>
      {qrScannerOpen && <QrScannerModal language={language} onClose={() => setQrScannerOpen(false)} onScan={redeemQrPoints} />}
    </div>
  );
}
