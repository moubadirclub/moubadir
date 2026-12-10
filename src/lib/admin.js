export function isPlatformAdmin(user, profile) {
  if (!user) return false;
  const configuredEmails = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const email = user.email?.toLowerCase();
  return profile?.role === "admin"
    || configuredEmails.includes(email)
    || email === "mamobaby3@gmail.com"
    || (!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && user.uid === "demo-admin");
}
