"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function ContactPage() {
  const { t } = useLanguage();

  useEffect(() => {
    document.title = `${t("ui.contact.title")} | Moubadir`;
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("ui.contact.description"));
  }, [t]);

  return (
    <main className="policy-page">
      <article>
        <h1>{t("ui.contact.title")}</h1>
        <p>{t("ui.contact.description")}</p>
        <a className="contact-link" href="mailto:moubadirclub@gmail.com">moubadirclub@gmail.com</a>
        <Link className="policy-home" href="/">{t("ui.contact.home")}</Link>
      </article>
    </main>
  );
}
