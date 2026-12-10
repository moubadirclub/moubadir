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
  const { language, t } = useLanguage();
  const { user, profile } = useAuth();
  const [joined, setJoined] = useState(false);
  const [certificateId, setCertificateId] = useState(null);
  const [attendanceConfirmed, setAttendanceConfirmed] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const [now] = useState(() => Date.now());
  const isFull = opportunity.isFull;
  if (opportunity.isHidden) return null;
  const categoryTranslations = {
    "بيئة": t("ui.opportunity.categoryEnvironment"),
    "تعليم": t("ui.extra.opportunity.categoryEducation"),
    "إغاثة": t("ui.extra.opportunity.categoryRelief"),
    "صحة": t("ui.extra.opportunity.categoryHealth"),
  };
  const displayDate = opportunity.date && !Number.isNaN(Date.parse(opportunity.date))
    ? new Date(`${opportunity.date}T00:00:00`).toLocaleDateString(`${language}-DZ`)
    : opportunity.date;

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
        const suspensionMessage = t("ui.opportunity.suspension").replace(
          "{date}",
          suspendedUntil.toLocaleDateString(`${language}-DZ`)
        );
        alert(suspensionMessage);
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
      const errorMessage = error.message === "No spots available"
        ? t("ui.extra.opportunity.noSpots")
        : error.message === "Registration closed"
          ? t("common.full")
          : error.message === "Opportunity not found"
            ? t("ui.extra.opportunity.notFound")
            : error.message;
      alert(errorMessage);
    }
  };

  return (
    <article className="opportunity-card">
      <div className="opportunity-image">
        <Image
          src={opportunity.image || "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=900&q=80"}
          alt={opportunity.title || t("ui.extra.opportunity.volunteerOpportunity")}
          fill
          sizes="(max-width:600px) 100vw, (max-width:900px) 50vw, 25vw"
          unoptimized
        />
        <span>{categoryTranslations[opportunity.category] || opportunity.category || t("ui.opportunity.categoryEnvironment")}</span>
      </div>
      <div className="opportunity-content">
        <h3>{opportunity.title}</h3>
        <div className="opportunity-meta">
          <span><MapPin size={16} />{opportunity.location}</span>
          {opportunity.meetingMapUrl && <a href={opportunity.meetingMapUrl} target="_blank" rel="noreferrer">{t("ui.opportunity.map")}</a>}
        </div>
        <div className="opportunity-meta"><span><CalendarDays size={16} />{displayDate}</span>{!opportunity.isCompleted && <span><Users size={16} />{t("ui.opportunity.remainingSeats")}: {Math.max(0, Number(opportunity.spots || 0))}</span>}</div>
        {(opportunity.description || opportunity.achievementReport) && (
          <p className="opportunity-report">
            {opportunity.achievementReport || opportunity.description}
          </p>
        )}
        {opportunity.meetingPoint && (
          <div className="opportunity-field-detail">
            <strong>{t("ui.opportunity.meetingPoint")}</strong> {opportunity.meetingPoint}
            {opportunity.meetingMapUrl && (
              <> · <a href={opportunity.meetingMapUrl} target="_blank" rel="noreferrer">{t("ui.opportunity.openMap")}</a></>
            )}
          </div>
        )}
        {opportunity.supplies && <div className="opportunity-field-detail"><strong>{t("ui.opportunity.supplies")}</strong> {opportunity.supplies}</div>}
        {opportunity.coordinatorPhone && joined && (
          <div className="opportunity-field-detail"><strong>{t("ui.opportunity.coordinator")}</strong> <a href={`tel:${opportunity.coordinatorPhone}`}>{opportunity.coordinatorPhone}</a></div>
        )}
        {Array.isArray(opportunity.taggedVolunteers || opportunity.participants) && (opportunity.taggedVolunteers || opportunity.participants).length > 0 && (
          <div className="opportunity-heroes">
            <strong>{t("ui.opportunity.heroes")}</strong>
            <div>
              {(opportunity.taggedVolunteers || opportunity.participants).slice(0, 8).map((member) => (
                <Link
                  href={`/volunteers/${encodeURIComponent(member.uid || member.serialNumber || "")}`}
                  key={member.uid || member.serialNumber}
                  title={`${t("ui.opportunity.openVolunteerCard")} ${member.name || t("ui.opportunity.volunteer")} ${member.surname || ""}`}
                >
                  {member.photoURL
                    ? <Image src={member.photoURL} alt="" width={30} height={30} unoptimized />
                    : <span>@{member.name?.[0] || t("ui.extra.opportunity.volunteerInitial")}</span>}
                  <b>@{member.name || t("ui.opportunity.volunteer")} {member.surname || ""}</b>
                </Link>
              ))}
            </div>
          </div>
        )}
        {!opportunity.isCompleted && (
          <AnimatedButton disabled={joined} onClick={joinOpportunity}>
            {waitlisted ? t("ui.opportunity.waitlist") : isFull ? t("common.full") : joined ? t("ui.opportunity.registered") : t("common.share")}
          </AnimatedButton>
        )}
        {joined && within24Hours && !attendanceConfirmed && (
          <button type="button" className="attendance-confirm-button" onClick={confirmAttendance}>{t("ui.opportunity.confirmAttendance")}</button>
        )}
        {attendanceConfirmed && <span className="attendance-confirmed">{t("ui.opportunity.attendanceConfirmed")}</span>}
        {certificateId && (
          <a className="animated-button" href={`/verify/${certificateId}`} target="_blank" rel="noreferrer">{t("ui.opportunity.downloadCertificate")}</a>
        )}
      </div>
    </article>
  );
}
