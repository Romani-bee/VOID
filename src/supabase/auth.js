/**
 * Обёртка Supabase Auth в стиле Firebase Auth для постепенной замены.
 */
import { supabase } from "./config";
// #region agent log
try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'auth.js:module',message:'auth module load',data:{},timestamp:Date.now(),hypothesisId:'H4'})}).catch(()=>{}); } catch(_) {}
// #endregion

const SUPABASE_AUTH_ERRORS_RU = {
  "Invalid login credentials": "Неверный email или пароль",
  "Email not confirmed": "Подтвердите email — проверьте почту и перейдите по ссылке",
  "User already registered": "Этот email уже зарегистрирован",
  "Password should be at least 6 characters": "Пароль должен быть не менее 6 символов",
  "Signup requires a valid password": "Введите пароль",
  "Unable to validate email address: invalid format": "Некорректный формат email",
  "Forbidden": "Доступ запрещён",
  "New password should be different from the old password.": "Новый пароль должен отличаться от старого.",
  "email rate limit exceeded": "Слишком много попыток. Подождите несколько минут и попробуйте снова.",
  "Email rate limit exceeded": "Слишком много попыток. Подождите несколько минут и попробуйте снова.",
  "Signup rate limit exceeded": "Слишком много регистраций. Подождите несколько минут.",
  "For security purposes, you can only request this once every 60 seconds": "Запрос можно повторить не чаще раза в минуту.",
};

function authErrorToRussian(error) {
  const msg = (error?.message || "").trim();
  if (SUPABASE_AUTH_ERRORS_RU[msg]) return SUPABASE_AUTH_ERRORS_RU[msg];
  const lower = msg.toLowerCase();
  if (lower.includes("rate limit") || lower.includes("rate limit exceeded"))
    return "Слишком много попыток. Подождите несколько минут и попробуйте снова.";
  return msg || "Ошибка входа";
}

let _currentUser = null;
const listeners = [];

function emit() {
  const u = _currentUser;
  listeners.forEach((cb) => {
    try {
      cb(u);
    } catch (e) {
      console.warn("Auth listener error", e);
    }
  });
}

export function onAuthStateChanged(_authOrCb, cb) {
  const listener = typeof _authOrCb === "function" ? _authOrCb : cb;
  listeners.push(listener);
  try {
    listener(_currentUser);
  } catch (e) {
    console.warn("Auth initial listener error", e);
  }
  return () => {
    const i = listeners.indexOf(listener);
    if (i >= 0) listeners.splice(i, 1);
  };
}

export function getAuth() {
  return {
    get currentUser() {
      return _currentUser;
    },
  };
}

export const auth = getAuth();

function setUser(session) {
  if (session?.user) {
    _currentUser = {
      uid: session.user.id,
      email: session.user.email ?? undefined,
      ...session.user,
    };
  } else {
    _currentUser = null;
  }
  emit();
}

try {
  supabase.auth.onAuthStateChange((_event, session) => {
    // #region agent log
    try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'auth.js:onAuthStateChange',message:'onAuthStateChange fired',data:{event:_event,hasSession:!!session},timestamp:Date.now(),hypothesisId:'H4'})}).catch(()=>{}); } catch(_) {}
    // #endregion
    try {
      setUser(session);
    } catch (e) {
      console.warn("Auth state change error", e);
    }
  });
} catch (e) {
  console.warn("Supabase onAuthStateChange subscription failed", e);
}

try {
  supabase.auth.getSession().then((res) => {
    // #region agent log
    try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'auth.js:getSession.then',message:'getSession resolved',data:{hasSession:!!res?.data?.session},timestamp:Date.now(),hypothesisId:'H1'})}).catch(()=>{}); } catch(_) {}
    // #endregion
    try {
      const session = res?.data?.session;
      setUser(session);
    } catch (e) {
      console.warn("getSession parse error", e);
      setUser(null);
    }
  }).catch((err) => {
    // #region agent log
    try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'auth.js:getSession.catch',message:'getSession rejected',data:{msg:String(err?.message||err)},timestamp:Date.now(),hypothesisId:'H1'})}).catch(()=>{}); } catch(_) {}
    // #endregion
    setUser(null);
  });
} catch (e) {
  console.warn("Supabase getSession failed", e);
  setUser(null);
}

export async function signInWithEmailAndPassword(_auth, email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const err = new Error(authErrorToRussian(error));
    err.code = error.message;
    throw err;
  }
  if (data.user) {
    _currentUser = { uid: data.user.id, email: data.user.email ?? undefined, ...data.user };
    emit();
  }
  return { user: _currentUser };
}

export async function createUserWithEmailAndPassword(_auth, email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    const err = new Error(authErrorToRussian(error));
    err.code = error.message;
    throw err;
  }
  if (data.user) {
    _currentUser = { uid: data.user.id, email: data.user.email ?? undefined, ...data.user };
    emit();
  }
  return { user: _currentUser };
}

export async function signOut(_auth) {
  await supabase.auth.signOut();
  _currentUser = null;
  emit();
}

export async function sendPasswordResetEmail(_auth, email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: typeof window !== "undefined" ? window.location.origin + "/" : undefined,
  });
  if (error) throw new Error(authErrorToRussian(error));
}

export async function deleteUser(user) {
  const { error } = await supabase.rpc("delete_user", { user_id: user.uid }).catch(() => ({ error: { message: "RPC not found" } }));
  if (error) throw error;
  await supabase.auth.signOut();
  _currentUser = null;
  emit();
}

export function signInWithPopup(_auth, _provider) {
  return Promise.reject(new Error("Настройте Google OAuth в Supabase Dashboard → Authentication → Providers"));
}
export function signInWithRedirect(_auth, _provider) {
  return Promise.reject(new Error("Настройте OAuth в Supabase Dashboard"));
}
export function getRedirectResult(_auth) {
  return Promise.resolve({ user: null });
}
export class GoogleAuthProvider {
  setCustomParameters(_params) {}
}
