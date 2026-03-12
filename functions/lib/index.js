"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onNewMessage = void 0;
const functions = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
admin.initializeApp();
exports.onNewMessage = functions.onDocumentCreated({
    document: "messages/{messageId}",
    region: "europe-west1",
}, async (event) => {
    var _a, _b, _c, _d, _e, _f;
    const snap = event.data;
    if (!snap)
        return;
    const data = (_c = (_b = (_a = snap).data) === null || _b === void 0 ? void 0 : _b.call(_a)) !== null && _c !== void 0 ? _c : {};
    const senderId = data === null || data === void 0 ? void 0 : data.senderId;
    const participants = ((data === null || data === void 0 ? void 0 : data.participants) || []);
    const text = String((_d = data === null || data === void 0 ? void 0 : data.text) !== null && _d !== void 0 ? _d : "");
    const deleted = (data === null || data === void 0 ? void 0 : data.deleted) === true;
    if (!senderId || !Array.isArray(participants) || deleted)
        return;
    const recipientIds = participants.filter((id) => id !== senderId);
    if (recipientIds.length === 0)
        return;
    const senderDoc = await admin.firestore().collection("users").doc(senderId).get();
    const senderName = ((_e = senderDoc.data()) === null || _e === void 0 ? void 0 : _e.displayName) || "Кто-то";
    let body = text.slice(0, 80);
    if (data === null || data === void 0 ? void 0 : data.image)
        body = "📷 Фото";
    else if (data === null || data === void 0 ? void 0 : data.videoUrl)
        body = "🎬 Видео";
    else if (data === null || data === void 0 ? void 0 : data.voiceUrl)
        body = "🎤 Голосовое";
    else if (data === null || data === void 0 ? void 0 : data.fileUrl)
        body = "📎 Файл";
    if (text.length > 80)
        body += "…";
    const messaging = admin.messaging();
    for (const uid of recipientIds) {
        try {
            const userDoc = await admin.firestore().collection("users").doc(uid).get();
            const fcmToken = (_f = userDoc.data()) === null || _f === void 0 ? void 0 : _f.fcmToken;
            if (!fcmToken)
                continue;
            await messaging.send({
                token: fcmToken,
                notification: {
                    title: senderName,
                    body: body || "Новое сообщение",
                },
                data: {
                    type: "message",
                    chatId: String((data === null || data === void 0 ? void 0 : data.chatId) || ""),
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
        }
        catch (e) {
            console.warn("FCM send failed for", uid, e);
        }
    }
});
//# sourceMappingURL=index.js.map