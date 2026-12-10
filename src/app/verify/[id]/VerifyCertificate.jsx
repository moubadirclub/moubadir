"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import { useLanguage } from "@/context/LanguageContext";

export default function VerifyCertificate({ certificateId }) {
  const { language, t } = useLanguage();
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(firebaseEnabled);

  useEffect(() => {
    if (!firebaseEnabled) return;
    getDoc(doc(db, "certificates", certificateId)).then((snap) => {
      setCertificate(snap.exists() ? snap.data() : null);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [certificateId]);

  if (loading) {
    return (
      <main className="certificate-page" dir={language === "ar" ? "rtl" : "ltr"} aria-label={t("ui.verify.loading")} aria-busy="true">
        <article className="certificate certificate-loading">
          <div className="skeleton-line title" />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-line qr" />
          <div className="skeleton-line" />
        </article>
      </main>
    );
  }
  if (!certificate?.verified) return <main className="certificate-page" dir={language === "ar" ? "rtl" : "ltr"}><article className="certificate"><h1>{t("ui.verify.notVerified")}</h1><p>{t("ui.verify.verifyError")}</p></article></main>;

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(`${typeof window !== "undefined" ? window.location.origin : ""}/verify/${certificate.id}`)}`;
  return (
    <main className="certificate-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <article className="certificate">
        <h1>{t("ui.verify.title")}</h1>
        <p>{t("ui.verify.certifies")}</p>
        <h2>{certificate.volunteerName}</h2>
        <p>{t("ui.verify.participated")}</p>
        <h2>{certificate.opportunityTitle}</h2>
        <p>{t("ui.verify.date")} {certificate.date || t("ui.verify.savedDate")}</p>
        <img src={qrUrl} alt={t("ui.verify.qrAlt")} />
        <p>{t("ui.verify.verified")}</p>
        <button className="animated-button" type="button" onClick={() => window.print()}>{t("ui.verify.print")}</button>
      </article>
    </main>
  );
}
