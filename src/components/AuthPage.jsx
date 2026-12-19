"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowLeft, Upload } from "lucide-react";
import AnimatedButton from "@/components/AnimatedButton";
import LanguagePicker from "@/components/LanguagePicker";
import moubadirLogo from "../../LOGO.png";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import locations from "@/data/algeria_locations.json";
import { compressVolunteerPhoto } from "@/lib/volunteer";

export default function AuthPage() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const { user, profile, register, login, completeProfile } = useAuth();
  const [signupAccount, setSignupAccount] = useState(null);
  const [mode, setMode] = useState("choose");
  const [step, setStep] = useState("auth");
  const [values, setValues] = useState({
    name: "", surname: "", birth: "", email: "", password: "", confirmPassword: "", phone: "",
    wilaya: "", daira: "", municipality: "",
  });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handleBack = () => {
      if (!window.location.hash) setMode("choose");
    };
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  const chooseMode = (nextMode) => {
    window.history.pushState({ authMode:nextMode }, "", `#${nextMode}`);
    setMode(nextMode);
  };

  const update = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const selectedWilaya = locations.find((item) => item.name === values.wilaya);
  const selectedDaira = selectedWilaya?.dairas.find((item) => item.name === values.daira);
  const localizedLocationName = (item) => {
    if (language === "en") return item.nameEn || item.name;
    if (language === "fr") return item.nameFr || item.name;
    return item.name;
  };
  const messageFor = (err) => {
    if (err?.message === "profile/photo-storage-failed") return t("ui.settings.photoStorageError");
    if (err?.code === "auth/invalid-credential" || err?.code === "auth/wrong-password" || err?.code === "auth/user-not-found") {
      return t("ui.auth.invalidCredentials");
    }
    if (err?.code === "auth/email-already-in-use") return t("ui.auth.emailUsed");
    if (err?.code === "auth/weak-password") return t("ui.auth.weakPassword");
    if (err?.code === "auth/invalid-email") return t("ui.auth.invalidEmail");
    const knownErrors = {
      "كلمة مرور حساب الأدمن غير صحيحة.": "ui.auth.adminPasswordIncorrect",
      "هذا الحساب التجريبي غير موجود. أنشئ حساباً جديداً أولاً.": "ui.auth.demoAccountMissing",
      "بيانات الدخول غير صحيحة.": "ui.auth.invalidCredentials",
      "تعذر العثور على الحساب لإكمال الملف الشخصي.": "ui.auth.profileMissing",
    };
    return knownErrors[err?.message] ? t(knownErrors[err.message]) : err?.message || t("ui.auth.genericError");
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      if (mode === "login") {
        await login(values.email.trim(), values.password);
        return;
      }
      if (values.password !== values.confirmPassword) throw new Error(t("ui.auth.passwordMismatch"));
      if (!acceptedTerms) throw new Error(t("ui.auth.termsRequired"));
      const account = await register(values.email.trim(), values.password);
      setSignupAccount(account);
      setStep("photo");
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setSaving(false);
    }
  };

  const continueWithPhoto = async (skip = false) => {
    setSaving(true);
    setError("");
    try {
      await completeProfile({
        name: values.name.trim(),
        surname: values.surname.trim(),
        birth: values.birth,
        phone: values.phone.trim(),
        wilaya: values.wilaya,
        daira: values.daira,
        municipality: values.municipality,
        acceptedTerms: true,
        ...(skip ? {} : { photoURL: photo }),
        points: 0,
        hours: 0,
      }, signupAccount || user);
      router.replace("/");
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setSaving(false);
    }
  };

  if (user && profile && step !== "photo") return null;

  if (step === "photo") {
    return (
      <main className="auth-screen" dir="rtl">
        <section className="auth-card auth-photo-step">
          <div className="auth-top"><Image src={moubadirLogo} alt="مبادر" width={82} height={82} priority /><LanguagePicker compact /></div>
          <h1>{t("ui.auth.photoTitle")}</h1>
          <p>{t("ui.auth.photoDescription")}</p>
          <p className="settings-photo-note">{t("ui.settings.photoLocalNote")}</p>
          <label className="avatar-upload auth-avatar-upload">
            {photo ? <Image src={photo} alt={t("ui.auth.photoPreview")} fill sizes="120px" unoptimized /> : <Upload size={28} />}
            <input type="file" accept="image/*" onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                setPhoto(await compressVolunteerPhoto(file, {
                  readError: t("ui.auth.readImageError"),
                  unsupportedError: t("ui.auth.unsupportedImage"),
                  compressError: t("ui.auth.compressImageError"),
                  tooLargeError: t("ui.auth.largeImageError"),
                }));
                setError("");
              } catch (err) {
                setError(messageFor(err));
              }
            }} />
            {!photo && <span>{t("ui.auth.choosePhoto")}</span>}
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="auth-photo-actions">
            <AnimatedButton type="button" disabled={saving} onClick={() => continueWithPhoto(false)}>{saving ? t("ui.auth.saving") : t("ui.auth.saveContinue")}<ArrowLeft size={18} /></AnimatedButton>
            <button type="button" className="auth-skip" disabled={saving} onClick={() => continueWithPhoto(true)}>{t("ui.auth.skip")}</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-screen" dir="rtl">
      <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
      <section className="auth-card">
        <div className="auth-top"><Image src={moubadirLogo} alt="مبادر" width={82} height={82} priority /><LanguagePicker compact /></div>
        <h1>مبادر</h1>
        <span className="auth-brand-tagline">RISE &amp; LEAD</span>
        {mode !== "choose" && <p>{mode === "login" ? t("ui.auth.loginSubtitle") : t("ui.auth.signupSubtitle")}</p>}
        {mode === "choose" ? (
          <div className="auth-choice-buttons">
            <AnimatedButton type="button" onClick={() => chooseMode("login")}>{t("common.login")}<ArrowLeft size={18} /></AnimatedButton>
            <AnimatedButton type="button" onClick={() => chooseMode("signup")}>{t("common.signup")}<ArrowLeft size={18} /></AnimatedButton>
          </div>
        ) : <form onSubmit={submit} className="auth-form">
          {mode === "signup" && <>
            <label>{t("auth.name")}<input value={values.name} onChange={update("name")} autoComplete="given-name" required /></label>
            <label>{t("auth.surname")}<input value={values.surname} onChange={update("surname")} autoComplete="family-name" required /></label>
            <label>{t("auth.birth")}<input type="date" value={values.birth} onChange={update("birth")} autoComplete="bday" required /></label>
          </>}
          <label>{t("auth.email")}<input type="email" value={values.email} onChange={update("email")} autoComplete="email" required /></label>
          <label>{t("auth.password")}<input type="password" value={values.password} onChange={update("password")} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required /></label>
          {mode === "signup" && <>
            <label>{t("ui.auth.confirmPassword")}<input type="password" value={values.confirmPassword} onChange={update("confirmPassword")} autoComplete="new-password" minLength={6} required /></label>
            <label>{t("ui.auth.phone")}<input type="tel" value={values.phone} onChange={update("phone")} autoComplete="tel" required /></label>
            <fieldset className="auth-location-fields">
              <legend>{t("ui.auth.locationTitle")}</legend>
              <div className="auth-location-grid">
                <label>{t("ui.auth.wilaya")}
                  <select value={values.wilaya} onChange={(event) => setValues((current) => ({ ...current, wilaya:event.target.value, daira:"", municipality:"" }))} required>
                    <option value="">-- {t("ui.auth.chooseWilaya")} --</option>
                    {locations.map((item) => <option key={item.code} value={item.name}>{item.code} - {localizedLocationName(item)}</option>)}
                  </select>
                </label>
                <label>{t("ui.auth.daira")}
                  <select value={values.daira} onChange={(event) => setValues((current) => ({ ...current, daira:event.target.value, municipality:"" }))} disabled={!values.wilaya} required>
                    <option value="">-- {t("ui.auth.chooseDaira")} --</option>
                    {selectedWilaya?.dairas.map((item) => <option key={item.code} value={item.name}>{localizedLocationName(item)}</option>)}
                  </select>
                </label>
                <label>{t("ui.auth.municipality")}
                  <select value={values.municipality} onChange={update("municipality")} disabled={!values.daira} required>
                    <option value="">-- {t("ui.auth.chooseMunicipality")} --</option>
                    {selectedDaira?.municipalities.map((item) => <option key={item.code} value={item.name}>{localizedLocationName(item)}</option>)}
                  </select>
                </label>
              </div>
            </fieldset>
            <label className="terms-row"><input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} /><span>{t("auth.terms")}</span></label>
          </>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <AnimatedButton type="submit" disabled={saving}>{saving ? t("ui.auth.processing") : mode === "login" ? t("common.login") : t("ui.auth.confirm")}<ArrowLeft size={18} /></AnimatedButton>
        </form>}
      </section>
    </main>
  );
}
