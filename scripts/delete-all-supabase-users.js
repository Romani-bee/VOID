/**
 * Удаление всех пользователей из Supabase (Auth + public.users).
 * Запуск: node scripts/delete-all-supabase-users.js
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Нужны SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env");
  process.exit(1);
}

const { createClient } = require("@supabase/supabase-js");
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function listAllUsers() {
  const users = [];
  let page = 1;
  const perPage = 1000;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    users.push(...(data.users || []));
    if (!data.users?.length || data.users.length < perPage) break;
    page++;
  }
  return users;
}

async function main() {
  console.log("Получаю список пользователей Supabase Auth...");
  const users = await listAllUsers();
  console.log("Найдено пользователей:", users.length);
  if (users.length === 0) {
    console.log("Нечего удалять.");
    return;
  }
  for (const u of users) {
    const { error } = await supabase.auth.admin.deleteUser(u.id);
    if (error) {
      console.error("Ошибка удаления", u.email, u.id, error.message);
    } else {
      console.log("Удалён:", u.email || u.id);
    }
  }
  console.log("Готово. Все аккаунты удалены.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
