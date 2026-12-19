"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import moubadirLogo from "../../LOGO.png";
import { auth } from "@/lib/firebase";
import {
  generateVolunteerSerial,
  getVolunteerPhotoLocally,
  getVolunteerPhotoURL,
  getVolunteerRank,
  subscribeToVolunteerPhoto,
} from "@/lib/volunteer";
import { useLanguage } from "@/context/LanguageContext";

const noLocalPhotoOnServer = () => "";

export default function DigitalVolunteerCard({ user, profile }) {
  const { language, t } = useLanguage();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [flipped, setFlipped] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState("");
  const uid = user?.uid || profile?.uid;
  const localPhotoSnapshot = useCallback(
    () => getVolunteerPhotoLocally(uid, profile?.photoLocalKey),
    [uid, profile?.photoLocalKey]
  );
  const localPhoto = useSyncExternalStore(
    subscribeToVolunteerPhoto,
    localPhotoSnapshot,
    noLocalPhotoOnServer
  );
  const serialNumber = profile?.serialNumber || generateVolunteerSerial(uid);
  const rank = getVolunteerRank(profile?.points);
  const rankName = t(`ui.card.${rank.key}`);
  const storedTitle = String(profile?.customTitle || profile?.roleTitle || "").trim();
  const customTitle = storedTitle && storedTitle !== "متطوع"
    ? storedTitle
    : t("ui.core.defaultTitle");
  const avatarUrl = localPhoto || getVolunteerPhotoURL(profile, user, auth?.currentUser);
  const fullName = [profile?.name, profile?.surname].filter(Boolean).join(" ")
    || user?.displayName
    || user?.email?.split("@")[0]
    || t("ui.card.notSpecified");
  const initials = [profile?.name, profile?.surname].filter(Boolean).map((part) => part[0]).join("").slice(0, 2)
    || user?.displayName?.[0]
    || user?.email?.[0]
    || "م";
  const birthPlace = profile?.birthPlace || profile?.municipality || profile?.wilaya || t("ui.card.notSpecified");
  const showAvatar = Boolean(avatarUrl && failedAvatarUrl !== avatarUrl);
  const origin = typeof window !== "undefined"
    ? window.location.origin
    : (process.env.NEXT_PUBLIC_SITE_URL || "https://moubadir.vercel.app");
  const verificationUrl = `${origin}/verify/${encodeURIComponent(serialNumber)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&data=${encodeURIComponent(verificationUrl)}`;
  const handleTilt = (event) => {
    if (event.pointerType === "touch") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;
    setTilt({ x: vertical * -4, y: horizontal * 5 });
  };

  const handleFlipKeyDown = (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    setFlipped((current) => !current);
  };

  return (
    <div className="digital-id-wrap">
      <div
        className={`digital-id-flip-control${flipped ? " is-flipped" : ""}`}
        dir={language === "ar" ? "rtl" : "ltr"}
        role="button"
        tabIndex={0}
        aria-label={`${fullName}. ${t("ui.card.flipCard")}`}
        aria-pressed={flipped}
        onClick={() => setFlipped((current) => !current)}
        onKeyDown={handleFlipKeyDown}
        onPointerMove={handleTilt}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
        style={{ "--card-tilt-x": `${tilt.x}deg`, "--card-tilt-y": `${tilt.y}deg` }}
      >
        <div className="digital-id-flipper">
          <article className="digital-id-face digital-id-front" aria-hidden={flipped}>
          <div className="digital-id-corners" aria-hidden="true">
            <i className="top-left" /><i className="top-right" />
            <i className="bottom-left" /><i className="bottom-right" />
          </div>
          <div className="digital-id-front-content">
            <div className="digital-id-profile">
              <div className="digital-id-avatar">
                {showAvatar
                  ? <Image
                    src={avatarUrl}
                    alt=""
                    fill
                    sizes="(max-width:600px) 48px, 76px"
                    unoptimized
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                  />
                  : <span>{initials}</span>}
              </div>
              <div className="digital-id-profile-summary">
                <h2>{fullName}</h2>
                <p>{rank.icon}<span>{customTitle}</span></p>
                {customTitle !== rankName && <small className="digital-id-rank-subtitle">{rankName}</small>}
                {profile?.isCoreMember === true && <span className="core-member-badge">{t("ui.core.memberBadge")}</span>}
              </div>
            </div>
            <dl className="digital-id-front-details">
              <div><dt>{t("ui.card.birth")}</dt><dd>{profile?.birth || t("ui.card.notSpecified")}</dd></div>
              <div><dt>{t("ui.card.birthplace")}</dt><dd>{birthPlace}</dd></div>
              <div><dt>{t("ui.card.serial")}</dt><dd>{serialNumber}</dd></div>
            </dl>
            <div className="digital-id-front-qr">
              <Image
                src={qrUrl}
                alt={`${t("ui.card.qrAlt")} ${serialNumber}`}
                width={112}
                height={112}
                unoptimized
              />
              <span>{t("ui.card.scanToVerify")}</span>
            </div>
          </div>
          </article>
          <article className="digital-id-face digital-id-back" aria-hidden={!flipped}>
          <div className="digital-id-corners" aria-hidden="true">
            <i className="top-left" /><i className="top-right" />
            <i className="bottom-left" /><i className="bottom-right" />
          </div>
          <Image src={moubadirLogo} alt="" width={140} height={140} className="digital-id-back-logo" />
          </article>
        </div>
      </div>
    </div>
  );
}
