"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin, Users, X } from "lucide-react";
import AnimatedButton from "@/components/AnimatedButton";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { db, firebaseEnabled } from "@/lib/firebase";
import { doc, getDoc, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import moubadirLogo from "../../LOGO.png";

const isOpportunityFull = (opportunity) => {
  const maxSpots = Number(opportunity.maxSpots);
  const spots = Number(opportunity.spots);
  const registeredCount = Number(opportunity.registeredCount ?? (
    Number.isFinite(maxSpots) && Number.isFinite(spots)
      ? Math.max(0, maxSpots - spots)
      : 0
  ));
  const capacityReached = Number.isFinite(maxSpots)
    && maxSpots >= 0
    && Number.isFinite(registeredCount)
    && registeredCount >= maxSpots;
  const noRemainingSpots = opportunity.spots !== undefined
    && opportunity.spots !== null
    && Number.isFinite(spots)
    && spots <= 0;
  return opportunity.isFull === true
    || opportunity.status === "full"
    || opportunity.isRegistrationClosed === true
    || capacityReached
    || noRemainingSpots;
};

export default function OpportunityCard({ opportunity }) {
  const { language, t } = useLanguage();
  const { user, profile } = useAuth();
  const [joined, setJoined] = useState(false);
  const [certificateId, setCertificateId] = useState(null);
  const [attendanceConfirmed, setAttendanceConfirmed] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const [completedModalOpen, setCompletedModalOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [now] = useState(() => Date.now());
  const isFull = isOpportunityFull(opportunity);
  const categoryTranslations = {
    "بيئة": t("ui.opportunity.categoryEnvironment"),
    "تعليم": t("ui.extra.opportunity.categoryEducation"),
    "إغاثة": t("ui.extra.opportunity.categoryRelief"),
    "صحة": t("ui.extra.opportunity.categoryHealth"),
  };
  const displayDate = opportunity.date && !Number.isNaN(Date.parse(opportunity.date))
    ? new Date(`${opportunity.date}T00:00:00`).toLocaleDateString(`${language}-DZ`)
    : opportunity.date;
  const completedImages = Array.isArray(opportunity.images) && opportunity.images.length > 0
    ? opportunity.images
    : opportunity.image
      ? [opportunity.image]
      : ["https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=900&q=80"];
  const resolvedCompletedImages = completedImages.map((image) => image === "/logo.jpg" ? moubadirLogo.src : image);

  useEffect(() => {
    if (!opportunity.isCompleted || resolvedCompletedImages.length < 2) return undefined;
    const interval = window.setInterval(() => {
      setSlideIndex((current) => (current + 1) % resolvedCompletedImages.length);
    }, 3600);
    return () => window.clearInterval(interval);
  }, [opportunity.isCompleted, resolvedCompletedImages.length]);

  useEffect(() => {
    if (!completedModalOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setCompletedModalOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [completedModalOpen]);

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
    if (!user || isFull) return;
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
        if (isOpportunityFull(opportunityData)) throw new Error("Registration closed");
        const spots = Number(opportunityData.spots || 0);
        if (spots <= 0) throw new Error("No spots available");
        const maxSpots = Number(opportunityData.maxSpots);
        const registeredCount = Number(opportunityData.registeredCount ?? (
          Number.isFinite(maxSpots) ? Math.max(0, maxSpots - spots) : 0
        ));
        transaction.update(opportunityRef, {
          spots: spots - 1,
          isFull: spots - 1 <= 0,
          registeredCount: registeredCount + 1,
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

  if (opportunity.isCompleted) {
    const heroes = opportunity.taggedVolunteers || opportunity.participants || [];
    const moveSlide = (direction) => {
      setSlideIndex((current) => (current + direction + completedImages.length) % completedImages.length);
    };

    return (
      <>
        <article className="completed-opportunity-card" role="button" tabIndex={0}
          onClick={() => setCompletedModalOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") setCompletedModalOpen(true);
          }}>
          <div className="completed-card-slider" aria-label={opportunity.title}>
            {resolvedCompletedImages.map((image, index) => (
              <div
                className={`completed-card-slide ${index === slideIndex ? "active" : ""}`}
                key={`${image}-${index}`}
                aria-hidden={index !== slideIndex}
              >
                <Image
                  src={image}
                  alt={`${opportunity.title} ${index + 1}`}
                  fill
                  sizes="(max-width:600px) 100vw, (max-width:900px) 50vw, 25vw"
                  unoptimized
                  className={image === moubadirLogo.src ? "opportunity-logo-image" : ""}
                />
              </div>
            ))}
            <span className="completed-category-badge">
              {categoryTranslations[opportunity.category] || opportunity.category}
            </span>
            {completedImages.length > 1 && (
              <>
                <button type="button" className="completed-slider-arrow previous" aria-label="Previous image"
                  onClick={(event) => { event.stopPropagation(); moveSlide(-1); }}>
                  <ChevronRight size={18} />
                </button>
                <button type="button" className="completed-slider-arrow next" aria-label="Next image"
                  onClick={(event) => { event.stopPropagation(); moveSlide(1); }}>
                  <ChevronLeft size={18} />
                </button>
                <div className="completed-slider-dots">
                  {resolvedCompletedImages.map((image, index) => (
                    <button type="button" key={`${image}-dot-${index}`} className={index === slideIndex ? "active" : ""}
                      aria-label={`Image ${index + 1}`}
                      onClick={(event) => { event.stopPropagation(); setSlideIndex(index); }} />
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="completed-card-footer">
            <h3>{opportunity.title}</h3>
          </div>
        </article>

        {completedModalOpen && (
          <div className="completed-modal-backdrop" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCompletedModalOpen(false);
          }}>
            <article className="completed-initiative-modal" role="dialog" aria-modal="true" aria-label={opportunity.title} dir={language === "ar" ? "rtl" : "ltr"}>
              <button type="button" className="completed-modal-close" onClick={() => setCompletedModalOpen(false)} aria-label={t("admin.actions.close")}>
                <X size={20} />
              </button>
              <header className="completed-article-header">
                <span className="completed-article-category">
                  {categoryTranslations[opportunity.category] || opportunity.category}
                </span>
                <h1>{opportunity.title}</h1>
              </header>
              <div className="completed-article-hero">
                {resolvedCompletedImages.map((image, index) => (
                  <div className="completed-article-image" key={`${image}-modal-${index}`}>
                    <Image
                      src={image}
                      alt={`${opportunity.title} ${index + 1}`}
                      fill
                      sizes="(max-width:900px) 100vw, 760px"
                      unoptimized
                      className={image === moubadirLogo.src ? "opportunity-logo-image" : ""}
                    />
                  </div>
                ))}
              </div>
              <div className="completed-article-meta">
                {opportunity.location && <span><MapPin size={17} />{opportunity.location}</span>}
                {opportunity.date && <span><CalendarDays size={17} />{displayDate}</span>}
                {(opportunity.time || opportunity.startTime) && <span><Clock3 size={17} />{opportunity.time || opportunity.startTime}</span>}
              </div>
              <div className="completed-article-content">
                {opportunity.description && (
                  <section>
                    <h2>{t("admin.fields.description")}</h2>
                    <p>{opportunity.description}</p>
                  </section>
                )}
                {opportunity.achievementReport && (
                  <section>
                    <h2>{t("admin.fields.achievementReport")}</h2>
                    <p>{opportunity.achievementReport}</p>
                  </section>
                )}
                {heroes.length > 0 && (
                  <section className="completed-article-heroes">
                    <h2>{t("ui.opportunity.heroes")}</h2>
                    <div>
                      {heroes.map((member) => (
                        <Link
                          href={`/volunteers/${encodeURIComponent(member.uid || member.serialNumber || "")}`}
                          key={member.uid || member.serialNumber}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {member.photoURL
                            ? <Image src={member.photoURL} alt="" width={42} height={42} unoptimized />
                            : <span>{member.name?.[0] || "م"}</span>}
                          <b>@{member.name || member.surname || t("ui.opportunity.volunteer")} {member.surname || ""}</b>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </article>
          </div>
        )}
      </>
    );
  }

  return (
    <article className="opportunity-card">
      <div className="opportunity-image">
        <Image
          src={opportunity.image === "/logo.jpg" ? moubadirLogo.src : opportunity.image || "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=900&q=80"}
          alt={opportunity.title || t("ui.extra.opportunity.volunteerOpportunity")}
          fill
          sizes="(max-width:600px) 100vw, (max-width:900px) 50vw, 25vw"
          unoptimized
          className={opportunity.image === "/logo.jpg" ? "opportunity-logo-image" : ""}
        />
        <span>{categoryTranslations[opportunity.category] || opportunity.category || t("ui.opportunity.categoryEnvironment")}</span>
        {isFull && <span className="opportunity-full-badge">{t("ui.opportunity.registrationComplete")}</span>}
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
          <AnimatedButton
            disabled={joined || isFull}
            className={isFull ? "pointer-events-none opportunity-full-button" : ""}
            onClick={joinOpportunity}
          >
            {isFull ? t("ui.opportunity.registrationComplete") : waitlisted ? t("ui.opportunity.waitlist") : joined ? t("ui.opportunity.registered") : t("common.share")}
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
