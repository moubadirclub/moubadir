"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function PoliciesPage() {
  const { t } = useLanguage();

  useEffect(() => {
    document.title = `${t("ui.policy.title")} | Moubadir`;
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("ui.policy.privacyText"));
  }, [t]);

  return (
    <main className="policy-page">
      <article>
        <h1>{t("ui.policy.title")}</h1>
        <section>
          <h2>{t("ui.policy.privacy")}</h2>
          <p>{t("ui.policy.privacyText")}</p>
        </section>
        <section>
          <h2>{t("ui.policy.volunteerCommitments")}</h2>
          <p>{t("ui.policy.volunteerCommitmentsText")}</p>
        </section>
        <section>
          <h2>{t("ui.policy.accountSecurity")}</h2>
          <p>{t("ui.policy.accountSecurityText")}</p>
        </section>
        <Link className="policy-home" href="/">{t("ui.policy.home")}</Link>
      </article>
    </main>
  );
}
