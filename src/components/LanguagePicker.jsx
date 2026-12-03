"use client";

import { Languages } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function LanguagePicker({ compact = false }) {
  const { language, setLanguage } = useLanguage();
  return (
    <label className={`language-picker ${compact ? "compact" : ""}`}>
      <Languages size={16} aria-hidden="true" />
      <select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language">
        <option value="ar">AR</option>
        <option value="fr">FR</option>
        <option value="en">EN</option>
      </select>
    </label>
  );
}
