import * as functions from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";

admin.initializeApp();

export const onNewMessage = functions.onDocumentCreated(
  {
    document: "messages/{messageId}",
    region: "europe-west1",
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data: Record<string, unknown> = (snap as { data?: () => Record<string, unknown> }).data?.() ?? {};
    const senderId = data?.senderId as string | undefined;
    const participants = (data?.participants || []) as string[];
    const text = String(data?.text ?? "");
    const deleted = data?.deleted === true;
    if (!senderId || !Array.isArray(participants) || deleted) return;

    const recipientIds = participants.filter((id: string) => id !== senderId);
    if (recipientIds.length === 0) return;

    const senderDoc = await admin.firestore().collection("users").doc(senderId).get();
    const senderName = (senderDoc.data()?.displayName as string) || "Кто-то";

    let body = text.slice(0, 80) as string;
    if (data?.image) body = "📷 Фото";
    else if (data?.videoUrl) body = "🎬 Видео";
    else if (data?.voiceUrl) body = "🎤 Голосовое";
    else if (data?.fileUrl) body = "📎 Файл";
    if (text.length > 80) body += "…";

    const messaging = admin.messaging();
    for (const uid of recipientIds) {
      try {
        const userDoc = await admin.firestore().collection("users").doc(uid).get();
        const fcmToken = userDoc.data()?.fcmToken as string | undefined;
        if (!fcmToken) continue;
        await messaging.send({
          token: fcmToken,
          notification: {
            title: senderName,
            body: body || "Новое сообщение",
          },
          data: {
            type: "message",
            chatId: String(data?.chatId || ""),
            senderId,
          },
          android: {
            priority: "high",
            notification: { channelId: "messages", sound: "default" },
          },
          apns: {
            payload: { aps: { sound: "default", badge: 1 } },
            fcmOptions: {},
          },
        });
      } catch (e) {
        console.warn("FCM send failed for", uid, e);
      }
    }
  }
);
