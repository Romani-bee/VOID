/**
 * Создать одного пользователя в Supabase в обход лимита регистрации.
 * Письмо не отправляется — пользователь сразу может войти.
 *
 * Запуск: node scripts/create-one-user.js <email> <пароль>
 * Пример: node scripts/create-one-user.js nofanikrom@gmail.com MyPassword123
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const email = process.argv[2];
const password = process.argv[3];

if (!email || !password) {
  console.error("Использование: node scripts/create-one-user.js <email> <пароль>");
  console.error("Пример: node scripts/create-one-user.js nofanikrom@gmail.com MyPassword123");
  process.exit(1);
}

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("В .env нужны VITE_SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const { createClient } = require("@supabase/supabase-js");
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) {
    console.error("Ошибка:", error.message);
    process.exit(1);
  }
  console.log("Пользователь создан:", email);
  console.log("Можете войти в приложение с этим email и паролем.");
}

main();
