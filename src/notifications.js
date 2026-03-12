import { Capacitor } from "@capacitor/core";
import { doc, updateDoc } from "./supabase/db";
import { db } from "./supabase/db";

const isNative = () => Capacitor.isNativePlatform();

export async function requestNotificationPermission() {
  if (!isNative()) {
    if ("Notification" in window && Notification.permission === "default")
      return (await Notification.requestPermission()) === "granted";
    return "Notification" in window ? Notification.permission === "granted" : false;
  }
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const perm = await PushNotifications.checkPermissions();
  if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
    const request = await PushNotifications.requestPermissions();
    return request.receive === "granted";
  }
  return perm.receive === "granted";
}

export async function setupPushNotifications(userId) {
  if (!userId) return;
  // #region agent log
  try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'notifications.js:setupPush',message:'setupPushNotifications entry',data:{userId},timestamp:Date.now(),hypothesisId:'H3'})}).catch(()=>{}); } catch(_) {}
  // #endregion
  try {
    if (isNative()) {
      // Отключено на нативном Android: PushNotifications.register() часто вызывает краш (FCM/плагин).
      // Включите после настройки google-services.json и проверки на устройстве.
      return;
    }
    if ("serviceWorker" in navigator && "PushManager" in window) {
      const granted = await requestNotificationPermission();
      if (!granted) return;
      const { getMessaging, getToken } = await import("firebase/messaging");
      const { app } = await import("./firebase/config");
      const messaging = getMessaging(app);
      const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js").catch(() => null);
      if (!reg) return;
      const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_VAPID_KEY, serviceWorkerRegistration: reg }).catch(() => null);
      if (token) {
        try {
          await updateDoc(doc(db, "users", userId), { fcmToken: token, fcmTokenUpdatedAt: new Date() });
        } catch (e) {
          console.warn("FCM token save failed", e);
        }
      }
    }
  } catch (e) {
    console.warn("setupPushNotifications error", e);
  }
}
