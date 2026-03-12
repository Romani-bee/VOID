# Push-уведомления (Cloud Functions)

При новом сообщении в чате функция отправляет push на телефон получателя (как в Telegram).

## Что сделано в приложении

- При входе в приложение запрашиваются разрешения на уведомления и FCM-токен сохраняется в Firestore (`users/{uid}.fcmToken`).
- На телефоне (Capacitor) используется `@capacitor/push-notifications`; токен приходит в событии `registration` и записывается в профиль пользователя.

## Развёртывание функции

1. Установи Firebase CLI: `npm i -g firebase-tools`
2. Войди в проект: `firebase login`
3. Инициализируй проект (если ещё не делал): `firebase init` — выбери проект **pypypypy-3d66c** и настрой только Functions.
4. В папке проекта:
   ```bash
   cd functions
   npm install
   npm run build
   cd ..
   firebase deploy --only functions
   ```
5. После деплоя при новом сообщении в чате получателю будет отправляться push с именем отправителя и текстом (или «Фото» / «Видео» и т.д.).

## Android

- В Firebase Console: Project Settings → Cloud Messaging — включи Cloud Messaging API (если отключён).
- В приложении должен быть добавлен `google-services.json` в `android/app/`.
- На устройстве разреши уведомления для приложения в настройках.
