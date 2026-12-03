import { connection } from "next/server";
import { Suspense } from "react";
import VolunteerPageClient from "@/components/VolunteerPageClient";

export const instant = false;

export default async function VolunteerPage({ params }) {
  await connection();
  const { uid } = await params;
  return (
    <Suspense fallback={<main className="public-volunteer-page"><article className="public-volunteer-loading">جارٍ تحميل بطاقة المتطوع...</article></main>}>
      <VolunteerPageClient uid={decodeURIComponent(uid)} />
    </Suspense>
  );
}
