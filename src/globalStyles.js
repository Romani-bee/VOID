export const GLOBAL_CSS = `
* { margin: 0; padding: 0; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body, #root { width: 100%; height: 100%; overflow: hidden; position: fixed; top: 0; left: 0; right: 0; bottom: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif; -webkit-font-smoothing: antialiased; }
input, textarea, button { font-family: inherit; }
input::placeholder, textarea::placeholder { color: rgba(110,110,115,.8); }
::-webkit-scrollbar { display: none; }
button, input, textarea, select, nav, header, main { transition: background-color 0.22s ease-out, color 0.22s ease-out, border-color 0.22s ease-out, box-shadow 0.22s ease-out, transform 0.18s ease-out; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes slideUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
@keyframes slideRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes heartPop { 0% { transform: scale(1); } 30% { transform: scale(1.3); } 100% { transform: scale(1); } }
@keyframes reactionPop { 0% { opacity: 0; transform: translateX(-50%) scale(0.8) translateY(10px); } 100% { opacity: 1; transform: translateX(-50%) scale(1) translateY(0); } }
@keyframes typing { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
@keyframes slideDown { from { opacity: 0; transform: translateY(-12px); } to { opacity: 1; transform: translateY(0); } }
@keyframes scaleIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
@keyframes folderSlide { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: translateX(0); } }
@keyframes drawerSlideIn { from { transform: translateX(-100%); } to { transform: translateX(0); } }
@keyframes backdropFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes drawerItemIn { from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: translateX(0); } }
.btn-tap { transition: opacity 0.22s cubic-bezier(.16,.84,.44,1), transform 0.18s cubic-bezier(.16,.84,.44,1), background-color 0.22s ease-out, box-shadow 0.22s ease-out; }
.btn-tap:active { opacity: 0.9; transform: scale(0.96); }
[data-animate] { animation: fadeIn 0.3s cubic-bezier(.16,.84,.44,1) forwards; }
[data-animate="slide"] { animation: slideUp 0.32s cubic-bezier(.16,.84,.44,1) forwards; }
[data-animate="scale"] { animation: scaleIn 0.28s cubic-bezier(.16,.84,.44,1) forwards; }
[data-animate="drawer"] { animation: drawerSlideIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
[data-drawer-backdrop] { animation: backdropFadeIn 0.28s ease-out forwards; }
[data-drawer-item] { animation: drawerItemIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards; animation-fill-mode: both; }
`;
