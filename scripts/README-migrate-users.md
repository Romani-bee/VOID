# Миграция пользователей Firebase → Supabase

Скрипт переносит пользователей из **Firebase Auth** и профили из **Firestore** (коллекция `users`) в **Supabase Auth** и таблицу **public.users**, чтобы можно было войти без повторной регистрации.

## Важно

- **Пароли перенести нельзя** (Firebase их не отдаёт). Для всех перенесённых аккаунтов задаётся **один временный пароль**. После первого входа его нужно сменить в настройках приложения.
- Переносятся: email, имя, username, аватар, био, день рождения, списки (blocked, pinned_chats, following/follower), настройки контактов, бан.

## Шаги

### 1. Ключ Firebase (сервисный аккаунт)

1. Откройте [Firebase Console](https://console.firebase.google.com) → ваш проект.
2. **Project settings** (шестерёнка) → вкладка **Service accounts**.
3. Нажмите **Generate new private key** → сохраните JSON-файл.
4. Положите файл в корень проекта как **`firebase-service-account.json`**  
   либо укажите путь в переменной окружения (см. ниже).

### 2. Ключ Supabase (service_role)

1. В Supabase: **Project Settings** → **API**.
2. В разделе **Project API keys** скопируйте ключ **service_role** (секретный, не для фронтенда).

### 3. Переменные окружения

В корне проекта в файле **`.env`** добавьте (или создайте):

```env
# Уже должны быть (для приложения):
VITE_SUPABASE_URL=https://fmmbmdnywadslvzrprjn.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...

# Для скрипта миграции:
SUPABASE_SERVICE_ROLE_KEY=ваш_service_role_ключ_из_Supabase

# Необязательно: путь к ключу Firebase (по умолчанию firebase-service-account.json в корне)
# FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json

# Необязательно: временный пароль для всех перенесённых пользователей (по умолчанию Migration1!)
# MIGRATION_TEMP_PASSWORD=Migration1!
```

**SUPABASE_URL** скрипт возьмёт из **VITE_SUPABASE_URL**, если отдельно не задан **SUPABASE_URL**.

### 4. Запуск

Из **корня проекта** в терминале:

```bash
node scripts/migrate-users-firebase-to-supabase.js
```

В логе будет видно, кого перенесли и какие ошибки были (если есть).

### 5. Вход в приложение

- Откройте приложение и на экране входа введите **свой email** и временный пароль **`Migration1!`** (или тот, что задали в `MIGRATION_TEMP_PASSWORD`).
- После входа зайдите в настройки и **смените пароль**.

Готово: надписи и ошибки в приложении на русском, пользователи перенесены, вход без повторной регистрации по email и временному паролю.
