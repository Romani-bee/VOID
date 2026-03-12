import { supabase } from "./supabase/config";
import { blobToDataUrl } from "./utils";

const SUPABASE_STORAGE_BUCKET = "uploads";

/** Proxy through backend (no key in client); fallback: Supabase Storage. */
export async function uploadImage(file) {
  const base64 = await blobToDataUrl(file);
  const base64Data = base64.includes(",") ? base64.split(",")[1] : base64;
  if (!base64Data) throw new Error("Не удалось прочитать фото");
  const base = import.meta?.env?.VITE_UPLOAD_API_URL?.trim() || (import.meta.env.DEV ? "http://127.0.0.1:8787" : "");
  if (base) {
    try {
      const r = await fetch(`${base.replace(/\/+$/, "")}/upload-image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64Data }),
      });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.url) return d.url;
    } catch {
      /* fallback to storage */
    }
  }
  const ext = file.name?.match(/\.[a-z0-9]+$/i)?.[0] || ".jpg";
  const path = `images/${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
  const blob = await (await fetch(base64)).blob();
  const { data, error } = await supabase.storage.from(SUPABASE_STORAGE_BUCKET).upload(path.replace(/^\//, ""), blob, { contentType: file.type || "image/jpeg", upsert: true });
  if (error) throw error;
  const { data: urlData } = supabase.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(data.path);
  return urlData.publicUrl;
}

export async function uploadToStorage(args) {
  const { path, blob, contentType } = args;
  const type = contentType || blob.type || "application/octet-stream";
  const { data, error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(path.replace(/^\//, ""), blob, { contentType: type, upsert: true });
  if (error) throw error;
  const { data: urlData } = supabase.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(data.path);
  return urlData.publicUrl;
}
