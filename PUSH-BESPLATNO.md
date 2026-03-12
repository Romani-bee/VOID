# Уведомления — полностью бесплатно

## Уже сделано в проекте

- API для пушей: `api/send-push.js` (отправка через FCM).
- Конфиг Vercel: `vercel.json`.
- В приложении после отправки сообщения вызывается этот API (если задан URL).
- Скрипт деплоя: `npm run deploy:push`.
- Файл `.env.example` — образец для `.env`.
- В `.gitignore` добавлены `.env` и `.env.local` (секреты не попадут в репозиторий).

---

## Что осталось сделать тебе (3 шага)

### 1. Один раз войти в Vercel

В терминале:

```bash
npx vercel login
```

Откроется браузер — войди в аккаунт Vercel (или зарегистрируйся на vercel.com).

### 2. Задеплоить и добавить ключ Firebase

**Деплой:**

```bash
cd c:\Projects\VOID
npm run deploy:push
```

В конце команда выведет URL, например: `https://void-xxxx.vercel.app` — сохрани его.

**Ключ Firebase:**

- Firebase Console → Project settings → Service accounts → **Generate new private key** → скачай JSON.
- vercel.com → твой проект → **Settings** → **Environment Variables** → добавь:
  - **Name:** `FIREBASE_SERVICE_ACCOUNT`
  - **Value:** вставь **весь** текст из скачанного JSON (одной строкой).
- Снова задеплой: `npm run deploy:push`.

### 3. Включить URL в приложении и пересобрать

В корне проекта создай файл **`.env`** (скопируй из `.env.example` и раскомментируй строку):

```
VITE_PUSH_API_URL=https://твой-проект.vercel.app/api/send-push
```

Подставь свой URL из шага 2. Затем:

```bash
npm run build
npx cap sync
```

Дальше собирай APK как обычно.

---

Без этих шагов приложение работает как раньше, пуши просто не будут приходить.
