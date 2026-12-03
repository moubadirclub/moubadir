"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";

export default function SettingsPage() {
  const { user, profile, changePassword, logout, deleteAccount } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const updatePassword = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirm) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }
    try {
      await changePassword(password);
      setPassword("");
      setConfirm("");
      setMessage("تم تغيير كلمة المرور بنجاح.");
    } catch (changeError) {
      setError(changeError.message);
    }
  };

  const removeAccount = async () => {
    if (!window.confirm("هل تريد حذف حسابك نهائياً؟ لا يمكن التراجع عن هذا الإجراء.")) return;
    try {
      await deleteAccount();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : (process.env.NEXT_PUBLIC_SITE_URL || "");
  const referral = `${process.env.NEXT_PUBLIC_SITE_URL || origin}/?ref=${encodeURIComponent(profile?.referralCode || user?.uid || "")}`;

  if (!user) return <main className="admin-denied"><h1>يرجى تسجيل الدخول أولاً</h1><Link href="/">العودة للرئيسية</Link></main>;

  return (
    <main className="settings-page" dir="rtl">
      <Link href="/">← العودة للرئيسية</Link>
      <section className="settings-card">
        <h1>إعدادات الحساب</h1>
        <h2>تغيير كلمة المرور</h2>
        <form onSubmit={updatePassword}>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} placeholder="كلمة المرور الجديدة" required />
          <input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} minLength={6} placeholder="تأكيد كلمة المرور" required />
          <button className="animated-button" type="submit">حفظ كلمة المرور</button>
        </form>
        {message && <p className="form-error" style={{background:"#edf8f2",color:"#087d66"}}>{message}</p>}
        {error && <p className="form-error">{error}</p>}
        <h2>رابط الدعوة الخاص بك</h2>
        <input readOnly value={referral} onFocus={(event) => event.target.select()} style={{width:"100%",height:"44px",border:"1px solid #dce8f2",borderRadius:"9px",padding:"0 12px"}} />
        <p>يحصل الداعِ على 50 نقطة إضافية عند إكمال صديق التسجيل عبر هذا الرابط.</p>
        <button className="animated-button" type="button" onClick={logout}>تسجيل الخروج</button>
        <button type="button" className="animated-button" style={{background:"#b54b4b",marginTop:"12px"}} onClick={removeAccount}>حذف حسابي نهائياً</button>
      </section>
    </main>
  );
}
