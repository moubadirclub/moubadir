"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import QRCode from "qrcode";
import Image from "next/image";
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";

const pointValues = [1, 5, 10, 20, 50];
const copy = {
  ar: {
    description:"رموز جاهزة لإضافة النقاط. يمكن لكل متطوع استرداد كل رمز مرة واحدة فقط.",
    points:"نقطة",
    viewCode:"عرض الرمز",
    hideCode:"إخفاء الرمز",
    download:"تحميل",
    print:"طباعة الرموز",
    preparing:"جارٍ تجهيز الرموز...",
    loadError:"تعذر تحميل رموز QR",
    createError:"تعذر إنشاء رموز QR",
    unavailable:"يتطلب إنشاء الرموز اتصالاً بقاعدة Firestore.",
    generated:"رموز النقاط جاهزة. يمكن تنزيلها أو طباعتها.",
  },
  en: {
    description:"Ready-to-use point codes. Each volunteer can redeem each code only once.",
    points:"points",
    viewCode:"View code",
    hideCode:"Hide code",
    download:"Download",
    print:"Print codes",
    preparing:"Preparing codes...",
    loadError:"Unable to load QR codes",
    createError:"Unable to create QR codes",
    unavailable:"QR code creation requires a Firestore connection.",
    generated:"Point codes are ready to download or print.",
  },
  fr: {
    description:"Codes de points prêts à l’emploi. Chaque bénévole ne peut utiliser chaque code qu’une fois.",
    points:"points",
    viewCode:"Voir le code",
    hideCode:"Masquer le code",
    download:"Télécharger",
    print:"Imprimer les codes",
    preparing:"Préparation des codes...",
    loadError:"Impossible de charger les codes QR",
    createError:"Impossible de créer les codes QR",
    unavailable:"La création des codes QR nécessite une connexion Firestore.",
    generated:"Les codes de points sont prêts à télécharger ou imprimer.",
  },
};

const createToken = () => {
  if (typeof crypto === "undefined" || !crypto.getRandomValues) throw new Error("Secure random token generation is unavailable.");
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

export default function QrManagementPanel({ user, language }) {
  const labels = copy[language] || copy.ar;
  const [codes, setCodes] = useState([]);
  const [qrImages, setQrImages] = useState({});
  const [selectedCodeId, setSelectedCodeId] = useState(null);
  const [loading, setLoading] = useState(firebaseEnabled);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!firebaseEnabled) return undefined;

    const unsubscribe = onSnapshot(
      collection(db, "qrCodes"),
      (snapshot) => {
        setCodes(snapshot.docs.map((item) => ({ id:item.id, ...item.data() })));
        setLoading(false);
      },
      (loadError) => {
        setError(`${labels.loadError}: ${loadError.message}`);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [labels.loadError, labels.unavailable]);

  useEffect(() => {
    if (!firebaseEnabled || !user?.uid) return undefined;
    let active = true;
    const ensureCodes = async () => {
      try {
        await Promise.all(pointValues.map(async (points) => {
          const codeId = `points-${points}`;
          const codeRef = doc(db, "qrCodes", codeId);
          const token = createToken();
          await runTransaction(db, async (transaction) => {
            const snapshot = await transaction.get(codeRef);
            if (!snapshot.exists()) {
              transaction.set(codeRef, {
                type:"moubadir-points",
                points,
                token,
                active:true,
                createdBy:user.uid,
                createdAt:serverTimestamp(),
              });
            }
          });
        }));
        if (active) setMessage(labels.generated);
      } catch (createError) {
        if (active) setError(`${labels.createError}: ${createError.message}`);
      }
    };
    ensureCodes();
    return () => { active = false; };
  }, [labels.createError, labels.generated, user?.uid]);

  useEffect(() => {
    let active = true;
    const createImages = async () => {
      try {
        const entries = await Promise.all(codes
          .filter((code) => code.active === true && pointValues.includes(code.points))
          .map(async (code) => {
            const payload = JSON.stringify({
              type:"moubadir-points",
              version:1,
              codeId:code.id,
              points:code.points,
              token:code.token,
            });
            const dataUrl = await QRCode.toDataURL(payload, {
              errorCorrectionLevel:"H",
              margin:2,
              width:260,
              color:{ dark:"#082b49", light:"#ffffff" },
            });
            return [code.id, dataUrl];
          }));
        if (active) setQrImages(Object.fromEntries(entries));
      } catch (imageError) {
        if (active) setError(`${labels.createError}: ${imageError.message}`);
      }
    };
    createImages();
    return () => { active = false; };
  }, [codes, labels.createError]);

  const codesByPoints = Object.fromEntries(codes.map((code) => [code.points, code]));
  const visibleError = firebaseEnabled ? error : labels.unavailable;

  return (
    <section className="qr-management-panel" dir={language === "ar" ? "rtl" : "ltr"}>
      <div className="admin-section-head">
        <div>
          <h2>QR</h2>
          <p className="admin-section-description">{labels.description}</p>
        </div>
        <button type="button" className="primary-admin qr-print-button" onClick={() => window.print()} disabled={!Object.keys(qrImages).length}>
          <Printer size={17} />{labels.print}
        </button>
      </div>
      {visibleError && <p className="admin-error" role="alert">{visibleError}</p>}
      {message && !visibleError && <p className="qr-management-message" role="status">{message}</p>}
      {loading && <p className="admin-section-description">{labels.preparing}</p>}
      <div className="qr-code-grid">
        {pointValues.map((points) => {
          const code = codesByPoints[points];
          const image = code ? qrImages[code.id] : null;
          const isSelected = selectedCodeId === code?.id;
          return (
            <article className="qr-code-card" key={points}>
              <button
                type="button"
                className="qr-point-button"
                onClick={() => setSelectedCodeId(isSelected ? null : code.id)}
                disabled={!image}
                aria-expanded={isSelected}
              >
                <span>{points} {labels.points}</span>
                <span>{isSelected ? labels.hideCode : labels.viewCode}</span>
              </button>
              {image
                ? <Image
                    className={isSelected ? "qr-code-image" : "qr-code-image qr-code-image-hidden"}
                    src={image}
                    alt={`QR ${points} ${labels.points}`}
                    width={220}
                    height={220}
                    unoptimized
                  />
                : isSelected && <div className="qr-code-placeholder" aria-busy="true">{labels.preparing}</div>}
              {image && isSelected && (
                <a className="primary-admin qr-download-link" href={image} download={`moubadir-qr-${points}-points.png`}>
                  <Download size={16} />{labels.download}
                </a>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
