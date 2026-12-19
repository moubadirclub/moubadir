"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import moubadirLogo from "../../../LOGO.png";
import Link from "next/link";
import { ArrowLeft, ClipboardList, Download, Eye, EyeOff, Lightbulb, Medal, Moon, Plus, QrCode, Search, ShieldCheck, Sun, Trash2, Upload, UserRound, Users, X } from "lucide-react";
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { auth, db, firebaseEnabled, storage } from "@/lib/firebase";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { sendPasswordResetEmail } from "firebase/auth";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import LanguagePicker from "@/components/LanguagePicker";
import { isPlatformAdmin } from "@/lib/admin";
import locations from "@/data/algeria_locations.json";
import QrManagementPanel from "@/components/QrManagementPanel";

const qrSectionCopy = {
  ar:{ title:"QR", description:"إنشاء رموز QR للنقاط وتنزيلها أو طباعتها." },
  en:{ title:"QR", description:"Create, download, and print point QR codes." },
  fr:{ title:"QR", description:"Créer, télécharger et imprimer des codes QR de points." },
};

const getCurrentMonthId = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const compressImageFile = (file, t) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  const image = new window.Image();
  reader.onerror = () => reject(new Error(t("ui.admin.imageReadError")));
  reader.onload = () => {
    image.onerror = () => reject(new Error(t("ui.admin.imageUnsupported")));
    image.onload = () => {
      const scale = Math.min(1, 720 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error(t("ui.admin.imageCompressError")));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let quality = 0.62;
      let dataUrl = canvas.toDataURL("image/jpeg", quality);
      while (dataUrl.length > 130000 && quality > 0.3) {
        quality -= 0.08;
        dataUrl = canvas.toDataURL("image/jpeg", quality);
      }
      if (dataUrl.length > 130000) {
        reject(new Error(t("ui.admin.imageTooLarge")));
        return;
      }
      resolve(dataUrl);
    };
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

export default function AdminPage() {
  const { user, profile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, t } = useLanguage();
  const tRef = useRef(t);
  const [opportunities, setOpportunities] = useState(() => firebaseEnabled ? [] : [
    { id:"d1", title:"حملة زراعة الأشجار", location:"الجزائر العاصمة", date:"2026-12-02", spots:25, isFull:false, isHidden:false },
    { id:"d2", title:"جمع التبرعات الشتوية", location:"قسنطينة", date:"2026-12-14", spots:0, isFull:true, isHidden:false }
  ]);
  const [volunteers, setVolunteers] = useState(() => firebaseEnabled ? [] : [
    { uid:"d1", name:"مريم", surname:"بن علي", email:"meryem@example.dz", birth:"2001-04-12", wilaya:"سوق أهراس", municipality:"سوق أهراس", daira:"سوق أهراس", acceptedTerms:true, points:0 },
    { uid:"d2", name:"يوسف", surname:"قاسمي", email:"youssef@example.dz", birth:"1998-09-20", wilaya:"عنابة", municipality:"عنابة", daira:"عنابة", acceptedTerms:true, points:0 }
  ]);
  const [registrations, setRegistrations] = useState(() => firebaseEnabled ? [] : [
    { id:"r1", opportunityTitle:"حملة زراعة الأشجار", name:"مريم بن علي", email:"meryem@example.dz", wilaya:"سوق أهراس", municipality:"سوق أهراس", registeredAt:"2026-11-20" },
    { id:"r2", opportunityTitle:"حملة زراعة الأشجار", name:"يوسف قاسمي", email:"youssef@example.dz", wilaya:"عنابة", municipality:"عنابة", registeredAt:"2026-11-21" }
  ]);
  const [query, setQuery] = useState("");
  const [wilayaFilter, setWilayaFilter] = useState("");
  const [coreMembersOnly, setCoreMembersOnly] = useState(false);
  const [memberTitleDrafts, setMemberTitleDrafts] = useState({});
  const [savingMemberId, setSavingMemberId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [awardTarget, setAwardTarget] = useState(null);
  const [awardAmount, setAwardAmount] = useState("10");
  const [awardReason, setAwardReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [form, setForm] = useState({ title:"", category:"بيئة", location:"", wilaya:"", daira:"", municipality:"", neighborhood:"", date:"", spots:"20", image:"", meetingPoint:"", meetingMapUrl:"", supplies:"", coordinatorPhone:"", startTime:"", description:"", achievementReport:"", taggedVolunteerIds:[], isFull:false });
  const [suggestions, setSuggestions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditQuery, setAuditQuery] = useState("");
  const [selectedOpportunityId, setSelectedOpportunityId] = useState("");
  const [teamSize, setTeamSize] = useState("20");
  const [challenges, setChallenges] = useState([]);
  const [volunteerTagQuery, setVolunteerTagQuery] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [section, setSection] = useState("");
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const [completedInitiatives, setCompletedInitiatives] = useState([]);
  const [completedFormOpen, setCompletedFormOpen] = useState(false);
  const [completedForm, setCompletedForm] = useState({ title:"", description:"", achievementReport:"", location:"", category:"", date:"", time:"", taggedVolunteerIds:[] });
  const [completedImages, setCompletedImages] = useState([]);
  const [winnerMonth, setWinnerMonth] = useState("");
  const [monthlyWinners, setMonthlyWinners] = useState([]);
  const [monthlyLeaders, setMonthlyLeaders] = useState([]);
  const [monthlySectionVisible, setMonthlySectionVisible] = useState(true);
  const [monthlyStatus, setMonthlyStatus] = useState("");
  const [monthlyDataLoaded, setMonthlyDataLoaded] = useState(!firebaseEnabled);

  const isAdmin = isPlatformAdmin(user, profile);
  const qrLabels = qrSectionCopy[language] || qrSectionCopy.ar;
  const selectedWilaya = locations.find((item) => item.name === form.wilaya);
  const selectedDaira = selectedWilaya?.dairas.find((item) => item.name === form.daira);
  const canSubmitOpportunity = Boolean(
    form.title.trim()
    && form.wilaya
    && form.daira
    && form.municipality
    && form.neighborhood.trim()
    && form.date
    && Number(form.spots) >= 1
    && (imageFile || isHttpUrl(form.image))
    && form.startTime
    && form.meetingPoint.trim()
    && (!editingId || form.category.trim())
  );
  const canSubmitCompletedInitiative = Boolean(
    completedForm.title.trim()
    && completedForm.location.trim()
    && completedForm.category.trim()
    && completedForm.date
    && completedForm.time
    && completedForm.description.trim()
    && completedForm.achievementReport.trim()
    && completedImages.length > 0
  );
  const canSubmitAward = Number(awardAmount) > 0 && awardReason.trim().length > 0;
  const localizedLocationName = (item) => {
    if (item.code === "unassigned") return t("admin.locations.unassignedDaira");
    if (language === "en") return item.nameEn || item.name;
    if (language === "fr") return item.nameFr || item.name;
    return item.name;
  };

  useEffect(() => {
    const readSection = () => setSection(new URLSearchParams(window.location.search).get("section") || "");
    readSection();
    window.addEventListener("popstate", readSection);
    return () => window.removeEventListener("popstate", readSection);
  }, []);

  const navigateSection = (nextSection) => {
    const url = nextSection ? `/admin?section=${encodeURIComponent(nextSection)}` : "/admin";
    window.history.pushState(null, "", url);
    setSection(nextSection);
  };

  const openOpportunityForm = () => {
    setEditingId(null);
    setActionError("");
    setForm({ title:"", category:"بيئة", location:"", wilaya:"", daira:"", municipality:"", neighborhood:"", date:"", spots:"20", image:"", meetingPoint:"", meetingMapUrl:"", supplies:"", coordinatorPhone:"", startTime:"", description:"", achievementReport:"", taggedVolunteerIds:[], isFull:false });
    setImageFile(null);
    setImagePreview("");
    setFormOpen(true);
  };

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setWinnerMonth(getCurrentMonthId()));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!winnerMonth) return undefined;
    if (!firebaseEnabled) {
      return undefined;
    }
    return onSnapshot(
      doc(db, "monthlyWinners", winnerMonth),
      (snapshot) => {
        const data = snapshot.exists() ? snapshot.data() : {};
        setMonthlyWinners(Array.isArray(data.winners) ? data.winners : []);
        setMonthlyLeaders(Array.isArray(data.leaders) ? data.leaders : []);
        setMonthlyDataLoaded(true);
        setMonthlyStatus("");
      },
      (error) => {
        setActionError(`${tRef.current("ui.extra.admin.monthlyLoadError")}: ${error.message}`);
        setMonthlyDataLoaded(true);
      }
    );
  }, [winnerMonth]);

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    return onSnapshot(
      doc(db, "monthlyWinnerSettings", "current"),
      (snapshot) => setMonthlySectionVisible(snapshot.exists() ? snapshot.data().visible !== false : true),
      (error) => setActionError(`${tRef.current("ui.extra.admin.monthlyLoadError")}: ${error.message}`)
    );
  }, []);

  useEffect(() => {
    if (!firebaseEnabled) return;
    const unsubscribeUsers = onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        const members = snapshot.docs.map((item) => ({ uid:item.id, ...item.data() }));
        setVolunteers(members);
        const missingClassification = snapshot.docs.filter((item) => {
          const data = item.data();
          return typeof data.customTitle !== "string"
            || !data.customTitle.trim()
            || typeof data.isCoreMember !== "boolean";
        });
        for (let offset = 0; offset < missingClassification.length; offset += 450) {
          const batch = writeBatch(db);
          missingClassification.slice(offset, offset + 450).forEach((item) => {
            const data = item.data();
            batch.update(doc(db, "users", item.id), {
              customTitle:typeof data.customTitle === "string" && data.customTitle.trim()
                ? data.customTitle.trim()
                : (typeof data.roleTitle === "string" && data.roleTitle.trim() ? data.roleTitle.trim() : "متطوع"),
              isCoreMember:data.isCoreMember === true,
            });
          });
          batch.commit().catch((error) =>
            setActionError(`${tRef.current("ui.extra.admin.errorLoad")}: ${error.message}`)
          );
        }
      },
      (error) => setActionError(`${tRef.current("ui.extra.admin.errorLoad")}: ${error.message}`)
    );
    (async () => {
      try {
        const [opportunitySnap, registrationSnap, suggestionSnap, auditSnap, challengeSubmissionSnap, completedSnap] = await Promise.all([
          getDocs(collection(db, "opportunities")),
          getDocs(collection(db, "registrations")),
          getDocs(collection(db, "suggestions")),
          getDocs(collection(db, "auditLogs")),
          getDocs(collection(db, "challengeSubmissions")),
          getDocs(collection(db, "completedInitiatives")),
        ]);
        setOpportunities(opportunitySnap.docs.map((item) => ({ id:item.id, ...item.data() })));
        const opportunityMap = Object.fromEntries(opportunitySnap.docs.map((item) => [item.id, item.data().title]));
        setRegistrations(registrationSnap.docs.map((item) => ({
          id:item.id,
          opportunityTitle:opportunityMap[item.data().opportunityId] || "فرصة غير محددة",
          email:item.data().email,
          ...item.data(),
        })));
        setSuggestions(suggestionSnap.docs
          .map((item) => ({ id:item.id, ...item.data() }))
          .sort((left, right) => Number(right.votes || 0) - Number(left.votes || 0)));
        setAuditLogs(auditSnap.docs
          .map((item) => ({ id:item.id, ...item.data() }))
          .sort((left, right) => (right.createdAt?.toMillis?.() || 0) - (left.createdAt?.toMillis?.() || 0)));
        setChallenges(challengeSubmissionSnap.docs.map((item) => ({ id:item.id, ...item.data() })));
        setCompletedInitiatives(completedSnap.docs.map((item) => ({ id:item.id, ...item.data() })));
      } catch (error) {
        setActionError(`${tRef.current("ui.extra.admin.errorLoad")}: ${error.message}`);
      }
    })();
    return () => unsubscribeUsers();
  }, []);

  const filtered = useMemo(() => volunteers.filter((item) => {
    const haystack = `${item.name || ""} ${item.surname || ""} ${item.email || ""}`.toLowerCase();
    return haystack.includes(query.toLowerCase())
      && (!wilayaFilter || item.wilaya === wilayaFilter)
      && (!coreMembersOnly || item.isCoreMember === true);
  }), [volunteers, query, wilayaFilter, coreMembersOnly]);
  const localizeAuditAction = (action) => {
    const labels = {
      "إضافة مبادرة":"addInitiative",
      "تعديل مبادرة":"editInitiative",
      "تعديل مبادرة وتقرير إنجاز":"editCompleted",
      "حذف مبادرة":"deleteInitiative",
      "إغلاق مبادرة":"closeRegistration",
      "فتح مبادرة":"openRegistration",
      "إخفاء مبادرة":"hideInitiative",
      "إظهار مبادرة":"showInitiative",
      "حذف حساب متطوع":"deleteVolunteer",
      "تعديل رصيد نقاط":"adjustPoints",
      "منح نقاط":"awardPoints",
      "تأكيد مشاركة وإصدار شهادة":"confirmParticipation",
      "قبول تسجيل تطوع":"acceptRegistration",
      "رفض تسجيل تطوع":"rejectRegistration",
      "توثيق مبادرة منجزة":"publishCompleted",
      "اعتماد تحدي سريع":"approveChallenge",
      "رفض تحدي سريع":"rejectChallenge",
      "حفظ فريق مبادرة":"saveTeam",
      "تسجيل اعتذار":"attendanceExcused",
      "تأكيد حضور":"attendancePresent",
      "تسجيل غياب":"attendanceAbsent",
      "فك تعليق":"liftSuspension",
    };
    const key = labels[action];
    return key ? t(`ui.extra.auditActions.${key}`) : action;
  };

  const writeAudit = async ({ action, targetId = "", targetName = "", reason = "" }) => {
    if (!firebaseEnabled) return;
    await addDoc(collection(db, "auditLogs"), {
      action,
      targetId,
      targetName,
      reason,
      adminId: user?.uid || "",
      adminName: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
      adminEmail: user?.email || "",
      createdAt: serverTimestamp(),
    });
  };

  const updateMonthlyEntry = (listName, index, field, value) => {
    const setEntries = listName === "winners" ? setMonthlyWinners : setMonthlyLeaders;
    setEntries((entries) => entries.map((entry, entryIndex) => (
      entryIndex === index ? { ...entry, [field]:value } : entry
    )));
  };

  const addMonthlyEntry = (listName) => {
    const setEntries = listName === "winners" ? setMonthlyWinners : setMonthlyLeaders;
    setEntries((entries) => [...entries, {
      name:"",
      position:entries.length + 1,
      points:0,
      uid:"",
      hidden:false,
    }]);
  };

  const removeMonthlyEntry = (listName, index) => {
    const setEntries = listName === "winners" ? setMonthlyWinners : setMonthlyLeaders;
    setEntries((entries) => entries.filter((_, entryIndex) => entryIndex !== index));
  };

  const saveMonthlyWinners = async () => {
    setMonthlyStatus("");
    setActionError("");
    if (!firebaseEnabled) {
      setActionError(t("ui.extra.admin.monthlyFirebaseRequired"));
      return;
    }
    const coreMemberIds = new Set(volunteers
      .filter((member) => member.isCoreMember === true)
      .map((member) => member.uid));
    const coreMemberNames = new Set(volunteers
      .filter((member) => member.isCoreMember === true)
      .map((member) => `${member.name || ""} ${member.surname || ""}`.trim().toLowerCase())
      .filter(Boolean));
    const cleanEntries = (entries) => entries
      .filter((entry) => entry.name?.trim())
      .map((entry, index) => ({
        name:entry.name.trim(),
        position:Math.max(1, Number(entry.position) || index + 1),
        points:Math.max(0, Number(entry.points) || 0),
        uid:entry.uid?.trim() || "",
        hidden:Boolean(entry.hidden),
      }))
      .filter((entry) => !coreMemberIds.has(entry.uid) && !coreMemberNames.has(entry.name.toLowerCase()));
    try {
      await setDoc(doc(db, "monthlyWinners", winnerMonth), {
        monthId:winnerMonth,
        winners:cleanEntries(monthlyWinners),
        leaders:cleanEntries(monthlyLeaders),
        source:"manual",
        updatedBy:user.uid,
        updatedAt:serverTimestamp(),
      }, { merge:true });
      setMonthlyStatus(t("ui.extra.admin.monthlySaved"));
    } catch (error) {
      setActionError(`${t("ui.extra.admin.monthlySaveError")}: ${error.message}`);
    }
  };

  const toggleMonthlySection = async () => {
    setActionError("");
    try {
      const visible = !monthlySectionVisible;
      if (firebaseEnabled) {
        await setDoc(doc(db, "monthlyWinnerSettings", "current"), {
          visible,
          updatedBy:user.uid,
          updatedAt:serverTimestamp(),
        }, { merge:true });
      } else {
        throw new Error(t("ui.extra.admin.monthlyFirebaseRequired"));
      }
      setMonthlySectionVisible(visible);
      setMonthlyStatus(t("ui.extra.admin.monthlySaved"));
    } catch (error) {
      setActionError(`${t("ui.extra.admin.monthlySaveError")}: ${error.message}`);
    }
  };

  const markAttendance = async (registration, attendanceStatus) => {
    setActionError("");
    try {
      const excused = attendanceStatus === "excused";
      const nextStreak = excused ? 0 : Number(registration.noShowStreak || 0) + 1;
      const suspensionUntil = !excused && nextStreak >= 2
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : (registration.suspensionUntil || null);
      if (firebaseEnabled) {
        await updateDoc(doc(db, "registrations", registration.id), {
          attendanceStatus,
          noShowStreak: nextStreak,
          attendanceUpdatedAt: serverTimestamp(),
        });
        if (suspensionUntil && !excused && nextStreak >= 2 && registration.userId) {
          await updateDoc(doc(db, "users", registration.userId), {
            suspendedUntil: suspensionUntil,
            suspensionReason: "غيابان متتاليان غير مبررين",
            updatedAt: serverTimestamp(),
          });
        }
        await writeAudit({
          action: excused ? "تسجيل اعتذار" : attendanceStatus === "present" ? "تأكيد حضور" : "تسجيل غياب",
          targetId: registration.userId || registration.id,
          targetName: registration.name || "",
          reason: excused ? "اعتذار مسبق مبرر" : attendanceStatus,
        });
      }
      setRegistrations((items) => items.map((item) => item.id === registration.id
        ? { ...item, attendanceStatus, noShowStreak: nextStreak }
        : item));
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorAttendance")}: ${error.message}`);
    }
  };

  const liftSuspension = async (item) => {
    setActionError("");
    try {
      if (firebaseEnabled) {
        await updateDoc(doc(db, "users", item.uid), {
          suspendedUntil: null,
          suspensionReason: "",
          updatedAt: serverTimestamp(),
        });
        await writeAudit({
          action: "فك تعليق",
          targetId: item.uid,
          targetName: `${item.name || ""} ${item.surname || ""}`.trim(),
          reason: "فك التعليق يدوياً من لوحة الإدارة",
        });
      }
      setVolunteers((items) => items.map((row) => row.uid === item.uid
        ? { ...row, suspendedUntil:null, suspensionReason:"" }
        : row));
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorLiftSuspension")}: ${error.message}`);
    }
  };

  const addOpportunity = async (event) => {
    event.preventDefault();
    setActionError("");
    try {
      let uploadedImage = form.image || "";
      if (imageFile) {
        if (storage) {
          const imageRef = ref(storage, `opportunities/${user.uid}-${Date.now()}-${imageFile.name}`);
          const snapshot = await uploadBytes(imageRef, imageFile, { contentType:imageFile.type });
          uploadedImage = await getDownloadURL(snapshot.ref);
        } else {
          uploadedImage = await compressImageFile(imageFile, t);
        }
      }
      if (!uploadedImage) throw new Error(t("admin.messages.coverRequired"));

      const taggedVolunteers = (form.taggedVolunteerIds || []).map((uid) => {
        const member = volunteers.find((item) => item.uid === uid);
        return {
          uid,
          name:member?.name || "",
          surname:member?.surname || "",
          photoURL:member?.photoURL || "",
          serialNumber:member?.serialNumber || "",
        };
      }).filter((item) => item.uid);

      const record = {
        ...form,
        location:[form.neighborhood, form.municipality, form.daira, form.wilaya].filter(Boolean).join("، ") || form.location,
        spots:Number(form.spots),
        image:uploadedImage || moubadirLogo.src,
        description:form.description || "",
        achievementReport:form.achievementReport || "",
        taggedVolunteerIds:taggedVolunteers.map((item) => item.uid),
        taggedVolunteers,
        participants:taggedVolunteers,
      };
      if (editingId) {
        if (firebaseEnabled) {
          const batch = writeBatch(db);
          batch.update(doc(db, "opportunities", editingId), { ...record, updatedAt:serverTimestamp() });
          taggedVolunteers.forEach((member) => {
            const volunteer = volunteers.find((item) => item.uid === member.uid);
            const activities = Array.isArray(volunteer?.participationActivities) ? volunteer.participationActivities : [];
            const activity = {
              opportunityId:editingId,
              title:record.title,
              location:record.location,
              date:record.date,
              image:record.image,
              description:record.achievementReport || record.description,
            };
            batch.set(doc(db, "users", member.uid), {
              participationActivities:[...activities.filter((item) => item.opportunityId !== editingId), activity],
              updatedAt:serverTimestamp(),
            }, { merge:true });
          });
          await batch.commit();
        }
        setOpportunities((items) => items.map((item) => item.id === editingId ? { ...item, ...record } : item));
        setEditingId(null);
        setFormOpen(false);
        setImageFile(null);
        setImagePreview("");
        await writeAudit({ action:"تعديل مبادرة وتقرير إنجاز", targetId:editingId, targetName:record.title, reason:"حفظ تفاصيل المبادرة والإشارات" });
        return;
      }
      const newRecord = { ...record, isHidden:false, publishedAt:serverTimestamp() };
      if (firebaseEnabled) {
        const opportunityRef = doc(collection(db, "opportunities"));
        const notificationRef = doc(collection(db, "notifications"));
        const batch = writeBatch(db);
        batch.set(opportunityRef, { ...newRecord, createdAt:serverTimestamp() });
        batch.set(notificationRef, {
          recipientId:"all",
          title:"فرصة تطوع جديدة",
          message:`تمت إضافة فرصة ${newRecord.title}${newRecord.location ? ` في ${newRecord.location}` : ""}.`,
          createdAt:serverTimestamp(),
        });
        taggedVolunteers.forEach((member) => {
          const volunteer = volunteers.find((item) => item.uid === member.uid);
          const activities = Array.isArray(volunteer?.participationActivities) ? volunteer.participationActivities : [];
          const activity = {
            opportunityId:opportunityRef.id,
            title:newRecord.title,
            location:newRecord.location,
            date:newRecord.date,
            image:newRecord.image,
            description:newRecord.achievementReport || newRecord.description,
          };
          batch.set(doc(db, "users", member.uid), {
            participationActivities:[...activities.filter((item) => item.opportunityId !== opportunityRef.id), activity],
            updatedAt:serverTimestamp(),
          }, { merge:true });
        });
        await batch.commit();
        setOpportunities((items) => [...items, { id:opportunityRef.id, ...newRecord }]);
      } else {
        setOpportunities((items) => [...items, { id:String(Date.now()), ...newRecord }]);
      }
      setFormOpen(false);
      setImageFile(null);
      setImagePreview("");
      await writeAudit({ action:editingId ? "تعديل مبادرة" : "إضافة مبادرة", targetId:editingId || newRecord.title, targetName:newRecord.title, reason:"حفظ بيانات المبادرة من لوحة الإدارة" });
    } catch (error) {
      setActionError(`${t("admin.messages.opportunityError")}: ${error.message}`);
    }
  };

  const removeOpportunity = async (id) => {
    if (!window.confirm(t("ui.extra.admin.confirmDeleteOpportunity"))) return;
    setActionError("");
    try {
      if (firebaseEnabled) await deleteDoc(doc(db, "opportunities", id));
      setOpportunities((items) => items.filter((item) => item.id !== id));
      await writeAudit({ action:"حذف مبادرة", targetId:id, targetName:id, reason:"حذف المبادرة من لوحة الإدارة" });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorDeleteOpportunity")}: ${error.message}`);
    }
  };

  const toggleFull = async (item) => {
    const isFull = !item.isFull;
    setActionError("");
    try {
      if (firebaseEnabled) await updateDoc(doc(db, "opportunities", item.id), { isFull, updatedAt:serverTimestamp() });
      setOpportunities((items) => items.map((row) => row.id === item.id ? { ...row, isFull } : row));
      await writeAudit({ action:isFull ? "إغلاق مبادرة" : "فتح مبادرة", targetId:item.id, targetName:item.title || "", reason:"تغيير حالة التسجيل" });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorUpdateRegistration")}: ${error.message}`);
    }
  };

  const toggleHidden = async (item) => {
    const isHidden = !item.isHidden;
    setActionError("");
    try {
      if (firebaseEnabled) await updateDoc(doc(db, "opportunities", item.id), { isHidden, updatedAt:serverTimestamp() });
      setOpportunities((items) => items.map((row) => row.id === item.id ? { ...row, isHidden } : row));
      await writeAudit({ action:isHidden ? "إخفاء مبادرة" : "إظهار مبادرة", targetId:item.id, targetName:item.title || "", reason:"تغيير ظهور المبادرة" });
    } catch (error) {
      setActionError(`${t("ui.extra.adminMessages.errorChangeVisibility")}: ${error.message}`);
    }
  };

  const deleteVolunteer = async (item) => {
    const volunteerName = `${item.name || ""} ${item.surname || ""}`.trim();
    if (!window.confirm(t("ui.extra.admin.confirmDeleteVolunteer").replace("{name}", volunteerName))) return;
    setActionError("");
    try {
      if (firebaseEnabled) {
        await deleteDoc(doc(db, "users", item.uid));
        const deleteEndpoint = process.env.NEXT_PUBLIC_ADMIN_DELETE_ACCOUNT_URL;
        if (deleteEndpoint && auth?.currentUser) {
          const token = await auth.currentUser.getIdToken();
          const response = await fetch(deleteEndpoint, {
            method:"POST",
            headers:{ "Content-Type":"application/json", "Authorization":`Bearer ${token}` },
            body:JSON.stringify({ uid:item.uid }),
          });
          if (!response.ok) throw new Error(t("ui.admin.firebaseDeleteError"));
        } else {
          setActionError(t("ui.admin.cloudFunctionWarning"));
        }
      }
      setVolunteers((items) => items.filter((row) => row.uid !== item.uid));
      await writeAudit({ action:"حذف حساب متطوع", targetId:item.uid, targetName:`${item.name || ""} ${item.surname || ""}`.trim(), reason:"حذف حساب المتطوع من لوحة الإدارة" });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorDeleteVolunteer")}: ${error.message}`);
    }
  };

  const adjustPoints = async (item, amount) => {
    const points = Number(amount);
    if (!Number.isInteger(points) || points === 0) {
      setActionError(t("ui.admin.integerError"));
      return;
    }
    setActionError("");
    try {
      const nextPoints = Math.max(0, Number(item.points || 0) + points);
      if (firebaseEnabled) {
        await runTransaction(db, async (transaction) => {
          const ref = doc(db, "users", item.uid);
          const snap = await transaction.get(ref);
          if (!snap.exists()) throw new Error(t("ui.admin.profileMissing"));
          transaction.update(ref, { points: nextPoints, updatedAt: serverTimestamp() });
        });
      }
      setVolunteers((items) => items.map((row) => row.uid === item.uid ? { ...row, points: nextPoints } : row));
      await writeAudit({ action:"تعديل رصيد نقاط", targetId:item.uid, targetName:`${item.name || ""} ${item.surname || ""}`.trim(), reason:`المقدار: ${points}` });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorAdjustPoints")}: ${error.message}`);
    }
  };

  const resetMemberPassword = async (item) => {
    if (!firebaseEnabled) {
      setActionError(t("ui.admin.firebaseOnlyPasswordReset"));
      return;
    }
    if (!(user.email || "").toLowerCase().endsWith("@gmail.com") || user.email.toLower?.().toLowerCase() !== "mamobaby3@gmail.com") {
      setActionError(t("ui.admin.adminOnlyPasswordReset"));
      return;
    }
    try {
      await sendPasswordResetEmail(auth, item.email);
      setActionError("");
      window.alert(`${t("ui.admin.resetEmailSent")} ${item.email}`);
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorPasswordReset")}: ${error.message}`);
    }
  };

  const memberTitleValue = (item) => {
    const storedTitle = String(item.customTitle || item.roleTitle || "").trim();
    return storedTitle && storedTitle !== "متطوع" ? storedTitle : t("ui.core.defaultTitle");
  };

  const saveMemberTitle = async (item) => {
    const draft = Object.prototype.hasOwnProperty.call(memberTitleDrafts, item.uid)
      ? memberTitleDrafts[item.uid]
      : memberTitleValue(item);
    const customTitle = draft.trim() || "متطوع";
    setSavingMemberId(item.uid);
    setActionError("");
    try {
      if (firebaseEnabled) {
        await updateDoc(doc(db, "users", item.uid), { customTitle });
      }
      setVolunteers((members) => members.map((member) => (
        member.uid === item.uid ? { ...member, customTitle } : member
      )));
      setMemberTitleDrafts((drafts) => ({ ...drafts, [item.uid]:memberTitleValue({ customTitle }) }));
    } catch (error) {
      setActionError(`${t("ui.core.saveRoleError")}: ${error.message}`);
    } finally {
      setSavingMemberId("");
    }
  };

  const toggleCoreMember = async (item) => {
    const isCoreMember = item.isCoreMember !== true;
    setActionError("");
    try {
      if (firebaseEnabled) {
        const batch = writeBatch(db);
        batch.update(doc(db, "users", item.uid), { isCoreMember });
        const coreMemberRef = doc(db, "coreMembers", item.uid);
        if (isCoreMember) {
          batch.set(coreMemberRef, {
            uid:item.uid,
            name:item.name || "",
            surname:item.surname || "",
          });
        }
        else batch.delete(coreMemberRef);
        await batch.commit();
      }
      setVolunteers((members) => members.map((member) => (
        member.uid === item.uid ? { ...member, isCoreMember } : member
      )));
    } catch (error) {
      setActionError(`${t("ui.core.saveCoreError")}: ${error.message}`);
    }
  };

  const awardPoints = async (event) => {
    event.preventDefault();
    const points = Number(awardAmount);
    if (!Number.isInteger(points) || points <= 0 || !awardReason.trim()) {
      setActionError(t("ui.extra.admin.awardPointsValidation"));
      return;
    }
    setActionError("");
    try {
      const monthDate = new Date();
      const monthId = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`;
      const name = `${awardTarget.name || ""} ${awardTarget.surname || ""}`.trim() || t("ui.admin.volunteerDefault");
      const currentPoints = Number(awardTarget.points ?? 0);
      if (firebaseEnabled) {
        const userRef = doc(db, "users", awardTarget.uid);
        const scoreRef = doc(db, "monthlyScores", `${monthId}_${awardTarget.uid}`);
        const notificationRef = doc(collection(db, "notifications"));
        await runTransaction(db, async (transaction) => {
          const userSnap = await transaction.get(userRef);
          const scoreSnap = await transaction.get(scoreRef);
          if (!userSnap.exists()) throw new Error(t("ui.admin.profileMissing"));
          transaction.set(userRef, { points:Number(userSnap.data().points ?? 0) + points, updatedAt:serverTimestamp() }, { merge:true });
          transaction.set(scoreRef, {
            uid:awardTarget.uid,
            name,
            monthId,
            points:Number(scoreSnap.data()?.points ?? 0) + points,
            updatedAt:serverTimestamp(),
          }, { merge:true });
          transaction.set(notificationRef, {
            recipientId:awardTarget.uid,
            title:t("ui.extra.admin.pointsAwardedNotification"),
            message:`${t("ui.extra.admin.pointsEarned")} ${points} ${t("ui.extra.admin.pointsReason")}: ${awardReason.trim()}`,
            createdAt:serverTimestamp(),
          });
        });
      }
      setVolunteers((items) => items.map((item) => item.uid === awardTarget.uid
        ? { ...item, points:currentPoints + points }
        : item));
      setAwardTarget(null);
      setAwardAmount("10");
      setAwardReason("");
      await writeAudit({ action:"منح نقاط", targetId:awardTarget.uid, targetName:name, reason:awardReason.trim() || `${points} نقطة` });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorAwardPoints")}: ${error.message}`);
    }
  };

  const confirmParticipation = async (registration) => {
    setActionError("");
    try {
      const certificateId = `${registration.userId || registration.id}_${registration.opportunityId || registration.id}`;
      if (firebaseEnabled) {
        await runTransaction(db, async (transaction) => {
          const registrationRef = doc(db, "registrations", registration.id);
          const certificateRef = doc(db, "certificates", certificateId);
          const userRef = doc(db, "users", registration.userId);
          const registrationSnap = await transaction.get(registrationRef);
          const userSnap = await transaction.get(userRef);
          if (!registrationSnap.exists()) throw new Error(t("ui.admin.participationMissing"));
          if (registrationSnap.data().confirmed) return;
          const userData = userSnap.exists() ? userSnap.data() : {};
          const volunteerName = `${userData.name || ""} ${userData.surname || ""}`.trim()
            || registration.name
            || t("ui.admin.defaultVolunteerName");
          transaction.set(certificateRef, {
            id: certificateId,
            volunteerId: registration.userId,
            volunteerName,
            opportunityTitle: registration.opportunityTitle,
            date: registration.registeredAt?.toDate?.()?.toISOString?.().slice(0, 10)
              || String(registration.registeredAt || ""),
            verified: true,
            createdAt: serverTimestamp(),
          });
          transaction.update(registrationRef, { confirmed:true, certificateId, confirmedAt:serverTimestamp() });
          if (userSnap.exists()) {
            const userUpdate = {
              hours:Number(userData.hours || 0) + 2,
              updatedAt:serverTimestamp(),
            };
            if (userData.isCoreMember !== true) {
              userUpdate.points = Number(userData.points || 0) + 10;
            }
            transaction.update(userRef, userUpdate);
          }
        });
      }
      window.alert(t("ui.extra.admin.certificateIssued"));
      await writeAudit({ action:"تأكيد مشاركة وإصدار شهادة", targetId:registration.userId || registration.id, targetName:registration.name || "", reason:registration.opportunityTitle || "مشاركة تطوعية" });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorConfirmParticipation")}: ${error.message}`);
    }
  };

  const exportCsv = () => {
    const columns = ["name","surname","email","birth","wilaya","municipality","daira","points","acceptedTerms"];
    const csv = [columns.join(","), ...filtered.map((row) => columns.map((column) => `"${String(row[column] ?? "").replaceAll('"','""')}"`).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type:"text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "volunteers.csv"; link.click(); URL.revokeObjectURL(url);
  };

  const exportOpportunityParticipants = (opportunity) => {
    const rows = registrations.filter((item) => item.opportunityId === opportunity.id);
    const columns = [
      [t("ui.extra.admin.csvFullName"),"name"],
      [t("ui.extra.admin.csvPhone"),"phone"],
      [t("ui.extra.admin.csvEmail"),"email"],
      [t("ui.extra.admin.csvWilaya"),"wilaya"],
      [t("ui.extra.admin.csvMunicipality"),"municipality"],
      [t("ui.extra.admin.csvSerial"),"serialNumber"],
      [t("ui.extra.admin.csvBalance"),"points"],
      [t("ui.extra.admin.csvAttendance"),"attendanceStatus"],
    ];
    const csv = [
      columns.map(([label]) => `"${label}"`).join(","),
      ...rows.map((item) => columns.map(([, key]) => {
        const value = key === "points" ? volunteers.find((member) => member.uid === item.userId)?.points ?? 0 : item[key] ?? "";
        return `"${String(value).replaceAll('"','""')}"`;
      }).join(",")),
    ].join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type:"text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `participants-${opportunity.title || opportunity.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copySupervisorList = async (opportunity) => {
    const rows = registrations.filter((item) => item.opportunityId === opportunity.id);
    const text = [
      `${t("ui.extra.admin.supervisorList")} - ${opportunity.title}`,
      `${t("ui.admin.meetingPoint")}: ${opportunity.meetingPoint || t("ui.admin.notSpecified")}`,
      `${t("ui.admin.supplies")}: ${opportunity.supplies || t("ui.admin.notSpecified")}`,
      "",
      ...rows.map((item, index) => `${index + 1}. ${item.name || t("ui.extra.admin.defaultVolunteer")} — ${item.phone || t("ui.admin.noPhone")} — ${item.attendanceStatus === "present" ? t("ui.admin.present") : item.attendanceStatus === "absent" ? t("ui.admin.absent") : t("ui.admin.registered")}`),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setActionError("");
  };

  const copyReminder = async (opportunity) => {
    const rows = registrations.filter((item) => item.opportunityId === opportunity.id);
    const text = [
      `${t("ui.extra.admin.reminderTitle")}: ${opportunity.title}`,
      `${t("ui.admin.dateTime")}: ${opportunity.date}${opportunity.startTime ? ` - ${opportunity.startTime}` : ""}`,
      `${t("ui.admin.meetingPoint")}: ${opportunity.meetingPoint || t("ui.admin.confirmCoordinator")}`,
      opportunity.meetingMapUrl ? `${t("ui.admin.mapLocation")}: ${opportunity.meetingMapUrl}` : "",
      `${t("ui.admin.supplies")}: ${opportunity.supplies || t("ui.admin.notSpecified")}`,
      `${t("ui.admin.coordinator")}: ${opportunity.coordinatorPhone || t("ui.admin.notSpecified")}`,
      "",
      `${t("ui.extra.admin.registrants")}:`,
      ...rows.map((item, index) => `${index + 1}. ${item.name || t("ui.extra.admin.defaultVolunteer")} — ${item.phone || t("ui.admin.noNumber")}`),
    ].filter(Boolean).join("\n");
    await navigator.clipboard.writeText(text);
  };

  const rankedVolunteers = useMemo(() => {
    const selected = opportunities.find((item) => item.id === selectedOpportunityId);
    const location = selected?.location || "";
    const registeredIds = new Set(registrations
      .filter((item) => item.opportunityId === selectedOpportunityId && item.registrationStatus !== "rejected")
      .map((item) => item.userId));
    return [...volunteers]
      .filter((item) => !item.suspendedUntil && registeredIds.has(item.uid))
      .sort((left, right) => {
        const leftMunicipality = `${left.wilaya || ""}${left.municipality || ""}`.includes(location) ? 3 : 0;
        const rightMunicipality = `${right.wilaya || ""}${right.municipality || ""}`.includes(location) ? 3 : 0;
        if (leftMunicipality !== rightMunicipality) return rightMunicipality - leftMunicipality;
        const leftScore = Number(left.points || 0) + registrations.filter((row) => row.userId === left.uid).length * 5;
        const rightScore = Number(right.points || 0) + registrations.filter((row) => row.userId === right.uid).length * 5;
        return rightScore - leftScore;
      })
      .slice(0, Number(teamSize) || 20);
  }, [volunteers, registrations, opportunities, selectedOpportunityId, teamSize]);

  const reviewSuggestion = async (suggestion, status) => {
    setActionError("");
    try {
      let reviewedStatus = status;
      if (firebaseEnabled) {
        reviewedStatus = await runTransaction(db, async (transaction) => {
          const suggestionRef = doc(db, "suggestions", suggestion.id);
          const suggestionSnap = await transaction.get(suggestionRef);
          if (!suggestionSnap.exists()) throw new Error(t("ui.dashboard.suggestionMissing"));
          const currentStatus = suggestionSnap.data().status;
          if (currentStatus && currentStatus !== "pending") return currentStatus;
          transaction.update(suggestionRef, {
            status,
            reviewedAt:serverTimestamp(),
            reviewedBy:user.uid,
          });
          return status;
        });
      }
      setSuggestions((items) => items.map((item) => item.id === suggestion.id ? {...item, status:reviewedStatus} : item));
    } catch (error) {
      const messageKey = status === "approved" ? "errorApproveSuggestion" : "errorRejectSuggestion";
      setActionError(`${t(`ui.extra.admin.${messageKey}`)}: ${error.message}`);
    }
  };

  const approveSuggestion = (suggestion) => reviewSuggestion(suggestion, "approved");
  const rejectSuggestion = (suggestion) => reviewSuggestion(suggestion, "rejected");

  const reviewRegistration = async (registration, status) => {
    setActionError("");
    try {
      if (firebaseEnabled) {
        await updateDoc(doc(db, "registrations", registration.id), {
          registrationStatus:status,
          reviewedAt:serverTimestamp(),
          reviewedBy:user.uid,
        });
      }
      setRegistrations((items) => items.map((item) => item.id === registration.id
        ? { ...item, registrationStatus:status }
        : item));
      await writeAudit({
        action:status === "accepted" ? "قبول تسجيل تطوع" : "رفض تسجيل تطوع",
        targetId:registration.userId || registration.id,
        targetName:registration.name || "",
        reason:registration.opportunityTitle || "",
      });
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorUpdateRegistration")}: ${error.message}`);
    }
  };

  const saveCompletedInitiative = async (event) => {
    event.preventDefault();
    setActionError("");
    try {
      if (!completedForm.title.trim() || !completedForm.location.trim() || completedImages.length === 0) {
        throw new Error(t("admin.messages.completedRequired"));
      }
      const taggedVolunteers = completedForm.taggedVolunteerIds.map((uid) => {
        const member = volunteers.find((item) => item.uid === uid);
        return {
          uid,
          name:`${member?.name || ""} ${member?.surname || ""}`.trim(),
          serialNumber:member?.serialNumber || "",
          photoURL:member?.photoURL || "",
        };
      });
      const record = {
        ...completedForm,
        title:completedForm.title.trim(),
        description:completedForm.description.trim(),
        achievementReport:completedForm.achievementReport.trim(),
        location:completedForm.location.trim(),
        images:completedImages,
        taggedVolunteers,
        createdBy:user.uid,
        createdAt:serverTimestamp(),
      };
      let completedId = String(Date.now());
      if (firebaseEnabled) {
        const completedRef = doc(collection(db, "completedInitiatives"));
        const opportunityRef = doc(collection(db, "opportunities"));
        const notificationRef = doc(collection(db, "notifications"));
        const publicRecord = {
          title:record.title,
          category:record.category,
          location:record.location,
          date:record.date,
          startTime:record.time,
          spots:0,
          isFull:true,
          isCompleted:true,
          isHidden:false,
          image:completedImages[0],
          images:completedImages,
          description:record.description,
          achievementReport:record.achievementReport,
          taggedVolunteerIds:taggedVolunteers.map((member) => member.uid),
          taggedVolunteers,
          participants:taggedVolunteers,
          completedInitiativeId:completedRef.id,
          publishedAt:serverTimestamp(),
          createdAt:serverTimestamp(),
        };
        const batch = writeBatch(db);
        batch.set(completedRef, record);
        batch.set(opportunityRef, publicRecord);
        batch.set(notificationRef, {
          recipientId:"all",
          title:"مبادرة منجزة جديدة",
          message:`تم نشر مبادرة ${record.title}${record.location ? ` في ${record.location}` : ""}.`,
          createdAt:serverTimestamp(),
        });
        taggedVolunteers.forEach((member) => {
          const volunteer = volunteers.find((item) => item.uid === member.uid);
          const activities = Array.isArray(volunteer?.participationActivities) ? volunteer.participationActivities : [];
          const activity = {
            opportunityId:opportunityRef.id,
            title:record.title,
            location:record.location,
            date:record.date,
            image:completedImages[0],
            description:record.achievementReport || record.description,
            isCompleted:true,
          };
          batch.set(doc(db, "users", member.uid), {
            participationActivities:[...activities.filter((item) => item.opportunityId !== opportunityRef.id), activity],
            updatedAt:serverTimestamp(),
          }, { merge:true });
        });
        await batch.commit();
        completedId = completedRef.id;
        setOpportunities((items) => [{ id:opportunityRef.id, ...publicRecord }, ...items.filter((item) => item.id !== opportunityRef.id)]);
      } else {
        setOpportunities((items) => [{ id:completedId, ...record, image:completedImages[0], spots:0, isFull:true, isCompleted:true }, ...items]);
      }
      setCompletedInitiatives((items) => [{ id:completedId, ...record }, ...items]);
      await writeAudit({ action:"توثيق مبادرة منجزة", targetName:record.title, reason:record.location });
      setCompletedForm({ title:"", description:"", achievementReport:"", location:"", category:"", date:"", time:"", taggedVolunteerIds:[] });
      setCompletedImages([]);
      setCompletedFormOpen(false);
    } catch (error) {
      setActionError(`${t("admin.messages.completedError")}: ${error.message}`);
    }
  };

  const reviewChallenge = async (submission, status) => {
    if (submission.status && submission.status !== "pending") return;
    setActionError("");
    try {
      let reviewResult = { status, pointsAwarded:0, updated:true };
      if (firebaseEnabled) {
        reviewResult = await runTransaction(db, async (transaction) => {
          const submissionRef = doc(db, "challengeSubmissions", submission.id);
          const submissionSnap = await transaction.get(submissionRef);
          if (!submissionSnap.exists()) throw new Error(t("ui.dashboard.suggestionMissing"));
          const current = submissionSnap.data();
          if (current.status && current.status !== "pending") {
            return { status:current.status, pointsAwarded:0, updated:false };
          }

          const publicChallengeRef = current.publicChallengeId
            ? doc(db, "weeklyChallenges", current.publicChallengeId)
            : null;
          const userRef = status === "approved" ? doc(db, "users", current.userId) : null;
          const publicChallengeSnap = publicChallengeRef ? await transaction.get(publicChallengeRef) : null;
          const userSnap = userRef ? await transaction.get(userRef) : null;
          const pointsAwarded = status === "approved" ? Number(current.points || 10) : 0;

          if (status === "approved" && !userSnap?.exists()) {
            throw new Error(t("ui.admin.profileMissing"));
          }
          if (status === "approved" && userSnap.data().isCoreMember === true) {
            throw new Error(t("ui.core.notEligibleChallenges"));
          }

          const review = {
            status,
            reviewedAt:serverTimestamp(),
            reviewedBy:user.uid,
          };
          transaction.update(submissionRef, review);
          if (publicChallengeRef && publicChallengeSnap?.exists()) {
            transaction.update(publicChallengeRef, review);
          }
          if (userRef && userSnap) {
            transaction.update(userRef, {
              points:Number(userSnap.data().points || 0) + pointsAwarded,
              updatedAt:serverTimestamp(),
            });
          }
          return { status, pointsAwarded, updated:true };
        });
      }
      setChallenges((items) => items.map((item) => item.id === submission.id ? { ...item, status:reviewResult.status } : item));
      if (reviewResult.pointsAwarded > 0) {
        setVolunteers((items) => items.map((item) => item.uid === submission.userId
          ? { ...item, points:Number(item.points || 0) + reviewResult.pointsAwarded }
          : item));
      }
      if (reviewResult.updated) {
        await writeAudit({
          action: status === "approved" ? "اعتماد تحدي سريع" : "رفض تحدي سريع",
          targetId: submission.userId || "",
          targetName: submission.userName || "",
          reason: status,
        });
      }
    } catch (error) {
      setActionError(`${t("ui.extra.admin.errorReviewChallenge")}: ${error.message}`);
    }
  };

  if (!user) return <main className="admin-denied"><h1>{t("ui.admin.loginRequired")}</h1><Link href="/">{t("ui.admin.home")}</Link></main>;
  if (!isAdmin) return <main className="admin-denied"><h1>{t("ui.admin.adminRequired")}</h1><Link href="/">{t("ui.admin.home")}</Link></main>;

  return (
    <main className="admin-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <aside className="admin-sidebar">
        <Image src={moubadirLogo} alt="مبادر" width={70} height={70} />
        <nav><Link href="/" className="active"><ArrowLeft size={18} />{t("ui.admin.dashboard")}</Link><Link href="/">{t("ui.admin.homePage")}</Link></nav>
      </aside>
      <section className="admin-content">
        <header className="admin-header"><div><span>{t("ui.admin.controlPanel")}</span><h1>{t("ui.admin.welcome")} {profile?.name || t("ui.admin.adminName")}</h1></div>
          <LanguagePicker compact />
          <button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? t("ui.admin.lightMode") : t("ui.admin.darkMode")}>
            {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </header>
        {actionError && <p className="admin-error" role="alert">{actionError}</p>}
        {!section ? (
          <div className="admin-hub-grid">
            {[
              ["opportunities", t("ui.admin.addOpportunity"), t("ui.admin.createOpportunities"), <Plus key="icon" />],
              ["volunteers", t("ui.admin.volunteers"), t("ui.admin.volunteerTools"), <Users key="icon" />],
              ["suggestions", t("ui.admin.suggestions"), t("ui.admin.suggestionTools"), <Lightbulb key="icon" />],
              ["registrations", t("ui.admin.registrations"), t("ui.admin.registrationTools"), <ClipboardList key="icon" />],
              ["team", t("ui.admin.team"), t("ui.admin.teamTools"), <UserRound key="icon" />],
              ["challenges", t("ui.admin.challenges"), t("ui.admin.challengeTools"), <Lightbulb key="icon" />],
              ["winners", t("ui.extra.admin.sectionWinners"), t("ui.extra.admin.monthlyAutoInfo"), <Medal key="icon" />],
              ["qr", qrLabels.title, qrLabels.description, <QrCode key="icon" />],
              ["audit", t("ui.admin.audit"), t("ui.admin.auditTools"), <ShieldCheck key="icon" />],
            ].map(([id, title, description, icon]) => (
              <button type="button" className="admin-hub-card" key={id} onClick={() => {
                navigateSection(id);
              }}>
                <span>{icon}</span><strong>{title}</strong><small>{description}</small><ArrowLeft size={17} />
              </button>
            ))}
          </div>
        ) : (
          <div className="admin-section-toolbar">
            <button type="button" className="export-button" onClick={() => navigateSection("")}><ArrowLeft size={17} />{t("ui.admin.back")}</button>
            <h2>{section === "opportunities" ? t("admin.opportunitySectionTitle") : section === "qr" ? qrLabels.title : t(`ui.extra.admin.section${section[0].toUpperCase()}${section.slice(1)}`)}</h2>
          </div>
        )}
        {section === "opportunities" && <>
        <div className="admin-section-head"><h2>{t("admin.opportunityModesTitle")}</h2></div>
        <p className="admin-section-description">{t("admin.opportunityModesDescription")}</p>
        <div className="admin-hub-grid opportunity-mode-grid">
          <button type="button" className="admin-hub-card" onClick={openOpportunityForm}>
            <span><Plus size={20} /></span><strong>{t("admin.addInitiative")}</strong><small>{t("admin.addInitiativeDescription")}</small><ArrowLeft size={17} />
          </button>
          <button type="button" className="admin-hub-card" onClick={() => { setActionError(""); setCompletedFormOpen(true); }}>
            <span><Lightbulb size={20} /></span><strong>{t("admin.publishInitiative")}</strong><small>{t("admin.publishInitiativeDescription")}</small><ArrowLeft size={17} />
          </button>
        </div>
        <div className="admin-section-head"><h2>{t("admin.manageOpportunities")}</h2></div>
        <div className="admin-table opportunities-table">
          <div className="table-row table-head"><b>{t("admin.table.opportunity")}</b><b>{t("admin.table.location")}</b><b>{t("admin.table.date")}</b><b>{t("admin.table.status")}</b><b>{t("admin.table.actions")}</b></div>
          {opportunities.map((item) => (
            <div className="table-row" key={item.id}>
              <span>{item.title}</span><span>{item.location}</span><span>{item.date}</span>
              <span className={item.isHidden ? "status hidden-status" : item.isFull ? "status closed" : "status"}>{item.isHidden ? t("admin.statuses.hidden") : item.isFull ? t("admin.statuses.closed") : t("admin.statuses.open")}</span>
              <span className="table-actions">
                <button onClick={() => {
                  setEditingId(item.id);
                  setActionError("");
                  setForm({
                    title:item.title || "",
                    category:item.category || t("ui.opportunity.categoryEnvironment"),
                    location:item.location || "",
                    wilaya:item.wilaya || "",
                    daira:item.daira || "",
                    municipality:item.municipality || "",
                    neighborhood:item.neighborhood || "",
                    date:item.date || "",
                    spots:String(item.spots ?? 20),
                    image:item.image || "",
                    meetingPoint:item.meetingPoint || "",
                    meetingMapUrl:item.meetingMapUrl || "",
                    supplies:item.supplies || "",
                    coordinatorPhone:item.coordinatorPhone || "",
                    startTime:item.startTime || "",
                    description:item.description || "",
                    achievementReport:item.achievementReport || "",
                    taggedVolunteerIds:item.taggedVolunteerIds || item.taggedVolunteers?.map((member) => member.uid).filter(Boolean) || item.participants?.map((member) => member.uid).filter(Boolean) || [],
                    isFull:Boolean(item.isFull),
                  });
                  setImageFile(null);
                  setImagePreview(item.image && item.image !== "/logo.jpg" && item.image !== moubadirLogo.src ? item.image : "");
                  setFormOpen(true);
                }}>{t("admin.opportunityActions.edit")}</button>
                <button onClick={() => toggleFull(item)}>{item.isFull ? t("admin.opportunityActions.openRegistration") : t("admin.opportunityActions.closeRegistration")}</button>
                <button className="visibility-action" onClick={() => toggleHidden(item)} aria-label={item.isHidden ? t("admin.opportunityActions.show") : t("admin.opportunityActions.hide")}>
                  {item.isHidden ? <Eye size={16} /> : <EyeOff size={16} />}{item.isHidden ? t("admin.opportunityActions.show") : t("admin.opportunityActions.hide")}
                </button>
                <button className="delete-action" onClick={() => removeOpportunity(item.id)} aria-label={t("admin.opportunityActions.delete")}><Trash2 size={16} /></button>
                <button onClick={() => exportOpportunityParticipants(item)}>{t("admin.opportunityActions.exportParticipants")}</button>
                <button onClick={() => copySupervisorList(item)}>{t("admin.opportunityActions.copySupervisor")}</button>
                <button onClick={() => copyReminder(item)}>{t("admin.opportunityActions.copyReminder")}</button>
              </span>
            </div>
          ))}
        </div>
        </>}

        {section === "winners" && (
          <section className="monthly-admin-panel">
            <div className="admin-section-head">
              <h2>{t("ui.extra.admin.sectionWinners")}</h2>
              <button type="button" className="export-button" onClick={toggleMonthlySection}>
                {monthlySectionVisible ? t("ui.extra.admin.hideMonthly") : t("ui.extra.admin.showMonthly")}
              </button>
            </div>
            <p className="admin-section-description">{t("ui.extra.admin.monthlyAutoInfo")}</p>
            <label className="monthly-month-picker">
              {t("ui.extra.admin.month")}
              <input type="month" value={winnerMonth} onChange={(event) => {
                setMonthlyDataLoaded(!firebaseEnabled);
                setWinnerMonth(event.target.value);
                setMonthlyStatus("");
              }} />
            </label>
            {!monthlyDataLoaded && <p className="empty-section">{t("ui.extra.admin.monthlyLoading")}</p>}
            <div className="monthly-editor-groups">
              {[
                { key:"winners", title:t("ui.extra.admin.monthlyWinners"), entries:monthlyWinners },
                { key:"leaders", title:t("ui.extra.admin.monthlyLeaders"), entries:monthlyLeaders },
              ].map(({ key, title, entries }) => (
                <section className="monthly-editor-group" key={key}>
                  <div className="admin-section-head">
                    <h3>{title}</h3>
                    <button type="button" className="primary-admin" onClick={() => addMonthlyEntry(key)}>
                      <Plus size={16} />{t("ui.extra.admin.addEntry")}
                    </button>
                  </div>
                  {entries.length === 0 && <p className="empty-section">{t("ui.extra.admin.monthlyEmpty")}</p>}
                  {entries.map((entry, index) => (
                    <div className={`monthly-entry-row ${entry.hidden ? "is-hidden" : ""}`} key={`${key}-${index}`}>
                      <label>
                        <span>{t("ui.extra.admin.position")}</span>
                        <input type="number" min="1" value={entry.position || index + 1} onChange={(event) => updateMonthlyEntry(key, index, "position", event.target.value)} />
                      </label>
                      <label className="monthly-entry-name">
                        <span>{t("ui.extra.admin.displayName")}</span>
                        <input value={entry.name || ""} onChange={(event) => updateMonthlyEntry(key, index, "name", event.target.value)} />
                      </label>
                      <label>
                        <span>{t("ui.extra.admin.points")}</span>
                        <input type="number" min="0" value={entry.points ?? 0} onChange={(event) => updateMonthlyEntry(key, index, "points", event.target.value)} />
                      </label>
                      <label className="monthly-entry-uid">
                        <span>UID</span>
                        <input value={entry.uid || ""} onChange={(event) => updateMonthlyEntry(key, index, "uid", event.target.value)} />
                      </label>
                      <label className="monthly-entry-hidden">
                        <input type="checkbox" checked={Boolean(entry.hidden)} onChange={(event) => updateMonthlyEntry(key, index, "hidden", event.target.checked)} />
                        {t("ui.extra.admin.hideEntry")}
                      </label>
                      <button type="button" className="monthly-remove-entry" onClick={() => removeMonthlyEntry(key, index)}>
                        <Trash2 size={16} />{t("ui.extra.admin.removeEntry")}
                      </button>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            {monthlyStatus && <p className="monthly-save-status" role="status">{monthlyStatus}</p>}
            <button type="button" className="primary-admin monthly-save-button" disabled={!monthlyDataLoaded} onClick={saveMonthlyWinners}>
              {t("ui.extra.admin.saveMonthly")}
            </button>
          </section>
        )}

        {section === "volunteers" && <>
        <div className="admin-section-head volunteers-head"><h2>{t("ui.admin.volunteers")}</h2><button className="export-button" onClick={exportCsv}><Download size={18} />{t("ui.admin.exportCsv")}</button></div>
        <div className="admin-filters" dir={language === "ar" ? "rtl" : "ltr"}>
          <label><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("ui.admin.searchVolunteers")} /></label>
          <select value={wilayaFilter} onChange={(e) => setWilayaFilter(e.target.value)}><option value="">{t("ui.admin.allWilayas")}</option>{[...new Set(volunteers.map((item) => item.wilaya).filter(Boolean))].map((item) => <option key={item}>{item}</option>)}</select>
          <label className="admin-core-filter"><input type="checkbox" checked={coreMembersOnly} onChange={(event) => setCoreMembersOnly(event.target.checked)} />{t("ui.core.coreFilter")}</label>
        </div>
        <div className="admin-table volunteer-table">
          <div className="table-row table-head"><b>{t("ui.admin.volunteer")}</b><b>{t("ui.admin.email")}</b><b>{t("ui.admin.birth")}</b><b>{t("ui.admin.wilaya")}</b><b>{t("ui.admin.municipality")}</b><b>{t("ui.admin.daira")}</b><b>{t("ui.admin.points")}</b><b>{t("ui.admin.consent")}</b><b>{t("ui.admin.actions")}</b></div>
          {filtered.map((item) => (
            <div className="table-row" key={item.uid}>
              <span className="member-role-controls">
                <span className="member-name-line">{item.name} {item.surname}{item.isCoreMember === true && <span className="core-member-badge">{t("ui.core.memberBadge")}</span>}</span>
                <span className="member-role-editor">
                  <input
                    value={Object.prototype.hasOwnProperty.call(memberTitleDrafts, item.uid)
                      ? memberTitleDrafts[item.uid]
                      : memberTitleValue(item)}
                    aria-label={`${t("ui.core.customTitle")} ${item.name || ""} ${item.surname || ""}`}
                    onChange={(event) => setMemberTitleDrafts((drafts) => ({ ...drafts, [item.uid]:event.target.value }))}
                  />
                  <button type="button" disabled={savingMemberId === item.uid} onClick={() => saveMemberTitle(item)}>
                    {savingMemberId === item.uid ? t("ui.core.saving") : t("ui.core.saveRole")}
                  </button>
                </span>
                <label className="member-core-toggle">
                  <input type="checkbox" checked={item.isCoreMember === true} onChange={() => toggleCoreMember(item)} />
                  {t("ui.core.memberBadge")}
                </label>
              </span>
              <span>{item.email}</span><span>{item.birth}</span><span>{item.wilaya}</span><span>{item.municipality}</span><span>{item.daira}</span><span>{item.points ?? 0}</span><span>{item.acceptedTerms ? t("ui.admin.yes") : t("ui.admin.no")}</span>
              <span className="table-actions">
                <button className="award-action" onClick={() => { setAwardTarget(item); setActionError(""); }}>{t("ui.admin.awardPoints")}</button>
                <button onClick={() => {
                  const amount = window.prompt(t("ui.admin.discountPrompt"), "-10");
                  if (amount !== null) adjustPoints(item, amount);
                }}>{t("ui.admin.adjustBalance")}</button>
                <button onClick={() => resetMemberPassword(item)}>{t("ui.admin.resetPassword")}</button>
                {item.suspendedUntil
                  ? <button className="award-action" onClick={() => liftSuspension(item)}>{t("ui.admin.liftSuspension")}</button>
                  : null}
                <button className="delete-action" onClick={() => deleteVolunteer(item)} aria-label={t("ui.admin.deleteAccount")}><Trash2 size={16} /></button>
              </span>
            </div>
          ))}
        </div>
        </>}

        {section === "suggestions" && <>
        <div className="admin-section-head registrations-head"><h2>{t("ui.admin.suggestionHeading")}</h2></div>
        <div className="admin-suggestion-grid">
          {suggestions.map((item) => (
            <article className="admin-suggestion-card" key={item.id}>
              <div className="suggestion-author">
                {item.authorPhoto ? <Image src={item.authorPhoto} alt="" width={42} height={42} unoptimized /> : <span>{item.authorName?.[0] || t("ui.extra.opportunity.volunteerInitial")}</span>}
                <div><strong>{item.authorName || t("ui.admin.volunteerDefault")}</strong><small>{item.authorWilaya || t("ui.admin.unknownWilaya")}</small></div>
              </div>
              <h3>{item.title}</h3>
              <p>{item.votes || 0} {t("ui.dashboard.support")} · {item.status === "approved" ? t("ui.admin.approved") : item.status === "rejected" ? t("ui.admin.rejected") : t("ui.admin.pendingApproval")}</p>
              <div className="table-actions">
                {(!item.status || item.status === "pending") && <>
                  <button onClick={() => approveSuggestion(item)}>{t("ui.admin.approve")}</button>
                  <button onClick={() => rejectSuggestion(item)}>{t("ui.admin.reject")}</button>
                </>}
              </div>
            </article>
          ))}
        </div>

        <div className="admin-section-head registrations-head"><h2>{t("ui.admin.completedInitiatives")}</h2></div>
        <div className="completed-initiative-grid">
          {completedInitiatives.map((item) => (
            <article className="completed-initiative-card" key={item.id}>
              {item.images?.[0] && <Image src={item.images[0]} alt={item.title} width={280} height={170} unoptimized />}
              <div><strong>{item.title}</strong><p>{item.location} · {item.category} · {item.date} {item.time}</p><p>{item.achievementReport}</p></div>
            </article>
          ))}
          {completedInitiatives.length === 0 && <p className="empty-section">{t("ui.admin.noneCompleted")}</p>}
        </div>
        </>}

        {section === "registrations" && <>
        <div className="admin-section-head registrations-head"><h2>{t("ui.admin.registrationRequests")}</h2></div>
        <div className="admin-table registrations-table">
          <div className="table-row table-head"><b>{t("ui.admin.opportunity")}</b><b>{t("ui.admin.volunteer")}</b><b>{t("ui.admin.email")}</b><b>{t("ui.admin.wilaya")}</b><b>{t("ui.admin.municipality")}</b><b>{t("ui.admin.date")}</b><b>{t("ui.admin.certificate")}</b></div>
          {registrations.map((item) => (
            <div className="table-row" key={item.id}>
              <span>{item.opportunityTitle}</span>
              <span>{item.name || t("ui.admin.registeredVolunteer")}</span>
              <span>{item.email}</span>
              <span>{item.wilaya || "—"}</span>
              <span>{item.municipality || "—"}</span>
              <span>{typeof item.registeredAt?.toDate === "function" ? item.registeredAt.toDate().toLocaleDateString(`${language}-DZ`) : (item.registeredAt || "—")}</span>
              <span className="table-actions">
                {item.registrationStatus !== "accepted" && item.registrationStatus !== "rejected" && <>
                  <button onClick={() => reviewRegistration(item, "accepted")}>{t("ui.admin.accept")}</button>
                  <button onClick={() => reviewRegistration(item, "rejected")}>{t("ui.admin.reject")}</button>
                </>}
                <span className={`status ${item.registrationStatus === "rejected" ? "closed" : ""}`}>
                  {item.registrationStatus === "accepted" ? t("ui.admin.accepted") : item.registrationStatus === "rejected" ? t("ui.admin.rejected") : t("ui.admin.pendingReview")}
                </span>
                <button onClick={() => confirmParticipation(item)}>{item.confirmed ? t("ui.admin.confirmed") : t("ui.admin.confirmParticipation")}</button>
                <button onClick={() => markAttendance(item, "present")}>{t("ui.admin.present")}</button>
                <button onClick={() => markAttendance(item, "absent")}>{t("ui.admin.absent")}</button>
                <button onClick={() => markAttendance(item, "excused")}>{t("ui.admin.excused")}</button>
              </span>
            </div>
          ))}
        </div>
        </>}

        {section === "team" && <>
        <div className="admin-section-head registrations-head"><h2>{t("ui.admin.chooseTeam")}</h2></div>
        <div className="admin-team-toolbar" dir={language === "ar" ? "rtl" : "ltr"}>
          <select value={selectedOpportunityId} onChange={(event) => {
            setSelectedOpportunityId(event.target.value);
            setSelectedTeamIds([]);
          }}>
            <option value="">{t("ui.admin.chooseInitiative")}</option>
            {opportunities.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <select value={teamSize} onChange={(event) => setTeamSize(event.target.value)}>
            <option value="20">{t("ui.admin.best20")}</option>
            <option value="10">{t("ui.admin.best10")}</option>
            <option value="30">{t("ui.admin.best30")}</option>
          </select>
        </div>
        <div className="admin-team-list">
          {rankedVolunteers.map((item, index) => (
            <article key={item.uid} className={selectedTeamIds.includes(item.uid) ? "team-member-selected" : ""} onClick={() => setSelectedTeamIds((ids) => ids.includes(item.uid) ? ids.filter((id) => id !== item.uid) : [...ids, item.uid])}>
              <b>{index + 1}</b>
              <span>{item.name} {item.surname}</span>
              <span>{item.wilaya || "—"} / {item.municipality || "—"}</span>
              <span>{item.points ?? 0} {t("ui.admin.pointsUnit")}</span>
              <span>{registrations.filter((row) => row.userId === item.uid).length} {t("ui.admin.participationUnit")}</span>
              <input aria-label={`${t("ui.admin.select")} ${item.name || t("ui.admin.volunteer")}`} type="checkbox" checked={selectedTeamIds.includes(item.uid)} onChange={() => {}} />
            </article>
          ))}
          {selectedOpportunityId && rankedVolunteers.length === 0 && <p className="empty-section">{t("ui.admin.noRegisteredVolunteers")}</p>}
        </div>
        <button type="button" className="primary-admin save-team-button" disabled={!selectedOpportunityId || selectedTeamIds.length === 0} onClick={async () => {
          try {
            const team = { opportunityId:selectedOpportunityId, memberIds:selectedTeamIds, updatedAt:serverTimestamp(), updatedBy:user.uid };
            if (firebaseEnabled) await setDoc(doc(db, "teams", selectedOpportunityId), team, { merge:true });
            await writeAudit({ action:"حفظ فريق مبادرة", targetId:selectedOpportunityId, targetName:opportunities.find((item) => item.id === selectedOpportunityId)?.title || "", reason:`عدد الأعضاء: ${selectedTeamIds.length}` });
            setActionError("");
          } catch (error) {
            setActionError(`${t("ui.extra.admin.errorTeam")}: ${error.message}`);
          }
        }}>{t("ui.admin.saveTeam")} ({selectedTeamIds.length})</button>
        </>}

        {section === "challenges" && <>
        <div className="admin-section-head registrations-head"><h2>{t("ui.admin.challengeEvidence")}</h2></div>
        <div className="admin-table registrations-table">
          <div className="table-row table-head"><b>{t("ui.admin.volunteer")}</b><b>{t("ui.admin.challenge")}</b><b>{t("ui.admin.proof")}</b><b>{t("ui.admin.status")}</b><b>{t("ui.admin.action")}</b></div>
          {challenges.map((item) => {
            const isCoreMember = volunteers.some((member) => member.uid === item.userId && member.isCoreMember === true);
            return (
            <div className="table-row" key={item.id}>
              <span>{item.userName || t("ui.admin.volunteerDefault")}{isCoreMember && <span className="core-member-badge">{t("ui.core.memberBadge")}</span>}</span>
              <span>{item.challengeTitle || t("ui.admin.quickChallenge")}</span>
              <span>{item.proofUrl ? <a href={item.proofUrl} target="_blank" rel="noreferrer">{t("ui.admin.viewProof")}</a> : item.proofText || "—"}</span>
              <span>{item.status === "approved" ? t("ui.admin.approved") : item.status === "rejected" ? t("ui.admin.rejected") : t("ui.admin.pendingReview")}</span>
              <span className="table-actions">
                {(!item.status || item.status === "pending") && <>
                  {!isCoreMember && <button onClick={() => reviewChallenge(item, "approved")}>{t("ui.admin.approveAwardPoints")}</button>}
                  {isCoreMember && <small className="core-member-challenge-notice">{t("ui.core.notEligibleChallenges")}</small>}
                  <button onClick={() => reviewChallenge(item, "rejected")}>{t("ui.admin.reject")}</button>
                </>}
              </span>
            </div>
            );
          })}
        </div>
        </>}

        {section === "audit" && <>
        <div className="admin-section-head registrations-head"><h2>{t("ui.admin.auditLog")}</h2></div>
        <div className="admin-filters">
          <label><Search size={17} /><input value={auditQuery} onChange={(event) => setAuditQuery(event.target.value)} placeholder={t("ui.admin.searchAudit")} /></label>
        </div>
        <div className="admin-table audit-table">
          <div className="table-row table-head"><b>{t("ui.admin.time")}</b><b>{t("ui.admin.adminUser")}</b><b>{t("ui.admin.action")}</b><b>{t("ui.admin.targetMember")}</b><b>{t("ui.admin.reason")}</b></div>
          {auditLogs
            .filter((item) => `${item.adminName || ""} ${item.adminEmail || ""} ${item.action || ""} ${item.targetName || ""} ${item.reason || ""}`.toLowerCase().includes(auditQuery.toLower()))
            .map((item) => (
              <div className="table-row" key={item.id}>
                <span>{item.createdAt?.toDate?.().toLocaleString(`${language}-DZ`) || "—"}</span>
                <span>{item.adminName || item.adminEmail || t("ui.admin.adminName")}</span>
                <span>{localizeAuditAction(item.action)}</span>
                <span>{item.targetName || item.targetId || "—"}</span>
                <span>{item.reason || "—"}</span>
              </div>
            ))}
        </div>
        </>}
        {section === "qr" && <QrManagementPanel user={user} language={language} />}
      </section>

      {formOpen && (
        <div className="modal-backdrop">
          <form className="opportunity-modal" onSubmit={addOpportunity}>
            <button type="button" className="modal-close" onClick={() => { setFormOpen(false); setEditingId(null); }} aria-label={t("admin.actions.close")}><X /></button>
            <h2>{editingId ? t("admin.editOpportunityTitle") : t("admin.upcomingFormTitle")}</h2>
            <div className="opportunity-modal-content">
            <label>{t("admin.fields.opportunityTitle")}<input value={form.title} onChange={(event) => setForm({ ...form, title:event.target.value })} required /></label>
            <label>{t("admin.fields.wilaya")}
              <select value={form.wilaya} onChange={(event) => setForm({ ...form, wilaya:event.target.value, daira:"", municipality:"" })} required>
                <option value="">{t("admin.placeholders.chooseWilaya")}</option>
                {locations.map((item) => <option key={item.code} value={item.name}>{item.code} - {localizedLocationName(item)}</option>)}
              </select>
            </label>
            <label>{t("admin.fields.daira")}
              <select value={form.daira} onChange={(event) => setForm({ ...form, daira:event.target.value, municipality:"" })} disabled={!form.wilaya} required>
                <option value="">{t("admin.placeholders.chooseDaira")}</option>
                {selectedWilaya?.dairas.map((item) => <option key={item.code} value={item.name}>{localizedLocationName(item)}</option>)}
              </select>
            </label>
            <label>{t("admin.fields.municipality")}
              <select value={form.municipality} onChange={(event) => setForm({ ...form, municipality:event.target.value })} disabled={!selectedDaira} required>
                <option value="">{t("admin.placeholders.chooseMunicipality")}</option>
                {selectedDaira?.municipalities.map((item) => <option key={item.code} value={item.name}>{localizedLocationName(item)}</option>)}
              </select>
            </label>
            <label>{t("admin.fields.neighborhood")}<input value={form.neighborhood} placeholder={t("admin.placeholders.neighborhood")} onChange={(event) => setForm({ ...form, neighborhood:event.target.value })} required /></label>
            <label>{t("admin.fields.date")}<input type="date" value={form.date} onChange={(event) => setForm({ ...form, date:event.target.value })} required /></label>
            <label>{t("admin.fields.spots")}<input type="number" min="1" value={form.spots} onChange={(event) => setForm({ ...form, spots:event.target.value })} required /></label>
            <label className="opportunity-image-upload">
              {t("admin.fields.coverPhoto")}
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setImageFile(file);
                  setImagePreview(URL.createObjectURL(file));
                  setForm({ ...form, image:"" });
                }}
              />
              {(imagePreview || isHttpUrl(form.image)) && (
                <div className="opportunity-image-preview">
                  <Image src={imagePreview || form.image} alt={t("admin.fields.coverPhoto")} fill sizes="280px" unoptimized />
                </div>
              )}
              {!imagePreview && !isHttpUrl(form.image) && (
                <span className="opportunity-image-empty"><Upload size={20} />{t("admin.actions.chooseCover")}</span>
              )}
            </label>
            <label>{t("admin.fields.coverPhotoUrl")}
              <input
                type="url"
                value={form.image}
                placeholder={t("admin.placeholders.imageUrl")}
                onChange={(event) => {
                  setImageFile(null);
                  setImagePreview("");
                  setForm({ ...form, image:event.target.value });
                }}
              />
            </label>
            <label>{t("admin.fields.meetingTime")}
              <input type="time" value={form.startTime || ""} onChange={(e) => setForm({ ...form, startTime:e.target.value })} required />
            </label>
            <label>{t("admin.fields.meetingPoint")}
              <input type="text" value={form.meetingPoint || ""} onChange={(e) => setForm({ ...form, meetingPoint:e.target.value })} placeholder={t("admin.placeholders.meetingPoint")} required />
            </label>
            {editingId && <>
            <label>{t("admin.fields.meetingMap")}
              <input type="url" value={form.meetingMapUrl || ""} onChange={(e) => setForm({ ...form, meetingMapUrl:e.target.value })} placeholder={t("admin.placeholders.mapsUrl")} />
            </label>
            <label>{t("admin.fields.supplies")}
              <input type="text" value={form.supplies || ""} onChange={(e) => setForm({ ...form, supplies:e.target.value })} />
            </label>
            <label>{t("admin.fields.coordinatorPhone")}
              <input type="tel" value={form.coordinatorPhone || ""} onChange={(e) => setForm({ ...form, coordinatorPhone:e.target.value })} />
            </label>
            <label>{t("admin.fields.category")}
              <input
                type="text"
                list="opportunity-categories"
                value={form.category}
                onChange={(e) => setForm({ ...form, category:e.target.value })}
                placeholder={t("admin.placeholders.categoryOpportunity")}
                required
              />
              <datalist id="opportunity-categories">
                <option value={t("ui.opportunity.categoryEnvironment")} />
                <option value={t("ui.extra.opportunity.categoryEducation")} />
                <option value={t("ui.extra.opportunity.categoryRelief")} />
                <option value={t("ui.extra.opportunity.categoryHealth")} />
              </datalist>
            </label>
            <label>{t("admin.fields.description")}
              <textarea
                value={form.description || ""}
                onChange={(event) => setForm({ ...form, description:event.target.value })}
                placeholder={t("admin.placeholders.description")}
                rows={4}
              />
            </label>
            <label>{t("admin.fields.achievementReport")}
              <textarea
                value={form.achievementReport || ""}
                onChange={(event) => setForm({ ...form, achievementReport:event.target.value })}
                placeholder={t("admin.placeholders.achievementReport")}
                rows={5}
              />
            </label>
            <div className="volunteer-tag-picker">
              <div className="volunteer-tag-head">
                <strong>{t("admin.fields.tagParticipants")}</strong>
                <button
                  type="button"
                  onClick={() => {
                    const opportunityRegistrations = registrations
                      .filter((item) => item.opportunityId === editingId)
                      .map((item) => item.userId);
                    const ids = opportunityRegistrations.length > 0
                      ? opportunityRegistrations
                      : volunteers.map((item) => item.uid);
                    setForm({ ...form, taggedVolunteerIds:[...new Set(ids)] });
                  }}
                >{t("admin.actions.selectAllRegistrants")}</button>
              </div>
              <label>
                {t("admin.fields.volunteerSearch")}
                <input
                  type="search"
                  value={volunteerTagQuery}
                  onChange={(event) => setVolunteerTagQuery(event.target.value)}
                  placeholder={t("admin.placeholders.tagVolunteer")}
                />
              </label>
              <div className="volunteer-tag-list">
                {volunteers
                  .filter((item) => `${item.name || ""} ${item.surname || ""} ${item.serialNumber || ""}`.toLowerCase().includes(volunteerTagQuery.toLowerCase()))
                  .slice(0, 30)
                  .map((item) => {
                    const selected = (form.taggedVolunteerIds || []).includes(item.uid);
                    return (
                      <button
                        type="button"
                        className={selected ? "selected" : ""}
                        key={item.uid}
                        onClick={() => {
                          const ids = form.taggedVolunteerIds || [];
                          setForm({
                            ...form,
                            taggedVolunteerIds:selected ? ids.filter((uid) => uid !== item.uid) : [...ids, item.uid],
                          });
                        }}
                      >
                        {item.photoURL
                          ? <Image src={item.photoURL} alt="" width={34} height={34} unoptimized />
                          : <span className="tag-avatar-fallback">{item.name?.[0] || t("ui.extra.opportunity.volunteerInitial")}</span>}
                        <span>@{item.name || t("ui.admin.volunteerDefault")} {item.surname || ""}</span>
                        <small>{item.serialNumber || ""}</small>
                      </button>
                    );
                  })}
              </div>
            </div>
            </>}
            </div>
            <div className="opportunity-modal-footer">
            <button className="primary-admin" type="submit"><Plus size={18} />{t("admin.actions.saveOpportunity")}</button>
            </div>
          </form>
        </div>
      )}
      {completedFormOpen && (
        <div className="modal-backdrop">
          <form className="opportunity-modal completed-initiative-form" onSubmit={saveCompletedInitiative}>
            <button type="button" className="modal-close" onClick={() => setCompletedFormOpen(false)} aria-label={t("admin.actions.close")}><X /></button>
            <h2>{t("admin.completedFormTitle")}</h2>
            <div className="opportunity-modal-content">
            <label>{t("admin.fields.completedTitle")}<input value={completedForm.title} onChange={(event) => setCompletedForm({ ...completedForm, title:event.target.value })} required /></label>
            <label>{t("admin.fields.completedPlace")}<input value={completedForm.location} placeholder={t("admin.placeholders.completedPlace")} onChange={(event) => setCompletedForm({ ...completedForm, location:event.target.value })} required /></label>
            <label>{t("admin.fields.category")}<input value={completedForm.category} placeholder={t("admin.placeholders.category")} onChange={(event) => setCompletedForm({ ...completedForm, category:event.target.value })} required /></label>
            <label>{t("admin.fields.completedDate")}<input type="date" value={completedForm.date} onChange={(event) => setCompletedForm({ ...completedForm, date:event.target.value })} required /></label>
            <label>{t("admin.fields.completedTime")}<input type="time" value={completedForm.time} onChange={(event) => setCompletedForm({ ...completedForm, time:event.target.value })} required /></label>
            <label>{t("admin.fields.description")}<textarea rows={3} value={completedForm.description} placeholder={t("admin.placeholders.description")} onChange={(event) => setCompletedForm({ ...completedForm, description:event.target.value })} required /></label>
            <label>{t("admin.fields.achievementReport")}<textarea rows={4} value={completedForm.achievementReport} placeholder={t("admin.placeholders.achievementReport")} onChange={(event) => setCompletedForm({ ...completedForm, achievementReport:event.target.value })} required /></label>
            <label>{t("admin.fields.images")}
              <input type="file" accept="image/*" multiple required onChange={async (event) => {
                const files = Array.from(event.target.files || []);
                if (files.length > 4) {
                  setActionError(t("admin.messages.maxImages"));
                  event.target.value = "";
                  return;
                }
                try {
                  setCompletedImages(await Promise.all(files.map((file) => compressImageFile(file, t))));
                  setActionError("");
                } catch (error) {
                  setActionError(error.message);
                }
              }} />
            </label>
            {completedImages.length > 0 && <div className="completed-image-previews">{completedImages.map((image, index) => <Image key={index} src={image} alt={`${t("admin.fields.images")} ${index + 1}`} width={76} height={64} unoptimized />)}</div>}
            <div className="volunteer-tag-picker">
              <strong>{t("admin.fields.taggedPeople")}</strong>
              <div className="volunteer-tag-list">
                {volunteers.map((member) => {
                  const selected = completedForm.taggedVolunteerIds.includes(member.uid);
                  return <button type="button" className={selected ? "selected" : ""} key={member.uid} onClick={() => setCompletedForm({
                    ...completedForm,
                    taggedVolunteerIds:selected
                      ? completedForm.taggedVolunteerIds.filter((uid) => uid !== member.uid)
                      : [...completedForm.taggedVolunteerIds, member.uid],
                  })}>{member.name} {member.surname} <small>{member.serialNumber || member.uid}</small></button>;
                })}
              </div>
            </div>
            </div>
            <div className="opportunity-modal-footer">
            <button className="primary-admin" type="submit"><Plus size={18} />{t("admin.actions.confirmPublish")}</button>
            </div>
          </form>
        </div>
      )}
      {awardTarget && (
        <div className="modal-backdrop" role="presentation">
          <form className="opportunity-modal points-modal" onSubmit={awardPoints} dir="rtl">
            <button type="button" className="modal-close" onClick={() => setAwardTarget(null)} aria-label={t("ui.admin.close")}><X /></button>
            <h2>{t("ui.admin.awardPointsTo")} {awardTarget.name} {awardTarget.surname}</h2>
            <label>{t("ui.admin.numberOfPoints")}
              <input type="number" min="1" step="1" value={awardAmount} onChange={(event) => setAwardAmount(event.target.value)} required />
            </label>
            <label>{t("ui.admin.awardReason")}
              <input value={awardReason} onChange={(event) => setAwardReason(event.target.value)} placeholder={t("ui.admin.awardReasonExample")} required />
            </label>
            {canSubmitAward && <button className="primary-admin" type="submit"><Plus size={18} />{t("ui.admin.confirmAward")}</button>}
          </form>
        </div>
      )}
    </main>
  );
}
