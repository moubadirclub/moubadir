"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Eye, EyeOff, Upload, X } from "lucide-react";
import Image from "next/image";
import LanguagePicker from "@/components/LanguagePicker";
import AnimatedButton from "@/components/AnimatedButton";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import locations from "@/data/algeria_locations.json";
import { storage } from "@/lib/firebase";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { sendPasswordResetEmail } from "firebase/auth";
import { useRouter } from "next/navigation";
import NextImage from "next/image";
import { auth, firebaseEnabled } from "@/lib/firebase";

export default function AuthPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, profile, register, login, completeProfile } = useAuth();
  const [mode, setMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const authInteraction = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [birth, setBirth] = useState("");
  const [wilaya, setWilaya] = useState("");
  const [daira, setDaira] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [image, setImage] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [phone, setPhone] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const refCode = new URLSearchParams(window.location.search).get("ref");
      if (refCode) window.sessionStorage.setItem("moubadir-ref", refCode);
    }
  }, [user]);

  const selectedWilaya = locations.find((item) => item.name === wilaya);

  const authErrorMessage = (err) => {
    const code = err?.code || "";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      return "بيانات الدخول غير صحيحة. تأكد من البريد وكلمة المرور، أو استخدم «نسيت كلمة المرور؟».";
    }
    if (code === "auth/email-already-in-use") {
      return "هذا البريد مسجل مسبقاً. اختر «تسجيل الدخول» أو استعد كلمة المرور.";
    }
    if (code === "auth/weak-password") return "كلمة المرور ضعيفة؛ استخدم 6 أحرف على الأقل.";
    if (code === "auth/invalid-email") return "صيغة البريد الإلكتروني غير صحيحة.";
    if (code === "auth/operation-not-allowed") return "تسجيل البريد وكلمة المرور غير مفعّل في Firebase Authentication.";
    if (code === "auth/network-request-failed") return "تعذر الاتصال بـ Firebase. تحقق من الإنترنت وحاول مجدداً.";
    if (code === "auth/too-many-requests") return "محاولات كثيرة. انتظر قليلاً ثم حاول مجدداً.";
    if (code === "auth/configuration-not-found" || code === "auth/api-key-not-valid") {
      return "إعداد Firebase غير صحيح. راجع إعدادات Firebase في .env.local ثم أعد تشغيل الموقع.";
    }
    return err?.message || "تعذر إكمال العملية. حاول مرة أخرى.";
  };

  const handleAuth = async (event) => {
    event.preventDefault();
    authInteraction.current = true;
    setError("");
    setNotice("");
    try {
      if (!/@gmail\.com$/i.test(email.trim())) {
        throw new Error("يجب أن ينتهي البريد الإلكتروني بـ @gmail.com فقط.");
      }
      if (mode === "signup") await register(email.trim(), password);
      else {
        await login(email.trim(), password);
        const adminEmail = (process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL || "admin@rise-lead.dz").toLowerCase();
        if (email.trim().toLowerCase() === adminEmail)         window.setTimeout(() => router.push("/admin"), 100);
      }
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  const handlePasswordReset = async () => {
    setError("");
    setNotice("");
    if (!/@gmail\.com$/i.test(email.trim())) {
      setError("أدخل بريد Gmail المسجل أولاً.");
      return;
    }
    if (!firebaseEnabled || !auth) {
      setError("استعادة كلمة المرور تتطلب اتصال Firebase مفعّلاً.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice("إذا كان هذا البريد مسجلاً، ستصلك رسالة آمنة لإعادة تعيين كلمة المرور.");
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  const handleSaveProfile = async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    if (savingProfile) return;
    if (!name.trim() || !surname.trim() || !birth || !birthPlace.trim() || !wilaya || !municipality || !daira || !phone.trim() || !accepted) {
      setError("أكمل جميع الحقول المطلوبة ووافق على الشروط للمتابعة.");
      return;
    }
    setSavingProfile(true);
    setError("");
    let photoURL = image;
    let photoUploadWarning = "";
    try {
      if (imageFile && storage) {
        try {
          const photoRef = ref(storage, `profiles/${user.uid}-${Date.now()}.jpg`);
          const uploadTask = uploadBytesResumable(photoRef, imageFile);
          photoURL = await new Promise((resolve, reject) => {
            const timeout = window.setTimeout(() => {
              uploadTask.cancel();
              reject(new Error("انتهت مهلة رفع الصورة."));
            }, 10_000);
            uploadTask.on("state_changed", undefined, (uploadError) => {
              window.clearTimeout(timeout);
              reject(uploadError);
            }, async () => {
              window.clearTimeout(timeout);
              try {
                resolve(await getDownloadURL(uploadTask.snapshot.ref));
              } catch (downloadError) {
                reject(downloadError);
              }
            });
          });
        } catch (uploadError) {
          console.error("Profile photo upload failed; continuing profile creation without the photo.", uploadError);
          photoURL = "";
          photoUploadWarning = "تم حفظ حسابك، لكن تعذر رفع الصورة الشخصية إلى Firebase Storage. يمكنك المتابعة الآن؛ يلزم ضبط CORS/صلاحيات التخزين لرفع الصور.";
        }
      } else if (imageFile) {
        photoURL = "";
        photoUploadWarning = "تم حفظ حسابك دون الصورة الشخصية لأن Firebase Storage غير مفعّل.";
      }
      if (photoUploadWarning) {
        window.sessionStorage.setItem("moubadir-profile-notice", photoUploadWarning);
      }
      await completeProfile({
        name, surname, birth, birthPlace, wilaya, municipality, daira, phone, photoURL,
        acceptedTerms: accepted, points: 0, hours: 0,
        referralCode: user.uid,
        referredBy: typeof window !== "undefined" ? window.sessionStorage.getItem("moubadir-ref") || null : null,
      });
    } catch (err) {
      window.sessionStorage.removeItem("moubadir-profile-notice");
      if (err?.code === "permission-denied") {
        setError("رفضت قواعد Firestore حفظ الملف. انشر آخر قواعد firestore.rules ثم أعد المحاولة.");
      } else if (err?.code === "storage/unauthorized") {
        setError("لم يُسمح برفع الصورة. تحقق من نشر قواعد Storage، أو أعد المحاولة دون صورة.");
      } else {
        setError(err.message || "تعذر حفظ الملف الشخصي. تحقق من اتصال Firebase وحاول مجدداً.");
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const onImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImage(URL.createObjectURL(file));
  };

  if (user && !profile) {
    return (
      <main className="profile-screen">
        <div className="profile-card">
          <div className="profile-brand">
            <Image src="/logo.jpg" alt="Rise & Lead" width={82} height={82} priority />
            <LanguagePicker compact />
          </div>
          <h1>{t("auth.createProfile")}</h1>
          <form onSubmit={handleSaveProfile} className="profile-form">
            <label className="avatar-upload">
              {image ? <NextImage src={image} alt="معاينة الصورة الشخصية" fill sizes="120px" unoptimized /> : <Upload size={28} />}
              <input type="file" accept="image/*" onChange={onImage} />
              {!image && <span>رفع الصورة الشخصية</span>}
            </label>
            <div className="form-grid">
              <label>{t("auth.name")}<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
              <label>{t("auth.surname")}<input value={surname} onChange={(e) => setSurname(e.target.value)} required /></label>
              <label>{t("auth.birth")}<input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} required /></label>
              <label>مكان الميلاد<input type="text" value={birthPlace} onChange={(e) => setBirthPlace(e.target.value)} required placeholder="البلدية أو المدينة" /></label>
              <label>رقم الهاتف<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="05xxxxxxxx" /></label>
              <label>الولاية
                <select value={wilaya} onChange={(e) => { setWilaya(e.target.value); setDaira(""); setMunicipality(""); }}>
                  <option value="">اختر الولاية</option>
                  {locations.map((item) => <option key={item.code} value={item.name}>{item.code} - {item.name}</option>)}
                </select>
              </label>
              <label>الدائرة
                <select value={daira} onChange={(e) => { setDaira(e.target.value); setMunicipality(""); }} disabled={!wilaya}>
                  <option value="">اختر الدائرة</option>
                  {selectedWilaya?.dairas.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
                </select>
              </label>
              <label>البلدية
                <select value={municipality} onChange={(e) => setMunicipality(e.target.value)} disabled={!daira}>
                  <option value="">اختر البلدية</option>
                  {selectedWilaya?.dairas.find((item) => item.name === daira)?.municipalities.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
            </div>
            <label className="terms-row">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              <button type="button" onClick={() => setTermsOpen(true)}>{t("auth.terms")}</button>
            </label>
            {error && <p className="form-error">{error}</p>}
            <AnimatedButton type="submit" disabled={savingProfile || !name || !surname || !birth || !birthPlace || !wilaya || !daira || !municipality || !phone || !accepted}>
              {savingProfile ? "جارٍ الحفظ..." : "حفظ ومتابعة"}
            </AnimatedButton>
          </form>
        </div>
        {termsOpen && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="terms-modal">
              <button className="modal-close" type="button" onClick={() => setTermsOpen(false)} aria-label="Close"><X /></button>
              <h2>الشروط والأحكام</h2>
              <p>يوافق المتطوع على احترام قواعد السلامة والأمانة والخصوصية والتصرف المهني في جميع أنشطة التطوع المنظمة عبر المنصة.</p>
              <AnimatedButton onClick={() => setTermsOpen(false)}><Check size={18} /> موافق ومُدرك</AnimatedButton>
            </div>
          </div>
        )}
      </main>
    );
  }

  if (user && profile) return null;

  return (
    <main className="auth-screen">
      <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
      <section className="auth-card">
        <div className="auth-top">
          <Image src="/logo.jpg" alt="Rise & Lead" width={104} height={104} priority />
          <LanguagePicker compact />
        </div>
        <h1>{t("auth.title")}</h1>
        <p>{t("auth.subtitle")}</p>
        <div className="auth-tabs">
          <button className={mode === "login" ? "active" : ""} onClick={() => { authInteraction.current = true; setMode("login"); }}>{t("common.login")}</button>
          <button className={mode === "signup" ? "active" : ""} onClick={() => { authInteraction.current = true; setMode("signup"); }}>{t("common.signup")}</button>
        </div>
        <form onSubmit={handleAuth} className="auth-form">
          <label>{t("auth.email")}<input type="email" value={email} onChange={(e) => { authInteraction.current = true; setEmail(e.target.value); }} required /></label>
          <label>{t("auth.password")}
            <div className="password-field">
              <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => { authInteraction.current = true; setPassword(e.target.value); }} required minLength={6} />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label="Toggle password">{showPassword ? <EyeOff /> : <Eye />}</button>
            </div>
          </label>
          {mode === "login" && (
            <button type="button" className="forgot-password" onClick={handlePasswordReset}>
              نسيت كلمة المرور؟
            </button>
          )}
          {error && <p className="form-error">{error}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <AnimatedButton type="submit">{mode === "login" ? t("common.login") : t("common.signup")}<ArrowLeft size={18} /></AnimatedButton>
        </form>
      </section>
    </main>
  );
}
