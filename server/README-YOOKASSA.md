# Настройка платежей ЮKassa (YooKassa)

## 1. Личный кабинет ЮKassa

1. Зарегистрируйтесь на [yookassa.ru](https://yookassa.ru).
2. В разделе **Настройки → Ключи API** скопируйте:
   - **shopId** (идентификатор магазина);
   - **Секретный ключ** (для тестов — тестовый, для приёма денег — живой).

## 2. Переменные окружения сервера

В `server/.env` добавьте:

```env
YOOKASSA_SHOP_ID=ваш_shop_id
YOOKASSA_SECRET_KEY=live_ваш_секретный_ключ

SUPABASE_URL=https://ваш-проект.supabase.co
SUPABASE_SERVICE_ROLE_KEY=ваш_service_role_ключ
```

- **SUPABASE_SERVICE_ROLE_KEY** берётся в Supabase: Project Settings → API → `service_role` (secret). Нужен только на сервере, чтобы после оплаты записать товар пользователю в таблицу `users`.

## 3. Webhook в ЮKassa

Чтобы после успешной оплаты пользователю начислялся товар, нужно указать URL уведомлений:

1. ЮKassa → **Настройки → Уведомления** (или **HTTP-уведомления**).
2. URL: `https://ваш-сервер.com/api/webhook/yookassa`  
   (замените на реальный адрес вашего сервера, на котором запущен `node server/index.js`).
3. События: включите **payment.succeeded** (и при необходимости другие).
4. Сохраните.

Сервер должен быть доступен по HTTPS с интернета (например, VPS, Railway, Render). Для локальной разработки можно использовать [ngrok](https://ngrok.com): `ngrok http 8787` и указать в ЮKassa URL вида `https://xxxx.ngrok.io/api/webhook/yookassa`.

## 4. Фронт (приложение)

В `.env` в корне проекта задайте адрес вашего API (тот же, что для загрузок):

```env
VITE_UPLOAD_API_URL=https://ваш-сервер.com
```

Для локальной разработки: `VITE_UPLOAD_API_URL=http://localhost:8787` (и что телефон/ПК в одной сети, если тестируете с телефона).

## Как это работает

1. Пользователь нажимает **Купить** в магазине.
2. Приложение отправляет `POST /api/create-payment` с `userId`, `itemId`, `amount`, `itemName`, `returnUrl`.
3. Сервер создаёт платёж в ЮKassa и возвращает `confirmationUrl`.
4. Пользователь перенаправляется на страницу оплаты ЮKassa, платит картой/СБП.
5. ЮKassa отправляет на ваш сервер webhook `payment.succeeded`.
6. Сервер по `paymentId` находит `userId` и `itemId`, добавляет товар в `users.owned_items` в Supabase.
7. Пользователь возвращается по `return_url` (с `?payment=success`); приложение обновляет профиль и показывает купленный товар.
