/**
 * Увеличить лимиты Auth в Supabase (в т.ч. на отправку писем).
 * Нужен личный токен: https://supabase.com/dashboard/account/tokens
 *
 * Запуск: node scripts/supabase-set-rate-limits.js
 * В .env добавьте: SUPABASE_ACCESS_TOKEN=ваш_токен
 * PROJECT_REF берётся из VITE_SUPABASE_URL (fmmbmdnywadslvzrprjn) или задайте PROJECT_REF в .env
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
let PROJECT_REF = process.env.PROJECT_REF;
if (!PROJECT_REF && process.env.VITE_SUPABASE_URL) {
  const m = process.env.VITE_SUPABASE_URL.match(/https:\/\/([^.]+)\.supabase\.co/);
  if (m) PROJECT_REF = m[1];
}

if (!SUPABASE_ACCESS_TOKEN) {
  console.error("Нужен SUPABASE_ACCESS_TOKEN в .env");
  console.error("Получить: https://supabase.com/dashboard/account/tokens → Generate new token");
  process.exit(1);
}
if (!PROJECT_REF) {
  console.error("Нужен PROJECT_REF в .env (или задан VITE_SUPABASE_URL, из него возьмётся автоматически)");
  process.exit(1);
}

const url = `https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth`;

async function main() {
  // rate_limit_email_sent менять нельзя без своего SMTP — не включаем
  const body = {
    mailer_autoconfirm: true,
    rate_limit_sms_sent: 1000,
    rate_limit_verify: 1000,
    rate_limit_token_refresh: 1000,
    rate_limit_otp: 1000,
  };
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + SUPABASE_ACCESS_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error("Ошибка", res.status, text);
    process.exit(1);
  }
  console.log("Готово: авто-подтверждение email включено (письма при регистрации не отправляются), остальные лимиты = 1000/час.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
