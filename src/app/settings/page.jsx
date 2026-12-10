"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";

export default function SettingsPage() {
  const { user, profile, changePassword, logout, deleteAccount } = useAuth();
  const { language, t } = useLanguage();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const updatePassword = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirm) {
      setError(t("ui.settings.passwordMismatch"));
      return;
    }
    try {
      await changePassword(password);
      setPassword("");
      setConfirm("");
      setMessage(t("ui.settings.passwordChanged"));
    } catch (changeError) {
      setError(changeError.code === "auth/weak-password" ? t("ui.auth.weakPassword") : changeError.message);
    }
  };

  const removeAccount = async () => {
    if (!window.confirm(t("ui.settings.deleteConfirm"))) return;
    try {
      await deleteAccount();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : (process.env.NEXT_PUBLIC_SITE_URL || "");
  const referral = `${process.env.NEXT_PUBLIC_SITE_URL || origin}/?ref=${encodeURIComponent(profile?.referralCode || user?.uid || "")}`;

  if (!user) return <main className="admin-denied"><h1>{t("ui.settings.loginRequired")}</h1><Link href="/">{t("ui.settings.home")}</Link></main>;

  return (
    <main className="settings-page" dir={language === "ar" ? "rtl" : "ltr"}>
      <Link href="/">← {t("ui.settings.home")}</Link>
      <section className="settings-card">
        <h1>{t("ui.settings.title")}</h1>
        <h2>{t("ui.settings.changePassword")}</h2>
        <form onSubmit={updatePassword}>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} placeholder={t("ui.settings.newPassword")} required />
          <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} minLength={6} placeholder={t("ui.settings.confirmPassword")} required />
          <button className="animated-button" type="submit">{t("ui.settings.savePassword")}</button>
        </form>
        {message && <p className="form-error" style={{background:"#edf8f2",color:"#087d66"}}>{message}</p>}
        {error && <p className="form-error">{error}</p>}
        <h2>{t("ui.settings.referralTitle")}</h2>
        <input readOnly value={referral} onFocus={(event) => event.target.select()} style={{width:"100%",height:"44px",border:"1px solid #dce8f2",borderRadius:"9px",padding:"0 12px"}} />
        <p>{t("ui.settings.referralDescription")}</p>
        <button className="animated-button" type="button" onClick={logout}>{t("ui.settings.logout")}</button>
        <button type="button" className="animated-button" style={{background:"#b54b4b",marginTop:"12px"}} onClick={removeAccount}>{t("ui.settings.deleteAccount")}</button>
      </section>
    </main>
  );
}
