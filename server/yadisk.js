function assertEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

function sanitizePathSegment(s) {
  return String(s || "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

async function yadiskRequest(path, init = {}) {
  const token = assertEnv("YADISK_TOKEN");
  const r = await fetch("https://cloud-api.yandex.net" + path, {
    ...init,
    headers: {
      Authorization: `OAuth ${token}`,
      ...(init.headers || {}),
    },
  });
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!r.ok) {
    const msg = json?.message || json?.description || text || `HTTP ${r.status}`;
    throw new Error(`Yandex.Disk API error: ${msg}`);
  }
  return json;
}

async function ensureFolderExists(folderPath) {
  const folder = String(folderPath || "/ViseSpaceUploads");
  const normalized = folder.startsWith("/") ? folder : "/" + folder;
  const parts = normalized.split("/").filter(Boolean);
  let cur = "";
  for (const part of parts) {
    cur += "/" + part;
    try {
      await yadiskRequest(`/v1/disk/resources?path=${encodeURIComponent(cur)}`, { method: "PUT" });
    } catch (e) {
      const msg = String(e?.message || e || "");
      if (/already exists|уже существует|DiskPathPointsToExistentDirectory/i.test(msg)) continue;
      throw e;
    }
  }
}

async function uploadToYandexDisk({ folder, filename, buffer, contentType }) {
  const safeFolder = String(folder || "/ViseSpaceUploads").startsWith("/") ? String(folder || "/ViseSpaceUploads") : "/" + String(folder || "ViseSpaceUploads");
  const safeName = sanitizePathSegment(filename || "file.bin");
  const fullPath = `${safeFolder}/${Date.now()}_${safeName}`;

  await ensureFolderExists(safeFolder);

  const getHref = await yadiskRequest(`/v1/disk/resources/upload?path=${encodeURIComponent(fullPath)}&overwrite=true`, {
    method: "GET",
  });
  const href = getHref?.href;
  if (!href) throw new Error("Yandex.Disk did not return upload href");

  const put = await fetch(href, {
    method: "PUT",
    body: buffer,
    headers: contentType ? { "Content-Type": contentType } : undefined,
  });
  if (!put.ok) throw new Error(`Yandex.Disk upload failed (HTTP ${put.status})`);

  // publish and fetch public url
  await yadiskRequest(`/v1/disk/resources/publish?path=${encodeURIComponent(fullPath)}`, { method: "PUT" }).catch(() => {});
  const meta = await yadiskRequest(`/v1/disk/resources?path=${encodeURIComponent(fullPath)}`, { method: "GET" });

  return {
    path: fullPath,
    publicUrl: meta?.public_url || "",
  };
}

module.exports = { uploadToYandexDisk };

