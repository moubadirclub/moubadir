"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, doc, getDoc, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";
import DigitalVolunteerCard from "@/components/DigitalVolunteerCard";
import { useLanguage } from "@/context/LanguageContext";

export default function VolunteerPageClient({ uid }) {
  const { language, t } = useLanguage();
  const [payload, setPayload] = useState({ loading:true, profile:null });

  useEffect(() => {
    let ignore = false;
    let unsubscribeProfile;
    const watchProfile = (profileRef) => {
      unsubscribeProfile = onSnapshot(
        profileRef,
        (snapshot) => {
          if (!ignore) setPayload({
            loading:false,
            profile:snapshot.exists() ? { uid:snapshot.id, ...snapshot.data() } : null,
          });
        },
        () => {
          if (!ignore) setPayload({ loading:false, profile:null });
        }
      );
    };
    const load = async () => {
      if (!firebaseEnabled) {
        if (!ignore) setPayload({ loading:false, profile:null });
        return;
      }
      const profileRef = doc(db, "users", uid);
      const snapshot = await getDoc(profileRef);
      if (!snapshot.exists()) {
        const serialMatches = await getDocs(query(collection(db, "users"), where("serialNumber", "==", uid)));
        if (serialMatches.empty) {
          if (!ignore) setPayload({ loading:false, profile:null });
          return;
        }
        watchProfile(serialMatches.docs[0].ref);
        return;
      }
      watchProfile(profileRef);
    };
    load().catch(() => {
      if (!ignore) setPayload({ loading:false, profile:null });
    });
    return () => {
      ignore = true;
      unsubscribeProfile?.();
    };
  }, [uid]);

  return (
    <main className="public-volunteer-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <Link className="policy-home" href="/#opportunities">{t("ui.opportunity.returnInitiatives")}</Link>
      {payload.loading
        ? <article className="public-volunteer-loading">{t("ui.opportunity.loadingVolunteerCard")}</article>
        : payload.profile
          ? <DigitalVolunteerCard user={{ uid:payload.profile.uid }} profile={payload.profile} />
          : <article className="public-volunteer-loading">{t("ui.opportunity.volunteerCardNotFound")}</article>}
    </main>
  );
}
