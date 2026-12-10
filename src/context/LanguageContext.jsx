"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import ar from "@/locales/ar";
import fr from "@/locales/fr";
import en from "@/locales/en";

const dictionaries = { ar, fr, en };
/** @type {import("react").Context<{language:string,setLanguage:(language:string)=>void,t:(key:string)=>string}|null>} */
const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    if (typeof window === "undefined") return "ar";
    const saved = window.localStorage.getItem("moubadir-language");
    return saved && dictionaries[saved] ? saved : "ar";
  });

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    window.localStorage.setItem("moubadir-language", language);
  }, [language]);

  const t = useMemo(() => {
    return (key) => {
      const parts = key.split(".");
      let value = dictionaries[language];
      for (const part of parts) value = value?.[part];
      return value ?? key;
    };
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within a LanguageProvider");
  return context;
}
