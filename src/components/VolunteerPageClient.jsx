"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import DigitalVolunteerCard from "@/components/DigitalVolunteerCard";

export default function VolunteerPageClient({ uid }) {
  const [payload, setPayload] = useState({ loading:true, profile:null });

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      if (!firebaseEnabled) {
        if (!ignore) setPayload({ loading:false, profile:null });
        return;
      }
      let snapshot = await getDoc(doc(db, "users", uid));
      if (!snapshot.exists()) {
        const serialMatches = await getDocs(query(collection(db, "users"), where("serialNumber", "==", uid)));
        if (!serialMatches.empty) snapshot = serialMatches.docs[0];
      }
      if (!ignore) setPayload({
        loading:false,
        profile:snapshot.exists() ? { uid:snapshot.id, ...snapshot.data() } : null,
      });
    };
    load().catch(() => {
      if (!ignore) setPayload({ loading:false, profile:null });
    });
    return () => { ignore = true; };
  }, [uid]);

  return (
    <main className="public-volunteer-page" dir="rtl">
      <Link className="policy-home" href="/#opportunities">العودة للمبادرات</Link>
      {payload.loading
        ? <article className="public-volunteer-loading">جارٍ تحميل بطاقة المتطوع...</article>
        : payload.profile
          ? <DigitalVolunteerCard user={{ uid:payload.profile.uid }} profile={payload.profile} />
          : <article className="public-volunteer-loading">تعذر العثور على بطاقة هذا المتطوع.</article>}
    </main>
  );
}
