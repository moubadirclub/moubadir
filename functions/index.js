const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { FieldValue } = require("firebase-admin/firestore");

initializeApp();

exports.rewardReferral = onDocumentCreated("users/{uid}", async (event) => {
  const profile = event.data?.data();
  const referredBy = profile?.referredBy;
  const uid = event.params.uid;
  if (!referredBy || referredBy === uid || profile.referralRewarded) return;

  const db = getFirestore();
  const newUserRef = db.doc(`users/${uid}`);
  const referrerRef = db.doc(`users/${referredBy}`);

  await db.runTransaction(async (transaction) => {
    const newUserSnap = await transaction.get(newUserRef);
    const referrerSnap = await transaction.get(referrerRef);
    if (!newUserSnap.exists || !referrerSnap.exists || newUserSnap.data().referralRewarded) return;

    transaction.update(referrerRef, {
      points: Number(referrerSnap.data().points || 0) + 50,
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.update(newUserRef, {
      referralRewarded: true,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
});

exports.deleteVolunteerAccount = onRequest(
  { cors: true, region: "us-central1" },
  async (request, response) => {
    if (request.method !== "POST") {
      response.status(405).send("Method Not Allowed");
      return;
    }

    const authorization = request.headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) {
      response.status(401).send("Authentication required");
      return;
    }

    try {
      const decoded = await getAuth().verifyIdToken(token);
      const profile = await getFirestore().doc(`users/${decoded.uid}`).get();
      const isAdmin = decoded.admin === true
        || profile.exists && profile.data().role === "admin"
        || decoded.email === "mamobaby3@gmail.com";
      if (!isAdmin) {
        response.status(403).send("Admin permission required");
        return;
      }

      const uid = request.body?.uid;
      if (!uid || typeof uid !== "string") {
        response.status(400).send("A valid uid is required");
        return;
      }
      if (uid === decoded.uid) {
        response.status(400).send("Use the account settings page to delete the current account");
        return;
      }

      await getFirestore().doc(`users/${uid}`).delete();
      await getAuth().deleteUser(uid);
      response.status(200).json({ deleted: true });
    } catch (error) {
      response.status(500).json({ error: error.message });
    }
  }
);
