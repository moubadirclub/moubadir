"use client";

const volunteerPhotoFields = ["avatarUrl", "photoURL", "profilePhoto", "avatar", "image"];
const volunteerPhotoStoragePrefix = "moubadir-volunteer-photo-";

export function compressVolunteerPhoto(file, messages) {
  return new Promise((resolve, reject) => {
    if (!file?.type?.startsWith("image/")) {
      reject(new Error(messages.unsupportedError));
      return;
    }

    const reader = new FileReader();
    const image = new window.Image();
    reader.onerror = () => reject(new Error(messages.readError));
    reader.onload = () => {
      image.onerror = () => reject(new Error(messages.unsupportedError));
      image.onload = () => {
        try {
          const scale = Math.min(1, 384 / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext("2d");
          if (!context) {
            reject(new Error(messages.compressError));
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);

          let quality = 0.75;
          let format = "image/webp";
          let dataUrl = canvas.toDataURL(format, quality);
          if (!dataUrl.startsWith("data:image/webp")) {
            format = "image/jpeg";
            dataUrl = canvas.toDataURL(format, quality);
          }
          while (dataUrl.length > 150000 && quality > 0.45) {
            quality = Math.max(0.45, quality - 0.1);
            dataUrl = canvas.toDataURL(format, quality);
          }
          if (dataUrl.length > 150000) {
            reject(new Error(messages.tooLargeError));
            return;
          }
          resolve(dataUrl);
        } catch {
          reject(new Error(messages.compressError));
        }
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getVolunteerPhotoStorageKey(uid) {
  return uid ? `${volunteerPhotoStoragePrefix}${uid}` : "";
}

export function saveVolunteerPhotoLocally(uid, dataUrl) {
  const key = getVolunteerPhotoStorageKey(uid);
  if (!key || typeof window === "undefined" || !dataUrl?.startsWith("data:image/")) {
    throw new Error("profile/photo-storage-failed");
  }
  try {
    window.localStorage.setItem(key, dataUrl);
    window.dispatchEvent(new Event("moubadir-profile-photo-updated"));
  } catch {
    throw new Error("profile/photo-storage-failed");
  }
  return key;
}

export function getVolunteerPhotoLocally(uid, photoLocalKey) {
  const key = getVolunteerPhotoStorageKey(uid);
  if (!key || (photoLocalKey && photoLocalKey !== key) || typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) || "";
  } catch (error) {
    console.warn("Unable to read the locally saved volunteer photo.", error);
    return "";
  }
}

export function subscribeToVolunteerPhoto(onChange) {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event) => {
    if (!event.key || event.key.startsWith(volunteerPhotoStoragePrefix)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener("moubadir-profile-photo-updated", onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("moubadir-profile-photo-updated", onChange);
  };
}

function normalizeVolunteerPhoto(value) {
  if (typeof value !== "string") return "";
  const source = value.trim();
  if (!source) return "";
  if (/^(data:image\/|https?:\/\/|blob:|\/)/i.test(source)) return source;
  if (source.length > 64 && /^[A-Za-z0-9+/]+={0,2}$/.test(source)) {
    return `data:image/jpeg;base64,${source}`;
  }
  return source;
}

export function getVolunteerPhotoURL(profile, ...authUsers) {
  for (const field of volunteerPhotoFields) {
    const source = normalizeVolunteerPhoto(profile?.[field]);
    if (source) return source;
  }
  for (const authUser of authUsers) {
    const source = normalizeVolunteerPhoto(authUser?.photoURL);
    if (source) return source;
  }
  return "";
}

export function generateVolunteerSerial(uid = "") {
  if (!uid) return "MBD-2026-0000";
  let hash = 0;
  for (let index = 0; index < uid.length; index += 1) {
    hash = ((hash << 5) - hash + uid.charCodeAt(index)) | 0;
  }
  const number = Math.abs(hash) % 10000;
  return `MBD-2026-${String(number).padStart(4, "0")}`;
}

export function getVolunteerRank(points = 0) {
  const value = Number(points) || 0;
  if (value >= 300) return { name: "قائد ميداني", key: "rankLeader", icon: "👑", min: 300, max: null };
  if (value >= 150) return { name: "سفير العطاء", key: "rankAmbassador", icon: "🏅", min: 150, max: 299 };
  if (value >= 50) return { name: "مبادر نشيط", key: "rankActive", icon: "⚡", min: 50, max: 149 };
  return { name: "مبادر مبتدئ", key: "rankBeginner", icon: "🌱", min: 0, max: 49 };
}

export function getVolunteerBadges(profile = {}, registrations = []) {
  const badges = [];
  if (registrations.length > 0 || Number(profile.hours || 0) > 0) {
    badges.push({ name: "أول مبادرة", key: "badgeFirst", icon: "🏁" });
  }
  if (Number(profile.points || 0) >= 50 || registrations.length >= 3) {
    badges.push({ name: "مشارك متفاعل", key: "badgeActive", icon: "🤝" });
  }
  if (Number(profile.points || 0) >= 150) {
    badges.push({ name: "سفير العطاء", key: "badgeAmbassador", icon: "🏅" });
  }
  if (Number(profile.points || 0) >= 300) {
    badges.push({ name: "قائد ملهم", key: "badgeLeader", icon: "👑" });
  }
  return badges;
}

