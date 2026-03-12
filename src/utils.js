import { supabase } from "./supabase/config";

const SUPABASE_STORAGE_BUCKET = "uploads";

export function ago(ts) {
  if (!ts) return "";
  try {
    const s = Math.floor((Date.now() - ts.toDate().getTime()) / 1000);
    if (s < 60) return "сейчас";
    if (s < 3600) return Math.floor(s / 60) + "м";
    if (s < 86400) return Math.floor(s / 3600) + "ч";
    return Math.floor(s / 86400) + "д";
  } catch {
    return "";
  }
}

export function timeStr(ts, use24 = true) {
  if (!ts) return "";
  try {
    return ts.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: !use24 });
  } catch {
    return "";
  }
}

export function dateSeparatorLabel(ts) {
  if (!ts) return "";
  try {
    const d = ts.toDate();
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear()) return "Сегодня";
    if (d.getDate() === yesterday.getDate() && d.getMonth() === yesterday.getMonth() && d.getFullYear() === yesterday.getFullYear()) return "Вчера";
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined });
  } catch {
    return "";
  }
}

export function isOnline(ls) {
  if (!ls) return false;
  try {
    return Date.now() - ls.toDate().getTime() < 120000;
  } catch {
    return false;
  }
}

export function lastSeenText(ls) {
  if (!ls) return "давно";
  try {
    const s = Math.floor((Date.now() - ls.toDate().getTime()) / 1000);
    if (s < 120) return "в сети";
    if (s < 3600) return "был " + Math.floor(s / 60) + "м назад";
    if (s < 86400) return "был " + Math.floor(s / 3600) + "ч назад";
    return "давно";
  } catch {
    return "давно";
  }
}

export function sortByDate(arr, dir = "desc") {
  if (!Array.isArray(arr)) return [];
  const getT = (x) => {
    const s = x?.createdAt?.seconds;
    if (typeof s === "number") return s * 1000;
    try {
      const d = x?.createdAt?.toDate?.();
      if (d) return d.getTime();
    } catch {}
    return x?.clientCreatedAt ?? 0;
  };
  return [...arr].sort((a, b) => (dir === "asc" ? getT(a) - getT(b) : getT(b) - getT(a)));
}

export function blobToDataUrl(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

function joinUrl(base, path) {
  const b = String(base || "").replace(/\/+$/, "");
  const p = String(path || "").replace(/^\/+/, "");
  return `${b}/${p}`;
}

/** Загружает файл/блоб через backend (например, на Яндекс.Диск) и возвращает публичный URL. */
export async function uploadViaBackend(args) {
  let base = import.meta?.env?.VITE_UPLOAD_API_URL;
  if (!base || typeof base !== "string" || !base.trim()) {
    base = "http://192.168.0.110:8787";
  }

  const { file, filename, contentType, folder } = args;
  if (!file || file.size === 0) throw new Error("Нет данных для загрузки");

  const fd = new FormData();
  let toSend = file;
  try {
    toSend = new File([file], filename, { type: contentType || file.type || "application/octet-stream" });
  } catch {
    toSend = file;
  }
  fd.append("file", toSend, filename);
  if (folder) fd.append("folder", folder);
  fd.append("filename", filename);
  if (contentType) fd.append("contentType", contentType);

  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 55000);
  const uploadUrl = joinUrl(base, "upload");
  try {
    const r = await fetch(uploadUrl, { method: "POST", body: fd, signal: ctrl.signal });
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error(d?.error || `Ошибка загрузки (HTTP ${r.status})`);
    const url = d?.url;
    if (!url) throw new Error("Upload server did not return url");
    return String(url);
  } catch (e) {
    if (e?.name === "AbortError") throw new Error("Загрузка заняла слишком много времени. Проверьте интернет.");
    const msg = String(e?.message || e || "");
    if (/failed to fetch/i.test(msg) || /networkerror/i.test(msg) || e?.name === "TypeError") {
      throw new Error(
        `Не удалось подключиться к серверу загрузки (${uploadUrl}). ` +
          `Проверьте: сервер запущен на ПК, телефон и ПК в одной Wi‑Fi сети, порт 8787 открыт в брандмауэре Windows.`
      );
    }
    throw e instanceof Error ? e : new Error(msg || "Upload failed");
  } finally {
    clearTimeout(timeout);
  }
}

/** Data URL для вложений (кружки, файлы) с проверкой лимита Firestore (~1 МБ). */
export async function blobToChatDataUrl(blob, label, maxBytes = 900000) {
  const dataUrl = await blobToDataUrl(blob);
  const approxBytes = dataUrl.length * 0.75;
  if (approxBytes > maxBytes) {
    throw new Error(`${label} слишком большой для отправки (лимит ~${Math.round(maxBytes / 1024)} КБ)`);
  }
  return dataUrl;
}

