"use client";

import LanguagePicker from "@/components/LanguagePicker";

export default function InstitutionalTopbar() {
  return (
    <div className="institutional-topbar" dir="rtl">
      <p className="institutional-line">
        <span>الجمهورية الجزائرية الديمقراطية الشعبية</span>
        <i aria-hidden="true" />
        <span>وزارة الشباب</span>
        <i aria-hidden="true" />
        <span>قادة الشباب</span>
        <i aria-hidden="true" />
        <span>دار الشباب مراكب قدور سوق أهراس</span>
      </p>
      <div className="institutional-links" aria-label="روابط التواصل واللغة">
        <a href="https://www.instagram.com/_moubadir?bqrl=MXhrZno5eTVldXY1NA==" target="_blank" rel="noreferrer" aria-label="Instagram">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="18" cy="6" r="1" fill="currentColor" stroke="none" />
          </svg>
        </a>
        <a href="https://www.facebook.com/share/1E7PAArLo5/" target="_blank" rel="noreferrer" aria-label="Facebook">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
            <path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" />
          </svg>
        </a>
        <LanguagePicker compact />
      </div>
    </div>
  );
}
