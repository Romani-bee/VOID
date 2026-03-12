import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";

if (!url || !anonKey) {
  console.warn("Supabase: задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в .env");
}

let supabase;
try {
  supabase = createClient(url || "https://placeholder.supabase.co", anonKey || "placeholder-key");
} catch (e) {
  console.warn("Supabase createClient failed", e);
  supabase = createClient("https://placeholder.supabase.co", "placeholder-key");
}
export { supabase };
// #region agent log
try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'config.js:10',message:'config loaded',data:{hasUrl:!!url,hasKey:!!anonKey},timestamp:Date.now(),hypothesisId:'H4'})}).catch(()=>{}); } catch(_) {}
// #endregion
