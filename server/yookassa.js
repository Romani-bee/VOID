/**
 * YooKassa API: создание платежа и проверка webhook.
 * Документация: https://yookassa.ru/developers/api
 */
const YOOKASSA_API = "https://api.yookassa.ru/v3";

// Ожидающие платежи: paymentId -> { userId, itemId } (для webhook)
const pendingPayments = new Map();

function getAuthHeader(shopId, secretKey) {
  const token = Buffer.from(`${shopId}:${secretKey}`, "utf8").toString("base64");
  return `Basic ${token}`;
}

/**
 * Создать платёж в YooKassa.
 * @param {{ shopId: string, secretKey: string, amount: number, description: string, returnUrl: string, metadata: object }} opts
 * @returns { Promise<{ paymentId: string, confirmationUrl: string, status: string }> }
 */
async function createPayment(opts) {
  const { shopId, secretKey, amount, description, returnUrl, metadata = {} } = opts;
  if (!shopId || !secretKey || !amount || amount < 1 || !returnUrl) {
    throw new Error("YooKassa: нужны shopId, secretKey, amount и returnUrl");
  }
  const idempotenceKey = `void-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const body = {
    amount: { value: String(Number(amount).toFixed(2)), currency: "RUB" },
    description: description || "Покупка в VOID",
    confirmation: { type: "redirect", return_url: returnUrl },
    capture: true,
    metadata: { ...metadata },
  };
  const res = await fetch(`${YOOKASSA_API}/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotence-Key": idempotenceKey,
      Authorization: getAuthHeader(shopId, secretKey),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.description || data?.message || data?.code || `HTTP ${res.status}`;
    throw new Error(`YooKassa: ${msg}`);
  }
  const paymentId = data.id;
  const confirmationUrl = data.confirmation?.confirmation_url;
  if (!confirmationUrl) throw new Error("YooKassa: нет ссылки на оплату в ответе");
  return { paymentId, confirmationUrl, status: data.status };
}

function savePendingPayment(paymentId, userId, itemId) {
  pendingPayments.set(paymentId, { userId, itemId });
}

function getPendingPayment(paymentId) {
  const p = pendingPayments.get(paymentId);
  if (p) pendingPayments.delete(paymentId);
  return p;
}

module.exports = {
  createPayment,
  savePendingPayment,
  getPendingPayment,
  getAuthHeader,
  YOOKASSA_API,
};
