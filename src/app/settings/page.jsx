"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import {
  compressVolunteerPhoto,
  getVolunteerPhotoLocally,
  getVolunteerPhotoURL,
  subscribeToVolunteerPhoto,
} from "@/lib/volunteer";

const noLocalPhotoOnServer = () => "";

export default function SettingsPage() {
  const { user, profile, changePassword, completeProfile, logout, deleteAccount } = useAuth();
  const { language, t } = useLanguage();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
  const [failedPreview, setFailedPreview] = useState("");
  const localPhotoSnapshot = useCallback(
    () => getVolunteerPhotoLocally(user?.uid, profile?.photoLocalKey),
    [user?.uid, profile?.photoLocalKey]
  );
  const localPhoto = useSyncExternalStore(
    subscribeToVolunteerPhoto,
    localPhotoSnapshot,
    noLocalPhotoOnServer
  );
  const profilePhoto = localPhoto || getVolunteerPhotoURL(profile, user);
  const initials = [profile?.name, profile?.surname]
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2) || "م";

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

  const changeProfilePhoto = async (event) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    const input = event.currentTarget;
    setPhotoError("");
    setPhotoMessage("");
    setPhotoSaving(true);
    try {
      const photoURL = await compressVolunteerPhoto(file, {
        readError: t("ui.auth.readImageError"),
        unsupportedError: t("ui.auth.unsupportedImage"),
        compressError: t("ui.auth.compressImageError"),
        tooLargeError: t("ui.auth.largeImageError"),
      });
      await completeProfile({ photoURL });
      setFailedPreview("");
      setPhotoMessage(t("ui.settings.photoSaved"));
    } catch (photoSaveError) {
      setPhotoError(photoSaveError.message === "profile/photo-storage-failed"
        ? t("ui.settings.photoStorageError")
        : photoSaveError.message);
    } finally {
      setPhotoSaving(false);
      input.value = "";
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
        <div className="settings-photo-section">
          <h2>{t("ui.settings.profilePhoto")}</h2>
          <div className="settings-photo-controls">
            <div className="settings-photo-preview">
              {profilePhoto && failedPreview !== profilePhoto
                ? <Image
                  src={profilePhoto}
                  alt=""
                  width={96}
                  height={96}
                  unoptimized
                  referrerPolicy="no-referrer"
                  onError={() => setFailedPreview(profilePhoto)}
                />
                : <span>{initials}</span>}
            </div>
            <label className="settings-photo-picker">
              <span>{photoSaving ? t("ui.settings.photoSaving") : t("ui.settings.choosePhoto")}</span>
              <input type="file" accept="image/*" disabled={photoSaving} onChange={changeProfilePhoto} />
            </label>
          </div>
          <p className="settings-photo-note">{t("ui.settings.photoLocalNote")}</p>
          {photoSaving && <p role="status">{t("ui.settings.photoSaving")}</p>}
          {photoMessage && <p className="settings-photo-success" role="status">{photoMessage}</p>}
          {photoError && <p className="form-error" role="alert">{photoError}</p>}
        </div>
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
