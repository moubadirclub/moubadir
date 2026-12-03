"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";

export default function VerifyCertificate({ certificateId }) {
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseEnabled) {
      setLoading(false);
      return;
    }
    getDoc(doc(db, "certificates", certificateId)).then((snap) => {
      setCertificate(snap.exists() ? snap.data() : null);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [certificateId]);

  if (loading) {
    return (
      <main className="certificate-page" aria-label="جارٍ التحقق من الشهادة" aria-busy="true">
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
  if (!certificate?.verified) return <main className="certificate-page"><article className="certificate"><h1>شهادة غير موثقة</h1><p>تعذر التحقق من رمز هذه الشهادة.</p></article></main>;

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(`${typeof window !== "undefined" ? window.location.origin : ""}/verify/${certificate.id}`)}`;
  return (
    <main className="certificate-page" dir="rtl">
      <article className="certificate">
        <h1>شهادة تطوع إلكترونية</h1>
        <p>تشهد منصة مبادر بأن</p>
        <h2>{certificate.volunteerName}</h2>
        <p>شارك بفاعلية في مبادرة</p>
        <h2>{certificate.opportunityTitle}</h2>
        <p>بتاريخ: {certificate.date || "محفوظ في سجل المنصة"}</p>
        <img src={qrUrl} alt="رمز التحقق من الشهادة" />
        <p>شهادة موثقة رقمياً ✓</p>
        <button className="animated-button" type="button" onClick={() => window.print()}>طباعة / حفظ PDF</button>
      </article>
    </main>
  );
}