/** Сжимает фото для чата (fallback, когда нет загрузки в Storage). Нормальный размер до 1280px, до ~1.5 МБ. */
export function compressImageForChat(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxW = 1280;
      const maxH = 1280;
      let w = img.width;
      let h = img.height;
      if (w > maxW || h > maxH) {
        if (w > h) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        } else {
          w = Math.round((w * maxH) / h);
          h = maxH;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Не удалось сжать фото"));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      let quality = 0.88;
      const maxBytes = 1500000;
      const tryExport = () => {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length * 0.75 <= maxBytes || quality <= 0.35) return dataUrl;
        quality -= 0.1;
        if (quality < 0.35) return dataUrl;
        return tryExport();
      };
      resolve(tryExport());
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Не удалось загрузить фото"));
    };
    img.src = url;
  });
}

/** Проверяет, является ли ошибка отказом в доступе к микрофону/камере. */
export function isMediaPermissionError(e) {
  if (!e || typeof e !== "object") return false;
  const name = e?.name ?? "";
  const msg = String(e?.message ?? e).toLowerCase();
  return (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    /permission denied|denied|разрешите|доступ/i.test(msg)
  );
}

export function safeId(prefix) {
  const u = globalThis.crypto?.randomUUID?.();
  return prefix + "_" + (u || (Date.now().toString(36) + Math.random().toString(16).slice(2)));
}

export function extFromMime(mime) {
  const m = (mime || "").toLowerCase();
  if (m.includes("jpeg")) return "jpg";
  if (m.includes("png")) return "png";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  if (m.includes("mp4")) return "mp4";
  if (m.includes("webm")) return "webm";
  if (m.includes("mpeg")) return "mp3";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("wav")) return "wav";
  return "bin";
}

/** Загрузка фото: сначала через наш бэкенд (imgbb ключ на сервере), при недоступности — в Supabase Storage. */
export async function uploadImage(file) {
  const base64 = await blobToDataUrl(file);
  const base64Data = base64.includes(",") ? base64.split(",")[1] : base64;
  if (!base64Data) throw new Error("Не удалось прочитать фото");
  const uploadApiUrl = import.meta?.env?.VITE_UPLOAD_API_URL;
  const base = uploadApiUrl?.trim() || (import.meta.env.DEV ? "http://127.0.0.1:8787" : "");
  if (base) {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 60000);
    try {
      const r = await fetch(`${base.replace(/\/+$/, "")}/upload-image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64Data }),
        signal: ctrl.signal,
      });
      const d = await r.json().catch(() => null);
      clearTimeout(timeout);
      if (r.ok && d?.url) return d.url;
      if (r.status !== 503) throw new Error(d?.error || `Ошибка загрузки (HTTP ${r.status})`);
    } catch (e) {
      clearTimeout(timeout);
      if (e?.name !== "AbortError" && e?.message !== "Failed to fetch") throw e;
    }
  }
  const ext = file.name?.match(/\.[a-z0-9]+$/i)?.[0] || ".jpg";
  const path = `images/${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
  const blob = await (await fetch(base64)).blob();
  try {
    return await uploadToStorage({ path, blob, contentType: file.type || "image/jpeg" });
  } catch (e) {
    console.warn("uploadToStorage failed, using dataUrl fallback:", e);
    try {
      return await compressImageForChat(file);
    } catch {
      return base64;
    }
  }
}

const UPLOAD_TIMEOUT_MS = 90000;
const READ_TIMEOUT_MS = 15000;

function blobToStableBlob(blob, contentType) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Чтение файла заняло слишком много времени")), READ_TIMEOUT_MS);
    const reader = new FileReader();
    reader.onload = () => {
      clearTimeout(timeout);
      const buf = reader.result;
      if (!buf || buf.byteLength === 0) {
        reject(new Error("Пустой файл"));
        return;
      }
      resolve(new Blob([buf], { type: contentType || blob.type || "application/octet-stream" }));
    };
    reader.onerror = () => {
      clearTimeout(timeout);
      reject(reader.error || new Error("Ошибка чтения файла"));
    };
    reader.readAsArrayBuffer(blob);
  });
}

export async function uploadToStorage(args) {
  const { path, blob, contentType } = args;
  if (!blob || blob.size === 0) throw new Error("Нет данных для загрузки");
  const type = contentType || blob.type || "application/octet-stream";

  let toUpload = blob;
  if (blob instanceof File) {
    try {
      toUpload = await blobToStableBlob(blob, type);
    } catch (_) {
      toUpload = blob;
    }
  }
  if (!toUpload || toUpload.size === 0) throw new Error("Нет данных для загрузки");

  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Загрузка заняла слишком много времени. Проверьте интернет.")), UPLOAD_TIMEOUT_MS)
  );
  const doUpload = async (data) => {
    const { data: uploadData, error } = await supabase.storage
      .from(SUPABASE_STORAGE_BUCKET)
      .upload(path.replace(/^\//, ""), data, { contentType: type, upsert: true });
    if (error) throw error;
    const { data: urlData } = supabase.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(uploadData.path);
    return urlData.publicUrl;
  };
  try {
    return await Promise.race([doUpload(toUpload), timeout]);
  } catch (firstErr) {
    if (toUpload !== blob && blob.size > 0) {
      try {
        return await Promise.race([doUpload(blob), timeout]);
      } catch {
        throw firstErr;
      }
    }
    throw firstErr;
  }
}
