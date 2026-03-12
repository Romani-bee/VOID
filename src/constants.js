// IMGBB_KEY: задайте в server/.env для прокси загрузки фото (POST /upload-image). Не храните ключ в клиенте.
// Лимит фото, видео и файлов — ровно 2 ГБ, не больше и не меньше
export const MAX_MEDIA_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_CHAT_PHOTO_BYTES = MAX_MEDIA_BYTES;
export const MAX_CHAT_VIDEO_BYTES = MAX_MEDIA_BYTES;
export const MAX_CHAT_FILE_BYTES = MAX_MEDIA_BYTES;
export const MAX_MESSAGE_LENGTH = 4096;

export const ACCENT_COLORS = [
  { id: "blue", name: "Синий", hex: "#007AFF" },
  { id: "green", name: "Зелёный", hex: "#34C759" },
  { id: "purple", name: "Фиолетовый", hex: "#AF52DE" },
  { id: "orange", name: "Оранжевый", hex: "#FF9500" },
  { id: "red", name: "Красный", hex: "#FF3B30" },
  { id: "teal", name: "Бирюзовый", hex: "#5AC8FA" },
];

/** Главный разработчик: полный доступ (бан других разрабов, назначение разработчиков). Определяется по UID или по email. */
export const MAIN_DEVELOPER_UID = "df2d1fcf-bc12-498d-bc3f-a3f711f20616";
export const MAIN_DEVELOPER_EMAIL = "nofanikrom@gmail.com";
export const DEVELOPER_UIDS = [MAIN_DEVELOPER_UID];

/** UID разработчиков, добавленных главным из приложения (из таблицы app_developers). Обновляется при загрузке. */
let additionalDeveloperUids = [];
export function setAdditionalDeveloperUids(uids) {
  additionalDeveloperUids = uids;
}
export function getAdditionalDeveloperUids() {
  return additionalDeveloperUids;
}

export const isDeveloper = (uid, email) =>
  (uid != null && (DEVELOPER_UIDS.includes(uid) || additionalDeveloperUids.includes(uid))) ||
  (email != null && email.toLowerCase() === MAIN_DEVELOPER_EMAIL.toLowerCase());
export const isMainDeveloper = (user) =>
  !!user && (user.uid === MAIN_DEVELOPER_UID || (user.email != null && user.email.toLowerCase() === MAIN_DEVELOPER_EMAIL.toLowerCase()));

