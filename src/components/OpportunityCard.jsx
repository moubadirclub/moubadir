"use client";

import { CalendarDays, MapPin, Users } from "lucide-react";
import AnimatedButton from "@/components/AnimatedButton";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { db, firebaseEnabled } from "@/lib/firebase";
import { doc, getDoc, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

export default function OpportunityCard({ opportunity }) {
  const { t } = useLanguage();
  const { user, profile } = useAuth();
  const [joined, setJoined] = useState(false);
  const [certificateId, setCertificateId] = useState(null);
  const [attendanceConfirmed, setAttendanceConfirmed] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const [now] = useState(() => Date.now());
  const isFull = opportunity.isFull;
  if (opportunity.isHidden) return null;

  const eventDate = opportunity.date ? new Date(opportunity.date) : null;
  const within24Hours = eventDate
    && !Number.isNaN(eventDate.getTime())
    && eventDate.getTime() - now <= 24 * 60 * 60 * 1000
    && eventDate.getTime() >= now;

  const confirmAttendance = async () => {
    if (!firebaseEnabled || !user) return;
    const registrationId = `${user.uid}_${opportunity.id}`;
    await updateDoc(doc(db, "registrations", registrationId), {
      attendanceConfirmed: true,
      attendanceConfirmedAt: serverTimestamp(),
      attendanceStatus: "confirmed",
    });
    setAttendanceConfirmed(true);
  };

  const joinOpportunity = async () => {
    if (!user) return;
    if (profile?.suspendedUntil) {
      const suspendedUntil = new Date(profile.suspendedUntil);
      if (!Number.isNaN(suspendedUntil.getTime()) && suspendedUntil.getTime() > Date.now()) {
        alert(`تم تعليق تسجيلك حتى ${suspendedUntil.toLocaleDateString("ar-DZ")} بسبب الالتزام.`);
        return;
      }
    }
    if (!firebaseEnabled) {
      setJoined(true);
      alert(t("common.share"));
      return;
    }

    try {
      const registrationId = `${user.uid}_${opportunity.id}`;
      const registrationRef = doc(db, "registrations", registrationId);
      const existing = await getDoc(registrationRef);
      if (existing.exists()) {
        setJoined(true);
        setCertificateId(existing.data().certificateId || null);
        setAttendanceConfirmed(Boolean(existing.data().attendanceConfirmed));
        setWaitlisted(Boolean(existing.data().waitlisted));
        return;
      }

      await runTransaction(db, async (transaction) => {
        const opportunityRef = doc(db, "opportunities", opportunity.id);
        const opportunitySnap = await transaction.get(opportunityRef);
        if (!opportunitySnap.exists()) throw new Error("Opportunity not found");
        const opportunityData = opportunitySnap.data();
        if (opportunityData.isFull) {
          transaction.set(registrationRef, {
            opportunityId: opportunity.id,
            userId: user.uid,
            email: user.email,
            name: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
            phone: profile?.phone || "",
            wilaya: profile?.wilaya || "",
            municipality: profile?.municipality || "",
            daira: profile?.daira || "",
            serialNumber: profile?.serialNumber || "",
            attendanceStatus: "waitlist",
            confirmed: false,
            waitlisted: true,
            registeredAt: serverTimestamp(),
          });
          setWaitlisted(true);
          return;
        }
        const spots = Number(opportunityData.spots || 0);
        if (spots <= 0) throw new Error("No spots available");
        transaction.update(opportunityRef, {
          spots: spots - 1,
          isFull: spots - 1 <= 0,
          updatedAt: serverTimestamp(),
        });
        transaction.set(registrationRef, {
          opportunityId: opportunity.id,
          userId: user.uid,
          email: user.email,
          name: `${profile?.name || ""} ${profile?.surname || ""}`.trim(),
          phone: profile?.phone || "",
          wilaya: profile?.wilaya || "",
          municipality: profile?.municipality || "",
          daira: profile?.daira || "",
          serialNumber: profile?.serialNumber || "",
          attendanceStatus: "pending",
          confirmed: false,
          registeredAt: serverTimestamp(),
        });
      });
      setJoined(true);
    } catch (error) {
      alert(error.message === "No spots available" || error.message === "Registration closed" ? t("common.full") : error.message);
    }
  };

  return (
    <article className="opportunity-card">
      <div className="opportunity-image">
        <Image
          src={opportunity.image || "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=900&q=80"}
          alt={opportunity.title || "Volunteer opportunity"}
          fill
          sizes="(max-width:600px) 100vw, (max-width:900px) 50vw, 25vw"
          unoptimized
        />
        <span>{opportunity.category || "بيئة"}</span>
      </div>
      <div className="opportunity-content">
        <h3>{opportunity.title}</h3>
        <div className="opportunity-meta">
          <span><MapPin size={16} />{opportunity.location}</span>
          {opportunity.meetingMapUrl && <a href={opportunity.meetingMapUrl} target="_blank" rel="noreferrer">الخريطة</a>}
        </div>
        <div className="opportunity-meta"><span><CalendarDays size={16} />{opportunity.date}</span><span><Users size={16} />المقاعد المتبقية: {Math.max(0, Number(opportunity.spots || 0))}</span></div>
        {(opportunity.description || opportunity.achievementReport) && (
          <p className="opportunity-report">
            {opportunity.achievementReport || opportunity.description}
          </p>
        )}
        {opportunity.meetingPoint && (
          <div className="opportunity-field-detail">
            <strong>نقطة التجمع:</strong> {opportunity.meetingPoint}
            {opportunity.meetingMapUrl && (
              <> · <a href={opportunity.meetingMapUrl} target="_blank" rel="noreferrer">فتح الخريطة</a></>
            )}
          </div>
        )}
        {opportunity.supplies && <div className="opportunity-field-detail"><strong>المستلزمات:</strong> {opportunity.supplies}</div>}
        {opportunity.coordinatorPhone && joined && (
          <div className="opportunity-field-detail"><strong>منسق المبادرة:</strong> <a href={`tel:${opportunity.coordinatorPhone}`}>{opportunity.coordinatorPhone}</a></div>
        )}
        {Array.isArray(opportunity.taggedVolunteers || opportunity.participants) && (opportunity.taggedVolunteers || opportunity.participants).length > 0 && (
          <div className="opportunity-heroes">
            <strong>أبطال المبادرة</strong>
            <div>
              {(opportunity.taggedVolunteers || opportunity.participants).slice(0, 8).map((member) => (
                <Link
                  href={`/volunteers/${encodeURIComponent(member.uid || member.serialNumber || "")}`}
                  key={member.uid || member.serialNumber}
                  title={`فتح بطاقة ${member.name || "المتطوع"} ${member.surname || ""}`}
                >
                  {member.photoURL
                    ? <Image src={member.photoURL} alt="" width={30} height={30} unoptimized />
                    : <span>@{member.name?.[0] || "م"}</span>}
                  <b>@{member.name || "متطوع"} {member.surname || ""}</b>
                </Link>
              ))}
            </div>
          </div>
        )}
        <AnimatedButton disabled={joined} onClick={joinOpportunity}>
          {waitlisted ? "قائمة الانتظار" : isFull ? t("common.full") : joined ? "تم التسجيل" : t("common.share")}
        </AnimatedButton>
        {joined && within24Hours && !attendanceConfirmed && (
          <button type="button" className="attendance-confirm-button" onClick={confirmAttendance}>تأكيد حضوري</button>
        )}
        {attendanceConfirmed && <span className="attendance-confirmed">تم تأكيد حضورك</span>}
        {certificateId && (
          <a className="animated-button" href={`/verify/${certificateId}`} target="_blank" rel="noreferrer">تحميل الشهادة المعتمدة</a>
        )}
      </div>
    </article>
  );
}
