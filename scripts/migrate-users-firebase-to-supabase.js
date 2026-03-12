/**
 * Миграция пользователей Firebase Auth + Firestore → Supabase Auth + public.users
 *
 * Запуск (из корня проекта):
 *   node scripts/migrate-users-firebase-to-supabase.js
 *
 * Переменные окружения:
 *   FIREBASE_SERVICE_ACCOUNT_PATH — путь к JSON ключу сервисного аккаунта Firebase
 *   SUPABASE_URL — https://xxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY — секретный ключ (Dashboard → API → service_role)
 *   MIGRATION_TEMP_PASSWORD — временный пароль для всех перенесённых аккаунтов (по умолчанию Migration1!)
 *
 * После миграции войдите по email и этому паролю, затем смените пароль в настройках.
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const FIREBASE_SERVICE_ACCOUNT_PATH =
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
  path.join(__dirname, "..", "firebase-service-account.json");
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TEMP_PASSWORD = process.env.MIGRATION_TEMP_PASSWORD || "Migration1!";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    "Задайте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env (или VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)"
  );
  process.exit(1);
}

let firebaseAdmin;
try {
  firebaseAdmin = require("firebase-admin");
} catch (e) {
  console.error("Установите firebase-admin: npm install firebase-admin");
  process.exit(1);
}

const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function firestoreDocToUserRow(doc, newId) {
  const d = doc || {};
  const toTs = (v) => {
    if (!v) return null;
    if (v.toDate && typeof v.toDate === "function") return v.toDate().toISOString();
    if (typeof v === "string") return v;
    return null;
  };
  return {
    id: newId,
    email: d.email || null,
    display_name: d.displayName || null,
    username: d.username || null,
    photo_url: d.photoURL || null,
    bio: d.bio || null,
    birthday: d.birthday || null,
    last_seen: toTs(d.lastSeen),
    is_online: !!d.isOnline,
    blocked: Array.isArray(d.blocked) ? d.blocked : [],
    pinned_chats: Array.isArray(d.pinnedChats) ? d.pinnedChats : [],
    contact_overrides: d.contactOverrides && typeof d.contactOverrides === "object" ? d.contactOverrides : {},
    following_ids: Array.isArray(d.followingIds) ? d.followingIds : [],
    follower_ids: Array.isArray(d.followerIds) ? d.followerIds : [],
    banned: !!d.banned,
  };
}

async function main() {
  if (!fs.existsSync(FIREBASE_SERVICE_ACCOUNT_PATH)) {
    console.error(
      "Файл сервисного аккаунта Firebase не найден:",
      FIREBASE_SERVICE_ACCOUNT_PATH
    );
    console.error(
      "Скачайте его в Firebase Console → Project Settings → Service accounts → Generate new private key"
    );
    process.exit(1);
  }

  const serviceAccount = JSON.parse(
    fs.readFileSync(FIREBASE_SERVICE_ACCOUNT_PATH, "utf8")
  );
  if (!firebaseAdmin.apps.length) {
    firebaseAdmin.initializeApp({ credential: firebaseAdmin.credential.cert(serviceAccount) });
  }
  const auth = firebaseAdmin.auth();
  const db = firebaseAdmin.firestore();

  console.log("Получаю список пользователей Firebase Auth...");
  const listResult = await auth.listUsers(1000);
  const firebaseUsers = listResult.users;
  console.log("Найдено пользователей Firebase Auth:", firebaseUsers.length);

  for (const fbUser of firebaseUsers) {
    const email = fbUser.email;
    if (!email) {
      console.warn("Пропуск пользователя без email:", fbUser.uid);
      continue;
    }

    try {
      const { data: created, error: createError } = await supabase.auth.admin.createUser({
        email,
        password: TEMP_PASSWORD,
        email_confirm: true,
      });

      if (createError) {
        if (createError.message && createError.message.includes("already been registered")) {
          console.log("Уже есть в Supabase:", email);
        } else {
          console.error("Ошибка создания пользователя", email, createError.message);
        }
        continue;
      }

      const newId = created.user.id;
      const userDocRef = db.collection("users").doc(fbUser.uid);
      const userSnap = await userDocRef.get();
      const firestoreData = userSnap.exists ? userSnap.data() : null;
      const row = firestoreDocToUserRow(firestoreData, newId);
      row.email = row.email || email;

      const { error: insertError } = await supabase.from("users").upsert(row, {
        onConflict: "id",
      });

      if (insertError) {
        console.error("Ошибка записи в public.users", email, insertError.message);
      } else {
        console.log("Перенесён:", email, "→ id", newId);
      }
    } catch (err) {
      console.error("Ошибка для", email, err.message);
    }
  }

  console.log("\nГотово. Временный пароль для всех аккаунтов:", TEMP_PASSWORD);
  console.log("Войдите по email и этому паролю, затем смените пароль в приложении.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
