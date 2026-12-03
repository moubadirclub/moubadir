"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Download, Eye, EyeOff, Moon, Plus, Search, Sun, Trash2, Upload, X } from "lucide-react";
import { addDoc, collection, deleteDoc, doc, getDocs, runTransaction, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { auth, db, firebaseEnabled, storage } from "@/lib/firebase";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { sendPasswordResetEmail } from "firebase/auth";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export default function AdminPage() {
  const { user, profile } = useAuth();
  const { theme, toggleTheme } = useTheme();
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
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [awardTarget, setAwardTarget] = useState(null);
  const [awardAmount, setAwardAmount] = useState("10");
  const [awardReason, setAwardReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [form, setForm] = useState({ title:"", category:"بيئة", location:"", date:"", spots:"20", image:"", meetingPoint:"", meetingMapUrl:"", supplies:"", coordinatorPhone:"", startTime:"", description:"", achievementReport:"", taggedVolunteerIds:[], isFull:false });
  const [suggestions, setSuggestions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditQuery, setAuditQuery] = useState("");
  const [selectedOpportunityId, setSelectedOpportunityId] = useState("");
  const [teamSize, setTeamSize] = useState("20");
  const [challenges, setChallenges] = useState([]);
  const [volunteerTagQuery, setVolunteerTagQuery] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [imageFile, setImageFile] = useState(null);

  const adminEmails = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "").split(",").filter(Boolean);
  const isAdmin = Boolean(
    user && (
      profile?.role === "admin"
      || adminEmails.includes(user.email)
      || user.email?.toLowerCase() === "mamobaby3@gmail.com"
      || (!firebaseEnabled && user.uid === "demo-admin")
    )
  );

  useEffect(() => {
    if (!firebaseEnabled) return;
    (async () => {
      try {
        const [opportunitySnap, userSnap, registrationSnap, suggestionSnap, auditSnap, challengeSubmissionSnap] = await Promise.all([
          getDocs(collection(db, "opportunities")),
          getDocs(collection(db, "users")),
          getDocs(collection(db, "registrations")),
          getDocs(collection(db, "suggestions")),
          getDocs(collection(db, "auditLogs")),
          getDocs(collection(db, "challengeSubmissions")),
        ]);
        setOpportunities(opportunitySnap.docs.map((item) => ({ id:item.id, ...item.data() })));
        setVolunteers(userSnap.docs.map((item) => ({ uid:item.id, ...item.data() })));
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
      } catch (error) {
        setActionError(`تعذر تحميل بيانات الإدارة: ${error.message}`);
      }
    })();
  }, []);

  const filtered = useMemo(() => volunteers.filter((item) => {
    const haystack = `${item.name || ""} ${item.surname || ""} ${item.email || ""}`.toLowerCase();
    return haystack.includes(query.toLowerCase()) && (!wilayaFilter || item.wilaya === wilayaFilter);
  }), [volunteers, query, wilayaFilter]);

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
      setActionError(`تعذر تحديث حالة الحضور: ${error.message}`);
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
      setActionError(`تعذر فك التعليق: ${error.message}`);
    }
  };

  const addOpportunity = async (event) => {
    event.preventDefault();
    setActionError("");
    try {
      let uploadedImage = form.image || "";
      if (imageFile && storage) {
        const imageRef = ref(storage, `opportunities/${user.uid}-${Date.now()}-${imageFile.name}`);
        const snapshot = await uploadBytes(imageRef, imageFile, { contentType:imageFile.type });
        uploadedImage = await getDownloadURL(snapshot.ref);
      }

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
        spots:Number(form.spots),
        image:uploadedImage || "/logo.jpg",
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
      setActionError(`تعذر حفظ الفرصة: ${error.message}`);
    }
  };

  const removeOpportunity = async (id) => {
    if (!window.confirm("هل أنت متأكد من حذف فرصة التطوع؟")) return;
    setActionError("");
    try {
      if (firebaseEnabled) await deleteDoc(doc(db, "opportunities", id));
      setOpportunities((items) => items.filter((item) => item.id !== id));
      await writeAudit({ action:"حذف مبادرة", targetId:id, targetName:id, reason:"حذف المبادرة من لوحة الإدارة" });
    } catch (error) {
      setActionError(`تعذر حذف الفرصة: ${error.message}`);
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
      setActionError(`تعذر تحديث حالة التسجيل: ${error.message}`);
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
      setActionError(`تعذر تغيير ظهور الفرصة: ${error.message}`);
    }
  };

  const deleteVolunteer = async (item) => {
    if (!window.confirm(`هل تريد حذف حساب ${item.name || ""} ${item.surname || ""} نهائياً من قاعدة البيانات؟`)) return;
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
          if (!response.ok) throw new Error("تعذر حذف حساب Firebase Authentication. تم حذف ملف Firestore فقط.");
        } else {
          setActionError("تم حذف ملف Firestore؛ يلزم إعداد دالة Cloud Function لحذف حساب Firebase Authentication كاملاً.");
        }
      }
      setVolunteers((items) => items.filter((row) => row.uid !== item.uid));
      await writeAudit({ action:"حذف حساب متطوع", targetId:item.uid, targetName:`${item.name || ""} ${item.surname || ""}`.trim(), reason:"حذف حساب المتطوع من لوحة الإدارة" });
    } catch (error) {
      setActionError(`تعذر حذف الحساب: ${error.message}`);
    }
  };

  const adjustPoints = async (item, amount) => {
    const points = Number(amount);
    if (!Number.isInteger(points) || points === 0) {
      setActionError("أدخل عدداً صحيحاً يختلف عن صفر.");
      return;
    }
    setActionError("");
    try {
      const nextPoints = Math.max(0, Number(item.points || 0) + points);
      if (firebaseEnabled) {
        await runTransaction(db, async (transaction) => {
          const ref = doc(db, "users", item.uid);
          const snap = await transaction.get(ref);
          if (!snap.exists()) throw new Error("ملف المتطوع غير موجود.");
          transaction.update(ref, { points: nextPoints, updatedAt: serverTimestamp() });
        });
      }
      setVolunteers((items) => items.map((row) => row.uid === item.uid ? { ...row, points: nextPoints } : row));
      await writeAudit({ action:"تعديل رصيد نقاط", targetId:item.uid, targetName:`${item.name || ""} ${item.surname || ""}`.trim(), reason:`المقدار: ${points}` });
    } catch (error) {
      setActionError(`تعذر تعديل الرصيد: ${error.message}`);
    }
  };

  const resetMemberPassword = async (item) => {
    if (!firebaseEnabled) {
      setActionError("استعادة كلمات المرور متاحة فقط عند تفعيل Firebase.");
      return;
    }
    if (!(user.email || "").toLowerCase().endsWith("@gmail.com") || user.email.toLower?.().toLowerCase() !== "mamobaby3@gmail.com") {
      setActionError("هذه العملية مقيدة بحساب الأدمن المعتمد.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, item.email);
      setActionError("");
      window.alert(`تم إرسال رابط استعادة كلمة المرور إلى ${item.email}`);
    } catch (error) {
      setActionError(`تعذر إرسال الاستعادة: ${error.message}`);
    }
  };

  const awardPoints = async (event) => {
    event.preventDefault();
    const points = Number(awardAmount);
    if (!Number.isInteger(points) || points <= 0 || !awardReason.trim()) {
      setActionError("أدخل عدداً صحيحاً موجباً للنقاط وسبب منحها.");
      return;
    }
    setActionError("");
    try {
      const monthDate = new Date();
      const monthId = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`;
      const name = `${awardTarget.name || ""} ${awardTarget.surname || ""}`.trim() || "متطوع";
      const currentPoints = Number(awardTarget.points ?? 0);
      if (firebaseEnabled) {
        const userRef = doc(db, "users", awardTarget.uid);
        const scoreRef = doc(db, "monthlyScores", `${monthId}_${awardTarget.uid}`);
        const notificationRef = doc(collection(db, "notifications"));
        await runTransaction(db, async (transaction) => {
          const userSnap = await transaction.get(userRef);
          const scoreSnap = await transaction.get(scoreRef);
          if (!userSnap.exists()) throw new Error("ملف المتطوع غير موجود.");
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
            title:"تمت إضافة نقاط إلى رصيدك",
            message:`حصلت على ${points} نقطة بسبب: ${awardReason.trim()}`,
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
      setActionError(`تعذر منح النقاط: ${error.message}`);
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
          if (!registrationSnap.exists()) throw new Error("سجل المشاركة غير موجود.");
          if (registrationSnap.data().confirmed) return;
          const userData = userSnap.exists() ? userSnap.data() : {};
          const volunteerName = `${userData.name || ""} ${userData.surname || ""}`.trim()
            || registration.name
            || "متطوع مبادر";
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
            transaction.update(userRef, {
              points:Number(userData.points || 0) + 10,
              hours:Number(userData.hours || 0) + 2,
              updatedAt:serverTimestamp(),
            });
          }
        });
      }
      window.alert("تم تأكيد المشاركة وإتاحة الشهادة الإلكترونية.");
      await writeAudit({ action:"تأكيد مشاركة وإصدار شهادة", targetId:registration.userId || registration.id, targetName:registration.name || "", reason:registration.opportunityTitle || "مشاركة تطوعية" });
    } catch (error) {
      setActionError(`تعذر تأكيد المشاركة: ${error.message}`);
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
      ["الاسم الكامل","name"],
      ["رقم الهاتف","phone"],
      ["البريد الإلكتروني","email"],
      ["الولاية","wilaya"],
      ["البلدية","municipality"],
      ["الرقم التسلسلي","serialNumber"],
      ["الرصيد","points"],
      ["حالة الحضور","attendanceStatus"],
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
      `قائمة المشرف الميداني - ${opportunity.title}`,
      `نقطة التجمع: ${opportunity.meetingPoint || "غير محدد"}`,
      `المستلزمات: ${opportunity.supplies || "غير محدد"}`,
      "",
      ...rows.map((item, index) => `${index + 1}. ${item.name || "متطوع"} — ${item.phone || "بدون هاتف"} — ${item.attendanceStatus === "present" ? "حاضر" : item.attendanceStatus === "absent" ? "غائب" : "مسجل"}`),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setActionError("");
  };

  const copyReminder = async (opportunity) => {
    const rows = registrations.filter((item) => item.opportunityId === opportunity.id);
    const text = [
      `تذكير مبادرة: ${opportunity.title}`,
      `التاريخ والوقت: ${opportunity.date}${opportunity.startTime ? ` - ${opportunity.startTime}` : ""}`,
      `نقطة التجمع: ${opportunity.meetingPoint || "سيتم تأكيدها من المنسق"}`,
      opportunity.meetingMapUrl ? `الموقع على الخريطة: ${opportunity.meetingMapUrl}` : "",
      `المستلزمات: ${opportunity.supplies || "غير محدد"}`,
      `منسق المبادرة: ${opportunity.coordinatorPhone || "غير محدد"}`,
      "",
      "المسجلون:",
      ...rows.map((item, index) => `${index + 1}. ${item.name || "متطوع"} — ${item.phone || "بدون رقم"}`),
    ].filter(Boolean).join("\n");
    await navigator.clipboard.writeText(text);
  };

  const rankedVolunteers = useMemo(() => {
    const selected = opportunities.find((item) => item.id === selectedOpportunityId);
    const location = selected?.location || "";
    return [...volunteers]
      .filter((item) => !item.suspendedUntil)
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

  const approveSuggestion = async (suggestion) => {
    setActionError("");
    try {
      if (firebaseEnabled) {
        await updateDoc(doc(db, "suggestions", suggestion.id), {
          status:"approved",
          approvedAt:serverTimestamp(),
          approvedBy:user.uid,
        });
      }
      setSuggestions((items) => items.map((item) => item.id === suggestion.id ? {...item, status:"approved"} : item));
    } catch (error) {
      setActionError(`تعذر اعتماد الاقتراح: ${error.message}`);
    }
  };

  const rejectSuggestion = async (suggestion) => {
    setActionError("");
    try {
      if (firebaseEnabled) await updateDoc(doc(db, "suggestions", suggestion.id), { status:"rejected", rejectedAt:serverTimestamp() });
      setSuggestions((items) => items.map((item) => item.id === suggestion.id ? {...item, status:"rejected"} : item));
    } catch (error) {
      setActionError(`تعذر رفض الاقتراح: ${error.message}`);
    }
  };

  const reviewChallenge = async (submission, status) => {
    setActionError("");
    try {
      if (firebaseEnabled) {
        await updateDoc(doc(db, "challengeSubmissions", submission.id), {
          status,
          reviewedAt: serverTimestamp(),
          reviewedBy: user.uid,
        });
        if (status === "approved") {
          await adjustPoints({ uid:submission.userId, points:submission.currentPoints || 0 }, Number(submission.points || 10));
        }
      }
      setChallenges((items) => items.map((item) => item.id === submission.id ? { ...item, status } : item));
      await writeAudit({
        action: status === "approved" ? "اعتماد تحدي سريع" : "رفض تحدي سريع",
        targetId: submission.userId || "",
        targetName: submission.userName || "",
        reason: status,
      });
    } catch (error) {
      setActionError(`تعذر مراجعة التحدي: ${error.message}`);
    }
  };

  if (!user) return <main className="admin-denied"><h1>يرجى تسجيل الدخول أولاً</h1><Link href="/">العودة للرئيسية</Link></main>;
  if (!isAdmin) return <main className="admin-denied"><h1>صلاحية الأدمن مطلوبة</h1><Link href="/">العودة للرئيسية</Link></main>;

  return (
    <main className="admin-page" dir="rtl">
      <aside className="admin-sidebar">
        <Image src="/logo.jpg" alt="Rise & Lead" width={70} height={70} />
        <nav><Link href="/" className="active"><ArrowLeft size={18} />لوحة الإدارة</Link><Link href="/">الصفحة الرئيسية</Link></nav>
      </aside>
      <section className="admin-content">
        <header className="admin-header"><div><span>لوحة التحكم</span><h1>مرحباً، {profile?.name || "الأدمن"}</h1></div>
          <button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الليلي"}>
            {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </header>
        {actionError && <p className="admin-error" role="alert">{actionError}</p>}
        <div className="admin-section-head"><h2>إدارة فرص التطوع</h2><button className="primary-admin" onClick={() => {
          setEditingId(null);
          setActionError("");
          setForm({ title:"", category:"بيئة", location:"", date:"", spots:"20", image:"", meetingPoint:"", meetingMapUrl:"", supplies:"", coordinatorPhone:"", startTime:"", description:"", achievementReport:"", taggedVolunteerIds:[], isFull:false });
          setImageFile(null);
          setImagePreview("");
          setFormOpen(true);
        }}><Plus size={18} />إضافة فرصة</button></div>
        <div className="admin-table opportunities-table">
          <div className="table-row table-head"><b>الفرصة</b><b>الموقع</b><b>التاريخ</b><b>الحالة</b><b>إجراءات</b></div>
          {opportunities.map((item) => (
            <div className="table-row" key={item.id}>
              <span>{item.title}</span><span>{item.location}</span><span>{item.date}</span>
              <span className={item.isHidden ? "status hidden-status" : item.isFull ? "status closed" : "status"}>{item.isHidden ? "مخفية" : item.isFull ? "مغلقة" : "مفتوحة"}</span>
              <span className="table-actions">
                <button onClick={() => {
                  setEditingId(item.id);
                  setActionError("");
                  setForm({
                    title:item.title || "",
                    category:item.category || "بيئة",
                    location:item.location || "",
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
                  setImagePreview(item.image && item.image !== "/logo.jpg" ? item.image : "");
                  setFormOpen(true);
                }}>تعديل</button>
                <button onClick={() => toggleFull(item)}>{item.isFull ? "فتح التسجيل" : "إغلاق التسجيل"}</button>
                <button className="visibility-action" onClick={() => toggleHidden(item)} aria-label={item.isHidden ? "إظهار الفرصة" : "إخفاء الفرصة"}>
                  {item.isHidden ? <Eye size={16} /> : <EyeOff size={16} />}{item.isHidden ? "إظهار" : "إخفاء"}
                </button>
                <button className="delete-action" onClick={() => removeOpportunity(item.id)} aria-label="حذف"><Trash2 size={16} /></button>
                <button onClick={() => exportOpportunityParticipants(item)}>تصدير المشاركين</button>
                <button onClick={() => copySupervisorList(item)}>نسخ للمشرف</button>
                <button onClick={() => copyReminder(item)}>نسخ تذكير 24س</button>
              </span>
            </div>
          ))}
        </div>

        <div className="admin-section-head volunteers-head"><h2>إدارة المتطوعين</h2><button className="export-button" onClick={exportCsv}><Download size={18} />تصدير CSV</button></div>
        <div className="admin-filters" dir="rtl">
          <label><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="بحث بالاسم أو البريد..." /></label>
          <select value={wilayaFilter} onChange={(e) => setWilayaFilter(e.target.value)}><option value="">جميع الولايات</option>{[...new Set(volunteers.map((item) => item.wilaya).filter(Boolean))].map((item) => <option key={item}>{item}</option>)}</select>
        </div>
        <div className="admin-table volunteer-table">
          <div className="table-row table-head"><b>المتطوع</b><b>البريد</b><b>الميلاد</b><b>الولاية</b><b>البلدية</b><b>الدائرة</b><b>النقاط</b><b>الموافقة</b><b>إجراءات</b></div>
          {filtered.map((item) => (
            <div className="table-row" key={item.uid}>
              <span>{item.name} {item.surname}</span><span>{item.email}</span><span>{item.birth}</span><span>{item.wilaya}</span><span>{item.municipality}</span><span>{item.daira}</span><span>{item.points ?? 0}</span><span>{item.acceptedTerms ? "نعم" : "لا"}</span>
              <span className="table-actions">
                <button className="award-action" onClick={() => { setAwardTarget(item); setActionError(""); }}>منح نقاط</button>
                <button onClick={() => {
                  const amount = window.prompt("أدخل مقدار الخصم (مثال: -10 أو 10):", "-10");
                  if (amount !== null) adjustPoints(item, amount);
                }}>تعديل الرصيد</button>
                <button onClick={() => resetMemberPassword(item)}>استعادة كلمة المرور</button>
                {item.suspendedUntil
                  ? <button className="award-action" onClick={() => liftSuspension(item)}>فك التعليق</button>
                  : null}
                <button className="delete-action" onClick={() => deleteVolunteer(item)} aria-label="حذف الحساب"><Trash2 size={16} /></button>
              </span>
            </div>
          ))}
        </div>

        <div className="admin-section-head registrations-head"><h2>اقتراحات المبادرات والتأييدات</h2></div>
        <div className="admin-table registrations-table">
          <div className="table-row table-head"><b>الاقتراح</b><b>المقترح</b><b>التأييدات</b><b>الحالة</b><b>الإجراء</b></div>
          {suggestions.map((item) => (
            <div className="table-row" key={item.id}>
              <span>{item.title}</span>
              <span>{item.authorName || "متطوع"}</span>
              <span>{item.votes || 0}</span>
              <span>{item.status === "approved" ? "معتمد" : item.status === "rejected" ? "مرفوض" : "بانتظار الاعتماد"}</span>
              <span className="table-actions">
                {item.status !== "approved" && <button onClick={() => approveSuggestion(item)}>اعتماد</button>}
                {item.status !== "rejected" && <button onClick={() => rejectSuggestion(item)}>رفض</button>}
              </span>
            </div>
          ))}
        </div>

        <div className="admin-section-head registrations-head"><h2>تسجيلات التطوع</h2></div>
        <div className="admin-table registrations-table">
          <div className="table-row table-head"><b>المبادرة</b><b>المتطوع</b><b>البريد</b><b>الولاية</b><b>البلدية</b><b>التاريخ</b><b>الشهادة</b></div>
          {registrations.map((item) => (
            <div className="table-row" key={item.id}>
              <span>{item.opportunityTitle}</span>
              <span>{item.name || "متطوع مسجل"}</span>
              <span>{item.email}</span>
              <span>{item.wilaya || "—"}</span>
              <span>{item.municipality || "—"}</span>
              <span>{typeof item.registeredAt?.toDate === "function" ? item.registeredAt.toDate().toLocaleDateString("ar-DZ") : (item.registeredAt || "—")}</span>
              <span className="table-actions">
                <button onClick={() => confirmParticipation(item)}>{item.confirmed ? "مؤكدة" : "تأكيد المشاركة"}</button>
                <button onClick={() => markAttendance(item, "present")}>حاضر</button>
                <button onClick={() => markAttendance(item, "absent")}>غائب</button>
                <button onClick={() => markAttendance(item, "excused")}>اعتذار</button>
              </span>
            </div>
          ))}
        </div>

        <div className="admin-section-head registrations-head"><h2>اختيار فريق مبادرة وترتيب جاهزية المتطوعين</h2></div>
        <div className="admin-team-toolbar">
          <select value={selectedOpportunityId} onChange={(event) => setSelectedOpportunityId(event.target.value)}>
            <option value="">اختر مبادرة</option>
            {opportunities.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <select value={teamSize} onChange={(event) => setTeamSize(event.target.value)}>
            <option value="20">أفضل 20 متطوعاً جاهزاً</option>
            <option value="10">أفضل 10 متطوعين</option>
            <option value="30">أفضل 30 متطوعاً</option>
          </select>
        </div>
        <div className="admin-team-list">
          {rankedVolunteers.map((item, index) => (
            <article key={item.uid}>
              <b>{index + 1}</b>
              <span>{item.name} {item.surname}</span>
              <span>{item.wilaya || "—"} / {item.municipality || "—"}</span>
              <span>{item.points ?? 0} نقطة</span>
              <span>{registrations.filter((row) => row.userId === item.uid).length} مشاركة</span>
            </article>
          ))}
        </div>

        <div className="admin-section-head registrations-head"><h2>التحديات السريعة وإثباتات الإنجاز</h2></div>
        <div className="admin-table registrations-table">
          <div className="table-row table-head"><b>المتطوع</b><b>التحدي</b><b>الإثبات</b><b>الحالة</b><b>الإجراء</b></div>
          {challenges.map((item) => (
            <div className="table-row" key={item.id}>
              <span>{item.userName || "متطوع"}</span>
              <span>{item.challengeTitle || "تحدي سريع"}</span>
              <span>{item.proofUrl ? <a href={item.proofUrl} target="_blank" rel="noreferrer">عرض الإثبات</a> : item.proofText || "—"}</span>
              <span>{item.status || "pending"}</span>
              <span className="table-actions">
                <button onClick={() => reviewChallenge(item, "approved")}>اعتماد ومنح النقاط</button>
                <button onClick={() => reviewChallenge(item, "rejected")}>رفض</button>
              </span>
            </div>
          ))}
        </div>

        <div className="admin-section-head registrations-head"><h2>سجل التدقيق الإداري</h2></div>
        <div className="admin-filters">
          <label><Search size={17} /><input value={auditQuery} onChange={(event) => setAuditQuery(event.target.value)} placeholder="بحث في السجل والإجراءات والأعضاء..." /></label>
        </div>
        <div className="admin-table audit-table">
          <div className="table-row table-head"><b>الوقت</b><b>الأدمن</b><b>الإجراء</b><b>العضو المعني</b><b>السبب</b></div>
          {auditLogs
            .filter((item) => `${item.adminName || ""} ${item.adminEmail || ""} ${item.action || ""} ${item.targetName || ""} ${item.reason || ""}`.toLowerCase().includes(auditQuery.toLower()))
            .map((item) => (
              <div className="table-row" key={item.id}>
                <span>{item.createdAt?.toDate?.().toLocaleString("ar-DZ") || "—"}</span>
                <span>{item.adminName || item.adminEmail || "أدمن"}</span>
                <span>{item.action}</span>
                <span>{item.targetName || item.targetId || "—"}</span>
                <span>{item.reason || "—"}</span>
              </div>
            ))}
        </div>
      </section>

      {formOpen && (
        <div className="modal-backdrop">
          <form className="opportunity-modal" onSubmit={addOpportunity}>
            <button type="button" className="modal-close" onClick={() => { setFormOpen(false); setEditingId(null); }}><X /></button>
            <h2>{editingId ? "تعديل فرصة التطوع" : "إضافة فرصة تطوع"}</h2>
            {["title","location","date","spots"].map((field) => (
              <label key={field}>{field === "title" ? "عنوان الفرصة" : field === "location" ? "المكان (الولاية / البلدية / الحي)" : field === "date" ? "التاريخ" : "عدد الأماكن"}
                <input type={field === "date" ? "date" : field === "spots" ? "number" : "text"} value={form[field]} onChange={(e) => setForm({ ...form, [field]:e.target.value })} required />
              </label>
            ))}
            <label className="opportunity-image-upload">
              صورة المبادرة
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setImageFile(file);
                  setImagePreview(URL.createObjectURL(file));
                }}
              />
              {(imagePreview || form.image) && (
                <div className="opportunity-image-preview">
                  <Image src={imagePreview || form.image} alt="معاينة صورة المبادرة" fill sizes="280px" unoptimized />
                </div>
              )}
              {!imagePreview && !form.image && (
                <span className="opportunity-image-empty"><Upload size={20} />اختر صورة من الجهاز</span>
              )}
            </label>
            <label>وقت المبادرة
              <input type="time" value={form.startTime || ""} onChange={(e) => setForm({ ...form, startTime:e.target.value })} />
            </label>
            <label>نقطة التجمع
              <input type="text" value={form.meetingPoint || ""} onChange={(e) => setForm({ ...form, meetingPoint:e.target.value })} placeholder="اسم أو عنوان نقطة التجمع" />
            </label>
            <label>رابط Google Maps
              <input type="url" value={form.meetingMapUrl || ""} onChange={(e) => setForm({ ...form, meetingMapUrl:e.target.value })} placeholder="https://maps.google.com/..." />
            </label>
            <label>المستلزمات المطلوبة
              <input type="text" value={form.supplies || ""} onChange={(e) => setForm({ ...form, supplies:e.target.value })} placeholder="قفازات، زجاجة ماء، ملابس مريحة..." />
            </label>
            <label>رقم منسق المبادرة
              <input type="tel" value={form.coordinatorPhone || ""} onChange={(e) => setForm({ ...form, coordinatorPhone:e.target.value })} placeholder="05xxxxxxxx" />
            </label>
            <label>التصنيف
              <input
                type="text"
                list="opportunity-categories"
                value={form.category}
                onChange={(e) => setForm({ ...form, category:e.target.value })}
                placeholder="اكتب تصنيف الفرصة"
                required
              />
              <datalist id="opportunity-categories">
                <option value="بيئة" />
                <option value="تعليم" />
                <option value="إغاثة" />
                <option value="صحة" />
              </datalist>
            </label>
            <label>وصف المبادرة
              <textarea
                value={form.description || ""}
                onChange={(event) => setForm({ ...form, description:event.target.value })}
                placeholder="اكتب خطة المبادرة ووصف النشاط المتوقع..."
                rows={4}
              />
            </label>
            <label>تقرير الإنجاز / ما فعلناه بالضبط
              <textarea
                value={form.achievementReport || ""}
                onChange={(event) => setForm({ ...form, achievementReport:event.target.value })}
                placeholder="صف بالتفصيل العمل المنجز في الميدان والنتائج المحققة..."
                rows={5}
              />
            </label>
            <div className="volunteer-tag-picker">
              <div className="volunteer-tag-head">
                <strong>الإشارة إلى المشاركين</strong>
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
                >تحديد جميع المسجلين</button>
              </div>
              <label>
                بحث بالاسم أو الرقم التسلسلي
                <input
                  type="search"
                  value={volunteerTagQuery}
                  onChange={(event) => setVolunteerTagQuery(event.target.value)}
                  placeholder="@اسم المتطوع"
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
                          : <span className="tag-avatar-fallback">{item.name?.[0] || "م"}</span>}
                        <span>@{item.name || "متطوع"} {item.surname || ""}</span>
                        <small>{item.serialNumber || ""}</small>
                      </button>
                    );
                  })}
              </div>
            </div>
            <button className="primary-admin" type="submit"><Plus size={18} />حفظ الفرصة</button>
          </form>
        </div>
      )}
      {awardTarget && (
        <div className="modal-backdrop" role="presentation">
          <form className="opportunity-modal points-modal" onSubmit={awardPoints} dir="rtl">
            <button type="button" className="modal-close" onClick={() => setAwardTarget(null)} aria-label="إغلاق"><X /></button>
            <h2>منح نقاط إلى {awardTarget.name} {awardTarget.surname}</h2>
            <label>عدد النقاط
              <input type="number" min="1" step="1" value={awardAmount} onChange={(event) => setAwardAmount(event.target.value)} required />
            </label>
            <label>سبب المنح والسلوك
              <input value={awardReason} onChange={(event) => setAwardReason(event.target.value)} placeholder="مثال: الالتزام والمبادرة في النشاط" required />
            </label>
            <button className="primary-admin" type="submit"><Plus size={18} />تأكيد منح النقاط</button>
          </form>
        </div>
      )}
    </main>
  );
}