export const GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');
* { margin: 0; padding: 0; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body, #root { width: 100%; height: 100%; overflow: hidden; position: fixed; top: 0; left: 0; right: 0; bottom: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif; -webkit-font-smoothing: antialiased; }
.pixel-theme, .pixel-theme *, .pixel-theme input, .pixel-theme textarea, .pixel-theme button, .pixel-theme select, .pixel-theme span, .pixel-theme p, .pixel-theme div, .pixel-theme label, .pixel-theme a { font-family: 'Press Start 2P', cursive !important; -webkit-font-smoothing: none; -moz-osx-font-smoothing: unset; font-smooth: never; }
.pixel-theme, .pixel-theme input, .pixel-theme textarea, .pixel-theme button, .pixel-theme select { font-size: 9px; line-height: 1.8; letter-spacing: 0; }
.pixel-theme img, .pixel-theme video { image-rendering: pixelated; image-rendering: -moz-crisp-edges; image-rendering: crisp-edges; }
.pixel-theme { image-rendering: pixelated; image-rendering: -moz-crisp-edges; image-rendering: crisp-edges; }
.pixel-theme h1, .pixel-theme h2 { font-size: 11px; }
.pixel-theme input, .pixel-theme textarea, .pixel-theme button, .pixel-theme select, .pixel-theme [role="button"] { border-width: 2px !important; border-style: solid !important; outline: none !important; }
.pixel-theme [role="dialog"] main { overflow-y: auto; -webkit-overflow-scrolling: touch; }
.pixel-theme [role="dialog"] main > div[style*="uppercase"] { line-height: 1.5; }
.pixel-theme [role="dialog"] select { min-width: 100px; }
.pixel-theme input::placeholder, .pixel-theme textarea::placeholder { opacity: 0.8; }
input, textarea, button { font-family: inherit; }
input::placeholder, textarea::placeholder { color: rgba(110,110,115,.8); }
::-webkit-scrollbar { display: none; }
button, input, textarea, select, nav, header, main { transition: background-color 0.22s ease-out, color 0.22s ease-out, border-color 0.22s ease-out, box-shadow 0.22s ease-out, transform 0.18s ease-out; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes slideUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
@keyframes slideRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes heartPop { 0% { transform: scale(1); } 30% { transform: scale(1.3); } 100% { transform: scale(1); } }
@keyframes typing { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
@keyframes slideDown { from { opacity: 0; transform: translateY(-12px); } to { opacity: 1; transform: translateY(0); } }
@keyframes scaleIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
@keyframes folderSlide { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: translateX(0); } }
@keyframes drawerSlideIn { from { transform: translateX(-100%); } to { transform: translateX(0); } }
@keyframes backdropFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes drawerItemIn { from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: translateX(0); } }
@keyframes modalIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
@keyframes sheetUp { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
@keyframes slideInRight { from { opacity: 0; transform: translateX(16%); } to { opacity: 1; transform: translateX(0); } }
@keyframes listItemIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes tabContentIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes backdropIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
  @keyframes slideDownExit { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(16px); } }
  @keyframes modalOut { from { opacity: 1; transform: scale(1); } to { opacity: 0; transform: scale(0.92); } }
  @keyframes slideOutRight { from { transform: translateX(0); opacity: 1; } to { transform: translateX(100%); opacity: 0; } }
  @keyframes drawerSlideOut { from { transform: translateX(0); } to { transform: translateX(-100%); } }
  @keyframes backdropFadeOut { from { opacity: 1; } to { opacity: 0; } }
  .btn-tap { transition: opacity 0.25s cubic-bezier(0.25, 0.46, 0.45, 0.94), transform 0.25s cubic-bezier(0.25, 0.46, 0.45, 0.94), background-color 0.28s ease-out, box-shadow 0.28s ease-out, color 0.2s ease-out; }
  .btn-tap:active { opacity: 0.88; transform: scale(0.97); }
  [data-animate] { animation: fadeIn 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="slide"] { animation: slideUp 0.38s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="scale"] { animation: scaleIn 0.32s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="modal"] { animation: modalIn 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="sheet"] { animation: sheetUp 0.42s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="slideRight"] { animation: slideInRight 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="drawer"] { animation: drawerSlideIn 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-animate="tab"] { animation: tabContentIn 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-drawer-backdrop] { animation: backdropFadeIn 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  [data-drawer-item] { animation: drawerItemIn 0.38s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; animation-fill-mode: both; }
  [data-backdrop] { animation: backdropIn 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards; }
  .list-item-in { animation: listItemIn 0.36s cubic-bezier(0.25, 0.46, 0.45, 0.94) both; }

  [data-closing] { pointer-events: none !important; }
  [data-closing] [data-animate] { animation: fadeOut 0.28s ease-in forwards !important; }
  [data-closing] [data-animate="slide"] { animation: slideDownExit 0.3s ease-in forwards !important; }
  [data-closing] [data-animate="scale"] { animation: fadeOut 0.25s ease-in forwards !important; }
  [data-closing] [data-animate="modal"] { animation: modalOut 0.3s ease-in forwards !important; }
  [data-closing] [data-animate="sheet"] { animation: slideDownExit 0.32s ease-in forwards !important; }
  [data-closing] [data-animate="slideRight"] { animation: slideOutRight 0.3s ease-in forwards !important; }
  [data-closing] [data-animate="drawer"] { animation: drawerSlideOut 0.3s ease-in forwards !important; }
  [data-closing][data-backdrop], [data-closing] [data-backdrop] { animation: backdropFadeOut 0.3s ease-in forwards !important; }
  [data-closing][data-drawer-backdrop] { animation: backdropFadeOut 0.3s ease-in forwards !important; }
  @keyframes rainbow-text {
    0% { filter: hue-rotate(0deg); }
    100% { filter: hue-rotate(360deg); }
  }
`;

export const authErrors = {
  "auth/email-already-in-use": "Email уже используется",
  "auth/invalid-email": "Некорректный email",
  "auth/weak-password": "Минимум 6 символов",
  "auth/user-not-found": "Пользователь не найден",
  "auth/wrong-password": "Неверный пароль",
  "auth/too-many-requests": "Слишком много попыток. Подождите немного.",
  "auth/popup-closed-by-user": "Вход отменён",
  "auth/invalid-credential": "Неверный email или пароль",
  "auth/network-request-failed": "Нет подключения к интернету",
  "auth/popup-blocked": "Всплывающее окно заблокировано браузером",
  "Invalid login credentials": "Неверный email или пароль",
  "Email not confirmed": "Подтвердите email — проверьте почту и перейдите по ссылке",
  "User already registered": "Этот email уже зарегистрирован",
  "Password should be at least 6 characters": "Пароль должен быть не менее 6 символов",
  "Signup requires a valid password": "Введите пароль",
  "Unable to validate email address: invalid format": "Некорректный формат email",
  "email rate limit exceeded": "Слишком много попыток. Подождите несколько минут.",
  "Email rate limit exceeded": "Слишком много попыток. Подождите несколько минут.",
  "Signup rate limit exceeded": "Слишком много регистраций. Подождите несколько минут.",
};

export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export const STORE_ITEMS = {
  premium: {
    id: "void_premium",
    name: "VOID Premium",
    price: 299,
    pricePremium: 299,
    description: "Эксклюзивные функции, значок в профиле и скидки на все товары магазина.",
  },
  frames: [
    { id: "frame_neon", name: "Неоновый пульс", price: 149, pricePremium: 99, color: "#00f2ff" },
    { id: "frame_gold", name: "Золотое сияние", price: 199, pricePremium: 129, color: "#ffd700" },
    { id: "frame_fire", name: "Пламя", price: 149, pricePremium: 99, color: "#ff4d00" },
    { id: "frame_magic", name: "Магический круг", price: 249, pricePremium: 159, color: "#af52de" },
    { id: "frame_nature", name: "Лесной дух", price: 129, pricePremium: 79, color: "#34C759" },
    { id: "frame_ice", name: "Ледяная корка", price: 129, pricePremium: 79, color: "#5AC8FA" },
    { id: "frame_blood", name: "Кровавая луна", price: 179, pricePremium: 109, color: "#FF3B30" },
    { id: "frame_shadow", name: "Тень", price: 99, pricePremium: 49, color: "#636366" },
    { id: "frame_rainbow", name: "Радуга", price: 299, pricePremium: 199, color: "linear-gradient(45deg, red, orange, yellow, green, blue, indigo, violet)" },
    { id: "frame_lightning", name: "Молния", price: 199, pricePremium: 129, color: "#AF52DE" },
    { id: "frame_galaxy", name: "Галактика", price: 249, pricePremium: 159, color: "#5856D6" },
    { id: "frame_sunset", name: "Закатное солнце", price: 149, pricePremium: 89, color: "#FF9500" },
    { id: "frame_toxic", name: "Токсин", price: 139, pricePremium: 89, color: "#8EFE00" },
    { id: "frame_love", name: "Валентинка", price: 159, pricePremium: 99, color: "#FF2D55" },
    { id: "frame_tech", name: "Технология", price: 189, pricePremium: 119, color: "#007AFF" },
    { id: "frame_royal", name: "Королевская", price: 299, pricePremium: 199, color: "#FFCC00" },
    { id: "frame_ghost", name: "Призрак", price: 119, pricePremium: 69, color: "#E5E5EA" },
    { id: "frame_desert", name: "Пески", price: 109, pricePremium: 59, color: "#A2845E" },
    { id: "frame_jungle", name: "Джунгли", price: 129, pricePremium: 79, color: "#4CD964" },
    { id: "frame_deepsea", name: "Глубина", price: 149, pricePremium: 89, color: "#004080" },
  ],
  backgrounds: [
    { id: "bg_nebula", name: "Туманность", price: 99, pricePremium: 49, url: "linear-gradient(135deg, #0f0c29, #302b63, #24243e)" },
    { id: "bg_sunset", name: "Закат", price: 99, pricePremium: 49, url: "linear-gradient(135deg, #f12711, #f5af19)" },
    { id: "bg_matrix", name: "Матрица", price: 129, pricePremium: 69, url: "linear-gradient(180deg, #000, #003b00)" },
    { id: "bg_forest", name: "Лес", price: 89, pricePremium: 39, url: "linear-gradient(135deg, #134e5e, #71b280)" },
    { id: "bg_ocean", name: "Океан", price: 89, pricePremium: 39, url: "linear-gradient(135deg, #2b5876, #4e4376)" },
    { id: "bg_desert", name: "Пустыня", price: 89, pricePremium: 39, url: "linear-gradient(135deg, #edc891, #a2845e)" },
    { id: "bg_space", name: "Космос", price: 149, pricePremium: 79, url: "radial-gradient(circle, #1b2735 0%, #090a0f 100%)" },
    { id: "bg_candy", name: "Леденец", price: 79, pricePremium: 29, url: "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)" },
    { id: "bg_lavender", name: "Лаванда", price: 79, pricePremium: 29, url: "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)" },
    { id: "bg_mint", name: "Мята", price: 79, pricePremium: 29, url: "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)" },
    { id: "bg_ember", name: "Угли", price: 119, pricePremium: 59, url: "linear-gradient(135deg, #232526, #414345)" },
    { id: "bg_midnight", name: "Полночь", price: 129, pricePremium: 69, url: "linear-gradient(135deg, #020308, #1a1510)" },
    { id: "bg_aurora", name: "Сияние", price: 159, pricePremium: 89, url: "linear-gradient(135deg, #00c6ff, #0072ff)" },
    { id: "bg_gold", name: "Золотой песок", price: 199, pricePremium: 99, url: "linear-gradient(45deg, #bf953f, #fcf6ba, #b38728, #fbf5b7, #aa771c)" },
    { id: "bg_silver", name: "Серебро", price: 159, pricePremium: 79, url: "linear-gradient(45deg, #999, #e1e1e1, #999, #e1e1e1)" },
    { id: "bg_cyber", name: "Кибер", price: 139, pricePremium: 69, url: "repeating-linear-gradient(45deg, #0d0221, #0d0221 10px, #240b36 10px, #240b36 20px)" },
    { id: "bg_earth", name: "Земля", price: 89, pricePremium: 39, url: "linear-gradient(135deg, #434343 0%, #000000 100%)" },
    { id: "bg_sky", name: "Небо", price: 79, pricePremium: 29, url: "linear-gradient(to top, #30cfd0 0%, #330867 100%)" },
    { id: "bg_storm", name: "Шторм", price: 119, pricePremium: 59, url: "linear-gradient(to right, #4b6cb7, #182848)" },
    { id: "bg_volcano", name: "Вулкан", price: 129, pricePremium: 69, url: "linear-gradient(to right, #ed213a, #93291e)" },
    { id: "bg_pastel", name: "Пастель", price: 69, pricePremium: 19, url: "linear-gradient(120deg, #a1c4fd 0%, #c2e9fb 100%)" },
    { id: "bg_zen", name: "Дзен", price: 99, pricePremium: 49, url: "linear-gradient(to top, #e6e9f0 0%, #eef1f5 100%)" },
  ],
  nameStyles: [
    { id: "style_bold", name: "Жирный шрифт", price: 49, pricePremium: 0, font: "bold" },
    { id: "style_gradient", name: "Градиент имени", price: 99, pricePremium: 49, gradient: true },
    { id: "style_pixel", name: "Пиксельный стиль", price: 79, pricePremium: 29, font: "'Press Start 2P', cursive" },
    { id: "style_italic", name: "Курсив", price: 39, pricePremium: 0, font: "italic" },
    { id: "style_mono", name: "Моноширинный", price: 59, pricePremium: 19, font: "monospace" },
    { id: "style_serif", name: "С засечками", price: 49, pricePremium: 0, font: "serif" },
    { id: "style_fancy", name: "Изящный", price: 89, pricePremium: 39, font: "cursive" },
    { id: "style_medieval", name: "Средневековый", price: 129, pricePremium: 69, font: "fantasy" },
    { id: "style_gothic", name: "Готический", price: 129, pricePremium: 69, font: "system-ui" },
    { id: "style_shadow", name: "Тень у имени", price: 69, pricePremium: 29, shadow: true },
    { id: "style_glow", name: "Свечение никнейма", price: 119, pricePremium: 59, glow: true },
    { id: "style_rainbow", name: "Радужное имя", price: 199, pricePremium: 99, rainbow: true },
    { id: "style_blue", name: "Синий ник", price: 49, pricePremium: 0, color: "#007AFF" },
    { id: "style_green", name: "Зелёный ник", price: 49, pricePremium: 0, color: "#34C759" },
    { id: "style_red", name: "Красный ник", price: 49, pricePremium: 0, color: "#FF3B30" },
    { id: "style_purple", name: "Фиолетовый ник", price: 49, pricePremium: 0, color: "#AF52DE" },
    { id: "style_orange", name: "Оранжевый ник", price: 49, pricePremium: 0, color: "#FF9500" },
    { id: "style_pink", name: "Розовый ник", price: 49, pricePremium: 0, color: "#FF2D55" },
    { id: "style_cyan", name: "Циановый ник", price: 49, pricePremium: 0, color: "#5AC8FA" },
    { id: "style_gold", name: "Золотой ник", price: 149, pricePremium: 79, color: "#FFD700" },
    { id: "style_silver", name: "Серебряный ник", price: 119, pricePremium: 59, color: "#C0C0C0" },
  ],
  themes: [
    { id: "theme_cyber", name: "Cyberpunk", price: 199, pricePremium: 99, colors: { bg: "#0d0221", card: "rgba(36, 11, 54, 0.8)", acc: "#00f2ff", text: "#fff", sub: "#b19cd9" } },
    { id: "theme_minimal", name: "Минимализм", price: 99, pricePremium: 0, colors: { bg: "#f8f9fa", card: "#fff", acc: "#212529", text: "#212529", sub: "#adb5bd" } },
    { id: "theme_ocean", name: "Океан", price: 149, pricePremium: 79, colors: { bg: "#001219", card: "rgba(0, 95, 115, 0.7)", acc: "#94d2bd", text: "#e9d8a6", sub: "#005f73" } },
    { id: "theme_forest", name: "Лесная чаща", price: 149, pricePremium: 79, colors: { bg: "#1b4332", card: "rgba(45, 106, 79, 0.8)", acc: "#95d5b2", text: "#d8f3dc", sub: "#52b788" } },
    { id: "theme_desert", name: "Знойные пески", price: 149, pricePremium: 79, colors: { bg: "#3d2b1f", card: "rgba(101, 67, 33, 0.8)", acc: "#d4a373", text: "#faedcd", sub: "#bc6c25" } },
    { id: "theme_lavender", name: "Лавандовое поле", price: 129, pricePremium: 69, colors: { bg: "#2d1b33", card: "rgba(72, 52, 117, 0.7)", acc: "#b39cd0", text: "#f3e5f5", sub: "#9575cd" } },
    { id: "theme_mint", name: "Мятная свежесть", price: 129, pricePremium: 69, colors: { bg: "#004d40", card: "rgba(0, 77, 64, 0.8)", acc: "#b2dfdb", text: "#e0f2f1", sub: "#4db6ac" } },
    { id: "theme_ember", name: "Тлеющие угли", price: 169, pricePremium: 89, colors: { bg: "#1a0a0a", card: "rgba(61, 12, 12, 0.8)", acc: "#ff4d4d", text: "#ffebeb", sub: "#cc0000" } },
    { id: "theme_midnight", name: "Глубокая полночь", price: 169, pricePremium: 89, colors: { bg: "#010101", card: "rgba(20, 20, 20, 0.9)", acc: "#333", text: "#eee", sub: "#666" } },
    { id: "theme_aurora", name: "Северное сияние", price: 199, pricePremium: 99, colors: { bg: "#0b1026", card: "rgba(15, 32, 67, 0.7)", acc: "#48cae4", text: "#caf0f8", sub: "#0077b6" } },
    { id: "theme_gold", name: "Королевское золото", price: 299, pricePremium: 149, colors: { bg: "#1c1c1c", card: "rgba(40, 40, 40, 0.8)", acc: "#ffd700", text: "#fff", sub: "#daa520" } },
    { id: "theme_silver", name: "Холодное серебро", price: 199, pricePremium: 99, colors: { bg: "#2c3e50", card: "rgba(52, 73, 94, 0.8)", acc: "#bdc3c7", text: "#ecf0f1", sub: "#95a5a6" } },
    { id: "theme_sky", name: "Летнее небо", price: 129, pricePremium: 69, colors: { bg: "#87ceeb", card: "rgba(255, 255, 255, 0.6)", acc: "#007AFF", text: "#333", sub: "#5AC8FA" } },
    { id: "theme_storm", name: "Грозовой фронт", price: 149, pricePremium: 79, colors: { bg: "#2c3e50", card: "rgba(44, 62, 80, 0.8)", acc: "#34495e", text: "#bdc3c7", sub: "#7f8c8d" } },
    { id: "theme_volcano", name: "Извержение", price: 169, pricePremium: 89, colors: { bg: "#2d0b00", card: "rgba(87, 22, 0, 0.8)", acc: "#ff4500", text: "#fff2e6", sub: "#b33000" } },
    { id: "theme_pastel", name: "Зефир", price: 129, pricePremium: 69, colors: { bg: "#fefae0", card: "rgba(255, 255, 255, 0.9)", acc: "#dda15e", text: "#606c38", sub: "#bc6c25" } },
    { id: "theme_zen", name: "Каменный сад", price: 129, pricePremium: 69, colors: { bg: "#f5f5f5", card: "rgba(255, 255, 255, 0.8)", acc: "#9e9e9e", text: "#424242", sub: "#bdbdbd" } },
    { id: "theme_candy", name: "Сладкая вата", price: 129, pricePremium: 69, colors: { bg: "#ffdde1", card: "rgba(255, 255, 255, 0.7)", acc: "#ee9ca7", text: "#d63384", sub: "#ff80ab" } },
    { id: "theme_neon", name: "Неоновые огни", price: 199, pricePremium: 99, colors: { bg: "#000", card: "rgba(20, 20, 20, 0.8)", acc: "#39ff14", text: "#fff", sub: "#ccff00" } },
    { id: "theme_toxic", name: "Токсичная зона", price: 149, pricePremium: 79, colors: { bg: "#0a0f00", card: "rgba(26, 38, 0, 0.8)", acc: "#adff2f", text: "#ccff33", sub: "#669900" } },
    { id: "theme_royal", name: "Император", price: 299, pricePremium: 149, colors: { bg: "#2a0845", card: "rgba(100, 20, 160, 0.7)", acc: "#ffd700", text: "#fff", sub: "#eaafc8" } },
    { id: "theme_sakura", name: "Сакура", price: 149, pricePremium: 79, colors: { bg: "#2d142c", card: "rgba(81, 10, 50, 0.8)", acc: "#ee4540", text: "#fff", sub: "#c72c41" } },
    { id: "theme_space_v2", name: "Глубокий космос", price: 199, pricePremium: 99, colors: { bg: "#000428", card: "rgba(0, 78, 146, 0.7)", acc: "#004e92", text: "#dbeafe", sub: "#002e5d" } },
  ],
};
