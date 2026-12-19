"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { auth, db, firebaseEnabled } from "@/lib/firebase";
import { createUserWithEmailAndPassword, deleteUser, onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword } from "firebase/auth";
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import {
  generateVolunteerSerial,
  getVolunteerPhotoURL,
  getVolunteerPhotoLocally,
  saveVolunteerPhotoLocally,
} from "@/lib/volunteer";

const AuthContext = createContext({
  user: null,
  profile: null,
  loading: true,
  registrationPending: false,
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
    if (!parsed.profileComplete) return null;
    const photoURL = getVolunteerPhotoLocally("demo-user", parsed.photoLocalKey);
    return photoURL ? { ...parsed, photoURL } : parsed;
  });
  const [loading, setLoading] = useState(firebaseEnabled);
  const [registrationPending, setRegistrationPending] = useState(false);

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
            const localPhoto = getVolunteerPhotoLocally(current.uid, loadedProfile.photoLocalKey);
            if (!loadedProfile.serialNumber) {
              const serialNumber = generateVolunteerSerial(current.uid);
              setDoc(doc(db, "users", current.uid), { serialNumber }, { merge: true }).catch((error) =>
                console.error("Unable to generate volunteer serial number.", error)
              );
              setProfile({ ...loadedProfile, ...(localPhoto ? { photoURL: localPhoto } : {}), serialNumber });
            } else {
              setProfile({ ...loadedProfile, ...(localPhoto ? { photoURL: localPhoto } : {}) });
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
    setRegistrationPending(true);
    if (!firebaseEnabled) {
      const demo = { uid: "demo-user", email };
      setUser(demo);
      window.localStorage.setItem(DEMO_KEY, JSON.stringify({ email, profileComplete: false }));
      setProfile(null);
      return demo;
    }
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      return credential.user;
    } catch (error) {
      setRegistrationPending(false);
      throw error;
    }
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
      const localPhoto = getVolunteerPhotoLocally(demoUser.uid, parsed.photoLocalKey);
      setProfile(parsed.profileComplete ? { ...parsed, ...(localPhoto ? { photoURL: localPhoto } : {}) } : null);
      window.localStorage.setItem(DEMO_KEY, JSON.stringify(parsed));
      return demoUser;
    }
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  };

  const completeProfile = async (data, account = user) => {
    if (!account) throw new Error("تعذر العثور على الحساب لإكمال الملف الشخصي.");
    const photoURL = getVolunteerPhotoURL(data)
      || getVolunteerPhotoURL(profile)
      || getVolunteerPhotoURL(account)
      || getVolunteerPhotoURL(null, auth?.currentUser);
    const isLocalPhoto = photoURL.startsWith("data:image/");
    const profileData = { ...data };
    delete profileData.customTitle;
    delete profileData.roleTitle;
    delete profileData.isCoreMember;
    if (isLocalPhoto) {
      for (const field of ["photoURL", "avatarUrl", "profilePhoto", "avatar", "image"]) {
        if (typeof profileData[field] === "string" && (
          profileData[field].startsWith("data:image/")
          || (profileData[field].length > 64 && /^[A-Za-z0-9+/]+={0,2}$/.test(profileData[field]))
        )) {
          delete profileData[field];
        }
      }
    }
    const photoRecord = isLocalPhoto
      ? { photoLocalKey: saveVolunteerPhotoLocally(account.uid, photoURL) }
      : photoURL
        ? { photoURL }
        : {};
    if (!firebaseEnabled) {
      const record = {
        ...profileData,
        ...photoRecord,
        ...(!profile ? {
          customTitle: "متطوع",
          isCoreMember: false,
        } : {}),
        email: account.email,
        uid: account.uid,
        serialNumber: data.serialNumber || generateVolunteerSerial(account.uid),
        profileComplete: true,
      };
      window.localStorage.setItem(DEMO_KEY, JSON.stringify(record));
      setProfile({ ...record, ...(isLocalPhoto ? { photoURL } : {}) });
      setRegistrationPending(false);
      return;
    }
    const record = {
      ...profileData,
      ...photoRecord,
      ...(!profile ? {
        customTitle: "متطوع",
        isCoreMember: false,
      } : {}),
      email: account.email,
      uid: account.uid,
      serialNumber: data.serialNumber || generateVolunteerSerial(account.uid),
      profileComplete: true,
      points: Number(data.points ?? profile?.points ?? 0),
      hours: Number(data.hours ?? profile?.hours ?? 0),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", account.uid), record, { merge: true });
    setProfile({
      ...profile,
      ...record,
      ...(isLocalPhoto ? { photoURL } : {}),
      updatedAt: undefined,
    });
    setRegistrationPending(false);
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
    setRegistrationPending(false);
  };

  const deleteAccount = async () => {
    if (!firebaseEnabled) {
      window.localStorage.removeItem(DEMO_KEY);
      window.localStorage.removeItem("moubadir-demo-admin");
      setUser(null);
      setProfile(null);
      setRegistrationPending(false);
      return;
    }
    if (!auth.currentUser) throw new Error("لا يوجد مستخدم مسجل.");
    await deleteDoc(doc(db, "users", auth.currentUser.uid));
    await deleteUser(auth.currentUser);
    setUser(null);
    setProfile(null);
    setRegistrationPending(false);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, registrationPending, register, login, logout, completeProfile, changePassword, deleteAccount }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
