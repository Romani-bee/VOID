require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { uploadToYandexDisk } = require("./yadisk");
const { createPayment, savePendingPayment, getPendingPayment } = require("./yookassa");
const { createClient } = require("@supabase/supabase-js");

const app = express();
app.use(cors({ origin: true, credentials: false }));
app.use(express.json({ limit: "25mb" }));
app.get("/health", (_req, res) => res.json({ ok: true }));

// Supabase (service role) — только для webhook, чтобы выдать товар после оплаты
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && supabaseServiceKey ? createClient(supabaseUrl, supabaseServiceKey) : null;

const TWO_GB = 2 * 1024 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: TWO_GB }, // 2 ГБ — как в приложении
});

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file || !file.buffer || file.size === 0) {
      return res.status(400).json({ error: "No file" });
    }
    const folder = req.body?.folder || process.env.YADISK_FOLDER || "/ViseSpaceUploads";
    const filename = req.body?.filename || file.originalname || "file.bin";
    const contentType = req.body?.contentType || file.mimetype || "application/octet-stream";

    const out = await uploadToYandexDisk({
      folder,
      filename,
      buffer: file.buffer,
      contentType,
    });

    if (!out.publicUrl) {
      return res.status(500).json({ error: "Uploaded but no publicUrl (check Yandex Disk publish permissions)" });
    }
    return res.json({
      url: out.publicUrl,
      path: out.path,
      name: filename,
      contentType,
      size: file.size,
    });
  } catch (e) {
    const msg = String(e?.message || e || "Upload failed");
    return res.status(500).json({ error: msg });
  }
});

// ——— YooKassa: создание платежа для магазина ———
app.post("/api/create-payment", async (req, res) => {
  try {
    const shopId = process.env.YOOKASSA_SHOP_ID;
    const secretKey = process.env.YOOKASSA_SECRET_KEY;
    if (!shopId || !secretKey) {
      return res.status(503).json({ error: "Платежи не настроены (YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY)" });
    }
    const { userId, itemId, amount, itemName, returnUrl } = req.body || {};
    if (!userId || !itemId || amount == null || amount < 0) {
      return res.status(400).json({ error: "Нужны userId, itemId и amount" });
    }
    const price = Number(amount);
    if (price < 1 || price > 1000000) {
      return res.status(400).json({ error: "Некорректная сумма" });
    }
    const baseUrl = returnUrl || (req.headers.origin || req.protocol + "://" + req.get("host") || "https://example.com");
    const backUrl = baseUrl.replace(/\/$/, "") + (baseUrl.includes("?") ? "&" : "/?") + "payment=success";
    const { paymentId, confirmationUrl } = await createPayment({
      shopId,
      secretKey,
      amount: price,
      description: itemName ? `VOID: ${itemName}` : "Покупка в VOID",
      returnUrl: backUrl,
      metadata: { userId, itemId },
    });
    savePendingPayment(paymentId, userId, itemId);
    return res.json({ paymentId, confirmationUrl });
  } catch (e) {
    const msg = String(e?.message || e || "Ошибка создания платежа");
    return res.status(500).json({ error: msg });
  }
});

// ——— YooKassa: webhook (успешная оплата → выдача товара в Supabase) ———
app.post("/api/webhook/yookassa", (req, res) => {
  res.status(200).send("ok");
  const body = req.body || {};
  const event = body.event;
  const payment = body.object;
  if (event !== "payment.succeeded" || !payment?.id) return;
  const pending = getPendingPayment(payment.id);
  if (!pending || !supabase) return;
  const { userId, itemId } = pending;
  (async () => {
    try {
      const { data: user, error: fetchErr } = await supabase.from("users").select("owned_items").eq("id", userId).single();
      if (fetchErr || !user) return;
      const owned = Array.isArray(user.owned_items) ? user.owned_items : [];
      if (owned.includes(itemId)) return;
      const next = [...owned, itemId];
      await supabase.from("users").update({ owned_items: next }).eq("id", userId);
    } catch (_) {}
  })();
});
  try {
    const key = process.env.IMGBB_KEY;
    if (!key) {
      return res.status(503).json({ error: "Image upload not configured (IMGBB_KEY)" });
    }
    const base64 = req.body?.image;
    if (!base64 || typeof base64 !== "string") {
      return res.status(400).json({ error: "Missing image (base64)" });
    }
    const params = new URLSearchParams({ key, image: base64 });
    const r = await fetch("https://api.imgbb.com/1/upload", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      return res.status(r.status).json({ error: d?.error?.message || d?.error || "imgbb error" });
    }
    if (!d?.data?.url) {
      return res.status(502).json({ error: "No URL from image service" });
    }
    return res.json({ url: d.data.url });
  } catch (e) {
    const msg = String(e?.message || e || "Upload failed");
    return res.status(500).json({ error: msg });
  }
});

const port = Number(process.env.PORT || 8787);
const server = app.listen(port, "0.0.0.0", () => {
  // eslint-disable-next-line no-console
  console.log(`Upload server listening on http://0.0.0.0:${port}`);
});

server.on("error", (err) => {
  // eslint-disable-next-line no-console
  console.error("Upload server error:", err);
});

// Некоторые окружения могут преждевременно завершать процесс, если все handle'ы unref.
// Держим event-loop активным явным таймером.
setInterval(() => {}, 60_000);

