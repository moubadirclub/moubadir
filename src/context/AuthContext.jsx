"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { auth, db, firebaseEnabled } from "@/lib/firebase";
import { createUserWithEmailAndPassword, deleteUser, onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword } from "firebase/auth";
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { generateVolunteerSerial } from "@/lib/volunteer";

const AuthContext = createContext({
  user: null,
  profile: null,
  loading: true,
  register: async () => null,
  login: async () => null,
  logout: async () => null,
  completeProfile: async () => null,
  changePassword: async () => null,
  deleteAccount: async () => null,
});
const DEMO_KEY = "moubadir-demo-profile";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    if (firebaseEnabled || typeof window === "undefined") return null;
    const savedAdmin = window.localStorage.getItem("moubadir-demo-admin");
    if (savedAdmin) {
      const parsedAdmin = JSON.parse(savedAdmin);
      return { uid: "demo-admin", email: parsedAdmin.email };
    }
    const saved = window.localStorage.getItem(DEMO_KEY);
    return saved ? { uid: "demo-user", email: JSON.parse(saved).email || "volunteer@riselead.dz" } : null;
  });
  const [profile, setProfile] = useState(() => {
    if (firebaseEnabled || typeof window === "undefined") return null;
    const savedAdmin = window.localStorage.getItem("moubadir-demo-admin");
    if (savedAdmin) return JSON.parse(savedAdmin);
    const saved = window.localStorage.getItem(DEMO_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    return parsed.profileComplete ? parsed : null;
  });
  const [loading, setLoading] = useState(firebaseEnabled);

  useEffect(() => {
    if (!firebaseEnabled) return undefined;
    let unsubscribeProfile;
    const unsubscribeAuth = onAuthStateChanged(auth, (current) => {
      unsubscribeProfile?.();
      setUser(current);
      if (current) {
        unsubscribeProfile = onSnapshot(doc(db, "users", current.uid), (snap) => {
          if (snap.exists()) {
            const loadedProfile = snap.data();
            if (!loadedProfile.serialNumber) {
              const serialNumber = generateVolunteerSerial(current.uid);
              setDoc(doc(db, "users", current.uid), { serialNumber }, { merge: true }).catch((error) =>
                console.error("Unable to generate volunteer serial number.", error)
              );
              setProfile({ ...loadedProfile, serialNumber });
            } else {
              setProfile(loadedProfile);
            }
          } else {
            setProfile(null);
          }
          setLoading(false);
        }, (error) => {
          console.error("Unable to load the signed-in user profile.", error);
          setProfile(null);
          setLoading(false);
        });
      } else {
        setProfile(null);
        setLoading(false);
      }
    });
    return () => {
      unsubscribeAuth();
      unsubscribeProfile?.();
    };
  }, []);

  const register = async (email, password) => {
    if (!firebaseEnabled) {
      const demo = { uid: "demo-user", email };
      setUser(demo);
      window.localStorage.setItem(DEMO_KEY, JSON.stringify({ email, profileComplete: false }));
      setProfile(null);
      return demo;
    }
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    return credential.user;
  };

  const login = async (email, password) => {
    if (!firebaseEnabled) {
      const adminEmail = (process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL || "admin@rise-lead.dz").toLowerCase();
      const adminPassword = process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD || "Admin@2026";
      if (email.toLowerCase() === adminEmail) {
        if (password !== adminPassword) throw new Error("كلمة مرور حساب الأدمن غير صحيحة.");
        const adminUser = { uid: "demo-admin", email: adminEmail };
        const adminProfile = {
          uid: "demo-admin",
          email: adminEmail,
          name: "مسؤول",
          surname: "المنصة",
          profileComplete: true,
          role: "admin",
        };
        setUser(adminUser);
        setProfile(adminProfile);
        window.localStorage.setItem("moubadir-demo-admin", JSON.stringify(adminProfile));
        return adminUser;
      }
      const saved = window.localStorage.getItem(DEMO_KEY);
      if (!saved) throw new Error("هذا الحساب التجريبي غير موجود. أنشئ حساباً جديداً أولاً.");
      const parsed = JSON.parse(saved);
      if (parsed.email !== email) throw new Error("بيانات الدخول غير صحيحة.");
      const demoUser = { uid: "demo-user", email };
      setUser(demoUser);
      setProfile(parsed.profileComplete ? parsed : null);
      window.localStorage.setItem(DEMO_KEY, JSON.stringify(parsed));
      return demoUser;
    }
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  };

  const completeProfile = async (data) => {
    if (!firebaseEnabled) {
      const record = {
        ...data,
        email: user.email,
        uid: "demo-user",
        serialNumber: data.serialNumber || generateVolunteerSerial("demo-user"),
        profileComplete: true,
      };
      window.localStorage.setItem(DEMO_KEY, JSON.stringify(record));
      setProfile(record);
      return;
    }
    const record = {
      ...data,
      email: user.email,
      uid: user.uid,
      serialNumber: data.serialNumber || generateVolunteerSerial(user.uid),
      profileComplete: true,
      points: 0,
      hours: 0,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", user.uid), record, { merge: true });
    setProfile({ ...data, points: 0, hours: 0, email: user.email, uid: user.uid, profileComplete: true });
  };

  const changePassword = async (nextPassword) => {
    if (!firebaseEnabled) {
    const saved = JSON.parse(window.localStorage.getItem(DEMO_KEY) || "{}");
    window.localStorage.setItem(DEMO_KEY, JSON.stringify(saved));
    return;
    }
    await updatePassword(auth.currentUser, nextPassword);
    await setDoc(doc(db, "users", auth.currentUser.uid), {
    passwordLastSetAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    }, { merge: true });
  };

  const logout = async () => {
    if (firebaseEnabled) await signOut(auth);
    else {
      window.localStorage.removeItem(DEMO_KEY);
      window.localStorage.removeItem("moubadir-demo-admin");
    }
    setUser(null);
    setProfile(null);
  };

  const deleteAccount = async () => {
    if (!firebaseEnabled) {
      window.localStorage.removeItem(DEMO_KEY);
      window.localStorage.removeItem("moubadir-demo-admin");
      setUser(null);
      setProfile(null);
      return;
    }
    if (!auth.currentUser) throw new Error("لا يوجد مستخدم مسجل.");
    await deleteDoc(doc(db, "users", auth.currentUser.uid));
    await deleteUser(auth.currentUser);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, register, login, logout, completeProfile, changePassword, deleteAccount }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
