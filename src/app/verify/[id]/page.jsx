import { connection } from "next/server";
import { Suspense } from "react";
import VerifyCertificate from "./VerifyCertificate";

export const instant = false;

export default async function VerifyPage({ params }) {
  await connection();
  const { id } = await params;
  return (
    <Suspense fallback={
      <main className="certificate-page" aria-label="جارٍ التحقق من الشهادة" aria-busy="true">
        <article className="certificate certificate-loading">
          <div className="skeleton-line title" />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-line qr" />
          <div className="skeleton-line" />
        </article>
      </main>
    }>
      <VerifyCertificate certificateId={id} />
    </Suspense>
  );
}
