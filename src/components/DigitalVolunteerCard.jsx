"use client";

import { useState } from "react";
import Image from "next/image";
import { Download, ShieldCheck } from "lucide-react";
import { generateVolunteerSerial, getVolunteerBadges, getVolunteerRank } from "@/lib/volunteer";
import { useLanguage } from "@/context/LanguageContext";

export default function DigitalVolunteerCard({ user, profile }) {
  const { language, t } = useLanguage();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const serialNumber = profile?.serialNumber || generateVolunteerSerial(user?.uid);
  const rank = getVolunteerRank(profile?.points);
  const badges = getVolunteerBadges(profile || {});
  const rankName = t(`ui.card.${rank.key}`);
  const badgeName = (badge) => t(`ui.card.${badge.key}`);
  const birthPlace = profile?.birthPlace || profile?.municipality || profile?.wilaya || t("ui.card.notSpecified");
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
    context.textAlign = language === "ar" ? "right" : "left";
    context.fillText(t("ui.card.title"), language === "ar" ? 1500 : 80, 120);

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

    context.textAlign = language === "ar" ? "right" : "left";
    context.fillStyle = "#334155";
    context.font = "700 34px Arial";
    const details = [
      `${t("ui.card.name")}: ${profile?.name || t("ui.card.notSpecified")}`,
      `${t("ui.card.surname")}: ${profile?.surname || t("ui.card.notSpecified")}`,
      `${t("ui.card.birth")}: ${profile?.birth || t("ui.card.notSpecified")}`,
      `${t("ui.card.birthplace")}: ${birthPlace}`,
      `${t("ui.card.serial")}: ${serialNumber}`,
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

  return (
    <div className="digital-id-wrap">
      <article
        className="digital-id-card"
        dir={language === "ar" ? "rtl" : "ltr"}
        onPointerMove={handleTilt}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
        style={{ "--card-tilt-x": `${tilt.x}deg`, "--card-tilt-y": `${tilt.y}deg` }}
      >
        <div className="digital-id-shimmer" />
        <header className="digital-id-header">
          <div>
            <ShieldCheck size={20} />
            <h2>{t("ui.card.title")}</h2>
          </div>
          <div className="digital-id-brand">
              <div><strong>مُبَادِر</strong><span>RISE &amp; LEAD</span></div>
              <Image src="/logo.jpg" alt={t("ui.card.brand")} width={68} height={68} />
          </div>
        </header>
        <div className="digital-id-body">
          <div className="digital-id-photo">
            {profile?.photoURL
              ? <Image src={profile.photoURL} alt="" fill sizes="180px" unoptimized />
              : <span>{profile?.name?.[0] || "م"}</span>}
            <b className="digital-id-seal">{t("ui.card.seal")}</b>
          </div>
          <dl className="digital-id-details">
            <div><dt>{t("ui.card.name")}</dt><dd>{profile?.name || t("ui.card.notSpecified")}</dd></div>
            <div><dt>{t("ui.card.surname")}</dt><dd>{profile?.surname || t("ui.card.notSpecified")}</dd></div>
            <div><dt>{t("ui.card.birth")}</dt><dd>{profile?.birth || t("ui.card.notSpecified")}</dd></div>
            <div><dt>{t("ui.card.birthplace")}</dt><dd>{birthPlace}</dd></div>
            <div><dt>{t("ui.card.serial")}</dt><dd>{serialNumber}</dd></div>
            <div><dt>{t("ui.card.rank")}</dt><dd>{rank.icon} {rankName}</dd></div>
          </dl>
          <div className="digital-id-qr">
            <Image src={qrUrl} alt={`${t("ui.card.qrAlt")} ${serialNumber}`} width={112} height={112} unoptimized />
            <span>{t("ui.card.scanToVerify")}</span>
          </div>
        </div>
        <div className="digital-id-badges" aria-label={t("ui.card.badges")}>
          {badges.length ? badges.map((badge) => <span key={badge.key}>{badge.icon} {badgeName(badge)}</span>) : <span>{t("ui.card.beginning")}</span>}
        </div>
        <footer className="digital-id-footer">moubadir.vercel.app</footer>
      </article>
      <div className="digital-id-actions">
        <button type="button" onClick={exportCard}><Download size={18} />{t("ui.card.download")}</button>
      </div>
    </div>
  );
}
