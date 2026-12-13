"use client";

import { useEffect, useRef, useState } from "react";
import { BrowserQRCodeReader } from "@zxing/browser";
import { X } from "lucide-react";

const copy = {
  ar: {
    title:"امسح رمز النقاط",
    instruction:"وجّه الكاميرا نحو رمز QR الخاص بالنقاط.",
    close:"إغلاق ماسح QR",
    permission:"يرجى السماح باستخدام الكاميرا من إعدادات المتصفح.",
    unavailable:"تعذر العثور على كاميرا. تحقق من توصيلها ثم أعد المحاولة.",
    secure:"يلزم فتح المنصة عبر HTTPS أو localhost لاستخدام الكاميرا.",
    failed:"تعذر تشغيل الكاميرا. تحقق من صلاحياتها وحاول مجدداً.",
  },
  en: {
    title:"Scan a points code",
    instruction:"Point your camera at a Moubadir points QR code.",
    close:"Close QR scanner",
    permission:"Allow camera access in your browser settings.",
    unavailable:"No camera was found. Connect a camera and try again.",
    secure:"Camera access requires HTTPS or localhost.",
    failed:"Could not start the camera. Check its permissions and try again.",
  },
  fr: {
    title:"Scanner un code de points",
    instruction:"Dirigez la caméra vers un code QR de points Moubadir.",
    close:"Fermer le scanner QR",
    permission:"Autorisez l’accès à la caméra dans les paramètres du navigateur.",
    unavailable:"Aucune caméra détectée. Connectez une caméra et réessayez.",
    secure:"L’accès à la caméra nécessite HTTPS ou localhost.",
    failed:"Impossible de démarrer la caméra. Vérifiez ses autorisations.",
  },
};

export default function QrScannerModal({ language, onClose, onScan }) {
  const videoRef = useRef(null);
  const controlsRef = useRef(null);
  const handledRef = useRef(false);
  const onScanRef = useRef(onScan);
  const [error, setError] = useState("");
  const labels = copy[language] || copy.ar;

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let active = true;
    const reader = new BrowserQRCodeReader();
    const videoElement = videoRef.current;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(labels.secure);
        return;
      }

      try {
        const devices = await BrowserQRCodeReader.listVideoInputDevices();
        if (!active) return;
        const preferred = devices.find((device) => /back|rear|environment|trás|arrière/i.test(device.label));
        const deviceId = preferred?.deviceId || devices[devices.length - 1]?.deviceId;
        if (!devices.length) {
          setError(labels.unavailable);
          return;
        }

        const controls = await reader.decodeFromVideoDevice(deviceId, videoElement, (result) => {
          if (!result || handledRef.current) return;
          handledRef.current = true;
          controlsRef.current?.stop();
          onScanRef.current(result.getText());
        });
        if (active) controlsRef.current = controls;
        else controls.stop();
      } catch (cameraError) {
        if (!active) return;
        if (cameraError?.name === "NotAllowedError" || cameraError?.name === "PermissionDeniedError") {
          setError(labels.permission);
        } else if (cameraError?.name === "NotFoundError" || cameraError?.name === "DevicesNotFoundError") {
          setError(labels.unavailable);
        } else {
          setError(labels.failed);
        }
      }
    };

    startCamera();
    return () => {
      active = false;
      controlsRef.current?.stop();
      const stream = videoElement?.srcObject;
      stream?.getTracks?.().forEach((track) => track.stop());
    };
  }, [labels.failed, labels.permission, labels.secure, labels.unavailable]);

  return (
    <div className="modal-backdrop qr-scanner-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="qr-scanner-modal" role="dialog" aria-modal="true" aria-labelledby="qr-scanner-title" dir={language === "ar" ? "rtl" : "ltr"}>
        <button type="button" className="modal-close" onClick={onClose} aria-label={labels.close}><X size={20} /></button>
        <h2 id="qr-scanner-title">{labels.title}</h2>
        <p>{labels.instruction}</p>
        <div className="qr-scanner-video-wrap">
          <video ref={videoRef} autoPlay muted playsInline />
          {!error && <span className="qr-scanner-frame" aria-hidden="true" />}
        </div>
        {error && <p className="qr-scanner-error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
