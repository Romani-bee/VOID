const admin = require("firebase-admin");

function getAdmin() {
  if (admin.apps.length) return admin;
  const key = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!key) return null;
  try {
    const cred = JSON.parse(key);
    admin.initializeApp({ credential: admin.credential.cert(cred) });
    return admin;
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const adm = getAdmin();
  if (!adm) return res.status(500).json({ error: "Server config missing" });

  let toUids = [];
  let senderName = "";
  let body = "";
  try {
    const data = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    toUids = Array.isArray(data.toUids) ? data.toUids : [data.toUid].filter(Boolean);
    senderName = String(data.senderName || "Кто-то").slice(0, 50);
    body = String(data.body || "Новое сообщение").slice(0, 200);
  } catch {
    return res.status(400).json({ error: "Invalid body" });
  }

  if (toUids.length === 0) return res.status(200).json({ ok: true, sent: 0 });

  const firestore = adm.firestore();
  const messaging = adm.messaging();
  let sent = 0;
  for (const uid of toUids) {
    try {
      const doc = await firestore.collection("users").doc(uid).get();
      const fcmToken = doc.data()?.fcmToken;
      if (!fcmToken) continue;
      await messaging.send({
        token: fcmToken,
        notification: { title: senderName, body },
        android: { priority: "high", notification: { channelId: "messages", sound: "default" } },
        apns: { payload: { aps: { sound: "default" } } },
      });
      sent++;
    } catch (e) {
      console.warn("FCM send failed", uid, e.message);
    }
  }
  res.status(200).json({ ok: true, sent });
};
