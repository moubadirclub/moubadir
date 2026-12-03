"use client";

import { useState } from "react";
import Image from "next/image";
import { Download, Share2, ShieldCheck } from "lucide-react";
import { generateVolunteerSerial } from "@/lib/volunteer";

export default function DigitalVolunteerCard({ user, profile }) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const serialNumber = profile?.serialNumber || generateVolunteerSerial(user?.uid);
  const birthPlace = profile?.birthPlace || profile?.municipality || profile?.wilaya || "غير محدد";
  const origin = typeof window !== "undefined"
    ? window.location.origin
    : (process.env.NEXT_PUBLIC_SITE_URL || "https://moubadir.vercel.app");
  const verificationUrl = `${origin}/verify/${encodeURIComponent(serialNumber)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&data=${encodeURIComponent(verificationUrl)}`;

  const handleTilt = (event) => {
    if (event.pointerType === "touch" && event.touches?.length !== 1) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;
    setTilt({ x: vertical * -4, y: horizontal * 5 });
  };

  const loadImage = (src) => new Promise((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

  const drawRoundRect = (context, x, y, width, height, radius) => {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
  };

  const exportCard = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 1000;
    const context = canvas.getContext("2d");
    if (!context) return;

    const gradient = context.createLinearGradient(0, 0, 1600, 1000);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.58, "#f8fafc");
    gradient.addColorStop(1, "#ecfdf5");
    context.fillStyle = gradient;
    drawRoundRect(context, 0, 0, 1600, 1000, 52);
    context.fill();

    context.fillStyle = "#0f172a";
    context.font = "900 58px Arial";
    context.textAlign = "right";
    context.fillText("بطاقة متطوع", 1500, 120);

    try {
      const logo = await loadImage("/logo.jpg");
      context.save();
      context.beginPath();
      context.arc(170, 125, 72, 0, Math.PI * 2);
      context.clip();
      context.drawImage(logo, 98, 53, 144, 144);
      context.restore();
    } catch {
      // The card remains valid if the local logo cannot be loaded.
    }
    context.textAlign = "left";
    context.fillStyle = "#0f766e";
    context.font = "900 42px Arial";
    context.fillText("مُبَادِر", 258, 100);
    context.fillStyle = "#64748b";
    context.font = "800 22px Arial";
    context.fillText("RISE & LEAD", 258, 142);

    try {
      const qr = await loadImage(qrUrl);
      drawRoundRect(context, 1180, 260, 260, 260, 24);
      context.fillStyle = "#ffffff";
      context.fill();
      context.drawImage(qr, 1192, 272, 236, 236);
    } catch {
      context.fillStyle = "#e2e8f0";
      drawRoundRect(context, 1180, 260, 260, 260, 24);
      context.fill();
    }

    context.textAlign = "right";
    context.fillStyle = "#334155";
    context.font = "700 34px Arial";
    const details = [
      `الاسم: ${profile?.name || "غير محدد"}`,
      `اللقب: ${profile?.surname || "غير محدد"}`,
      `تاريخ الميلاد: ${profile?.birth || "غير محدد"}`,
      `مكان الميلاد: ${birthPlace}`,
      `الرقم التسلسلي: ${serialNumber}`,
    ];
    details.forEach((line, index) => context.fillText(line, 1110, 315 + index * 82));

    if (profile?.photoURL) {
      try {
        const photo = await loadImage(profile.photoURL);
        drawRoundRect(context, 80, 250, 370, 430, 34);
        context.save();
        context.clip();
        context.drawImage(photo, 80, 250, 370, 430);
        context.restore();
      } catch {
        context.fillStyle = "#e2e8f0";
        drawRoundRect(context, 80, 250, 370, 430, 34);
        context.fill();
      }
    } else {
      context.fillStyle = "#e2e8f0";
      drawRoundRect(context, 80, 250, 370, 430, 34);
      context.fill();
    }

    context.fillStyle = "#0a2528";
    context.fillRect(0, 860, 1600, 140);
    context.textAlign = "center";
    context.fillStyle = "#ffffff";
    context.font = "800 34px Arial";
    context.fillText("moubadir.vercel.app", 800, 946);

    const link = document.createElement("a");
    link.download = `moubadir-${serialNumber}.png`;
    link.href = canvas.toDataURL("image/png", 1);
    link.click();
  };

  const shareCard = async () => {
    if (!navigator.share) {
      await exportCard();
      return;
    }
    await navigator.share({
      title: "بطاقة متطوعي مبادر",
      text: `بطاقة العضوية الرقمية لـ ${profile?.name || "متطوع"} - ${serialNumber}`,
      url: verificationUrl,
    });
  };

  return (
    <div className="digital-id-wrap">
      <article
        className="digital-id-card"
        onPointerMove={handleTilt}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
        style={{ "--card-tilt-x": `${tilt.x}deg`, "--card-tilt-y": `${tilt.y}deg` }}
      >
        <div className="digital-id-shimmer" />
        <header className="digital-id-header">
          <div>
            <ShieldCheck size={20} />
            <h2>بطاقة متطوع</h2>
          </div>
          <div className="digital-id-brand">
            <div><strong>مُبَادِر</strong><span>RISE &amp; LEAD</span></div>
            <Image src="/logo.jpg" alt="مبادِر" width={68} height={68} />
          </div>
        </header>
        <div className="digital-id-body">
          <div className="digital-id-photo">
            {profile?.photoURL
              ? <Image src={profile.photoURL} alt="" fill sizes="180px" unoptimized />
              : <span>{profile?.name?.[0] || "م"}</span>}
            <b className="digital-id-seal">مبادر</b>
          </div>
          <dl className="digital-id-details">
            <div><dt>الاسم</dt><dd>{profile?.name || "غير محدد"}</dd></div>
            <div><dt>اللقب</dt><dd>{profile?.surname || "غير محدد"}</dd></div>
            <div><dt>تاريخ الميلاد</dt><dd>{profile?.birth || "غير محدد"}</dd></div>
            <div><dt>مكان الميلاد</dt><dd>{birthPlace}</dd></div>
            <div><dt>الرقم التسلسلي</dt><dd>{serialNumber}</dd></div>
          </dl>
          <div className="digital-id-qr">
            <Image src={qrUrl} alt={`رمز التحقق ${serialNumber}`} width={112} height={112} unoptimized />
            <span>مسح للتحقق</span>
          </div>
        </div>
        <footer className="digital-id-footer">moubadir.vercel.app</footer>
      </article>
      <div className="digital-id-actions">
        <button type="button" onClick={exportCard}><Download size={18} />تحميل البطاقة / الشهادات</button>
        <button type="button" onClick={shareCard}><Share2 size={18} />مشاركة على إنستغرام</button>
      </div>
    </div>
  );
}
