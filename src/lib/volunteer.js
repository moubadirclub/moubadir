"use client";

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
  if (value >= 300) return { name: "قائد ميداني", icon: "👑", min: 300, max: null };
  if (value >= 150) return { name: "سفير العطاء", icon: "🏅", min: 150, max: 299 };
  if (value >= 50) return { name: "مبادر نشيط", icon: "⚡", min: 50, max: 149 };
  return { name: "مبادر مبتدئ", icon: "🌱", min: 0, max: 49 };
}

export function getVolunteerBadges(profile = {}, registrations = []) {
  const badges = [];
  if (registrations.length > 0 || Number(profile.hours || 0) > 0) {
    badges.push({ name: "أول مبادرة", icon: "🏁" });
  }
  if (Number(profile.points || 0) >= 50 || registrations.length >= 3) {
    badges.push({ name: "مشارك متفاعل", icon: "🤝" });
  }
  if (Number(profile.points || 0) >= 150) {
    badges.push({ name: "سفير العطاء", icon: "🏅" });
  }
  if (Number(profile.points || 0) >= 300) {
    badges.push({ name: "قائد ملهم", icon: "👑" });
  }
  return badges;
}

