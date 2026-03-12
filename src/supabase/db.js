/**
 * Обёртка Supabase в стиле Firestore для постепенной замены.
 * Маппинг: camelCase (приложение) <-> snake_case (PostgreSQL).
 */
import { supabase } from "./config";

function toSnakeKey(k) {
  return k
    .replace(/^([A-Z])/, (_, c) => c.toLowerCase())
    .replace(/([a-z])([A-Z]+)(?=[A-Z]|$)/g, (_, p, s) => p + "_" + s.toLowerCase())
    .replace(/([a-z])([A-Z])(?=[a-z])/g, (_, p, c) => p + "_" + c.toLowerCase());
}

const toSnake = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    out[toSnakeKey(k)] = v;
  }
  return out;
};

const toCamel = (o) => {
  if (!o) return null;
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    const ck = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[ck] = v;
  }
  return out;
};

// Timestamp-подобный объект для совместимости с .toDate()
function ts(val) {
  if (!val) return undefined;
  const d = typeof val === "string" ? new Date(val) : val;
  return { toDate: () => d };
}

function rowToDoc(row, idField = "id") {
  const c = toCamel(row);
  if (!c) return {};
  const id = row[idField] ?? row.id;
  if (id != null) c.id = id;
  const tsMap = { created_at: "createdAt", last_seen: "lastSeen", updated_at: "updatedAt" };
  for (const [sk, ck] of Object.entries(tsMap)) {
    const v = (row)[sk];
    if (v != null) (c)[ck] = ts(v);
  }
  return c;
}
const SERVER_TS = "[serverTimestamp]";
function docToRow(doc) {
  if (!doc || typeof doc !== "object") return {};
  const out = toSnake(doc);
  const iso = new Date().toISOString();
  for (const [k, v] of Object.entries(doc)) {
    if (v === SERVER_TS || (typeof v === "object" && v && "toDate" in (v))) {
      const sk = k.replace(/([A-Z])/g, "_$1").toLowerCase();
      (out)[sk] = typeof v === "object" && v && "toDate" in (v) ? v.toDate().toISOString() : iso;
    }
  }
  return out;
}

export const serverTimestamp = () => SERVER_TS;

export function collection(_db, table, ...sub) {
  const subcol = sub[0];
  if (table === "posts" && subcol) return { _table: "post_comments", _postId: subcol };
  return { _table: table, _postId: null };
}

export function doc(_db, table, id, ...sub) {
  if (sub.length) return { _table: sub[0] === "comments" ? "post_comments" : table, _id: id, _postId: table };
  return { _table: table, _id: id, _postId: null };
}

export function query(..._args) {
  return { _table: (_args[0])?._table, _postId: (_args[0])?._postId, _where: _args.slice(1) };
}

export function where(field, op, value) {
  return { field, op, value };
}

export function orderBy(field, direction) {
  return { _orderBy: field, _direction: direction === "desc" ? "desc" : "asc" };
}

export function limit(n) {
  return { _limit: n };
}

export function offset(n) {
  return { _offset: n };
}

const DELETE_FIELD = Symbol("deleteField");
export function deleteField() {
  return DELETE_FIELD;
}

function fieldToSnake(f) {
  return toSnakeKey(f);
}

export async function getDoc(ref) {
  if (!ref || typeof ref !== "object" || ref._table == null) {
    return { exists: () => false, data: () => null, id: ref?._id };
  }
  const idCol = ref._table === "typing" ? "chat_id" : "id";
  const { data, error } = await supabase.from(ref._table).select("*").eq(idCol, ref._id).single();
  if (error && error.code !== "PGRST116") throw error;
  const out = data ? rowToDoc(data) : null;
  if (out && ref._table === "typing") out.payload = (data)?.payload ?? {};
  if (out && ref._table === "users") out.uid = out.uid ?? out.id ?? ref._id;
  return { exists: () => !!data, data: () => out, id: ref._id };
}

export async function getDocs(ref) {
  if (!ref || typeof ref !== "object" || ref._table == null) {
    return { docs: [], empty: true };
  }
  let q = supabase.from(ref._table).select("*");
  const whereArr = ref._where;
  let rangeOffset = null;
  let rangeLimit = null;
  if (Array.isArray(whereArr)) {
    for (const w of whereArr) {
      if (!w || typeof w !== "object") continue;
      if ("field" in w && w.field !== undefined) {
        if (w.field === "participants" && w.op === "array-contains") q = q.contains("participants", [w.value]);
        else if (w.field === "memberIds" && w.op === "array-contains") q = q.contains("member_ids", [w.value]);
        else if (w.field === "subscriberIds" && w.op === "array-contains") q = q.contains("subscriber_ids", [w.value]);
        else if (w.field === "username" && w.op === "==") q = q.eq("username", w.value);
        else if (w.field === "chatId" && w.op === "==") q = q.eq("chat_id", w.value);
        else if (w.field === "userId" && w.op === "==") q = q.eq("user_id", w.value);
      }
      if ("_orderBy" in w && w._orderBy) {
        const col = fieldToSnake(w._orderBy);
        q = q.order(col, { ascending: w._direction !== "desc" });
      }
      if ("_limit" in w && typeof w._limit === "number") rangeLimit = w._limit;
      if ("_offset" in w && typeof w._offset === "number") rangeOffset = w._offset;
    }
  }
  if (ref._postId) q = q.eq("post_id", ref._postId);
  if (ref._table === "users" && rangeLimit == null) q = q.limit(500);
  if (ref._table === "messages") {
    if (!whereArr?.some((w) => w && "_orderBy" in w)) q = q.order("created_at", { ascending: true });
    if (rangeLimit == null) q = q.limit(1000);
  }
  if (rangeLimit != null) {
    if (rangeOffset != null && rangeOffset > 0) q = q.range(rangeOffset, rangeOffset + rangeLimit - 1);
    else q = q.limit(rangeLimit);
  }
  const { data, error } = await q;
  if (error) throw error;
  const table = ref._table;
  const idField = table === "app_developers" ? "uid" : "id";
  return {
    docs: (data || []).map((row) => ({
      id: row[idField] ?? row.id ?? row.uid,
      data: () => {
        const out = table === "app_developers" ? { uid: row.uid, id: row.uid } : rowToDoc(row);
        if (table === "users" && out) out.uid = out.uid ?? out.id ?? row.id;
        return out;
      },
      exists: () => true,
    })),
    empty: !data?.length,
  };
}

export async function setDoc(ref, data) {
  if (!ref || typeof ref !== "object" || ref._table == null) throw new Error("setDoc: invalid ref");
  if (ref._table === "typing") {
    const iso = new Date().toISOString();
    const payload = {};
    for (const [k, v] of Object.entries(data)) {
      payload[k] = v && typeof v === "object" && "toDate" in (v) ? v.toDate().toISOString() : (v === "[serverTimestamp]" || (v) === "[serverTimestamp]") ? iso : String(v);
    }
    const { data: cur } = await supabase.from("typing").select("payload").eq("chat_id", ref._id).single();
    const merged = { ...((cur?.payload) || {}), ...payload };
    const { error } = await supabase.from("typing").upsert({ chat_id: ref._id, payload: merged }, { onConflict: "chat_id" });
    if (error) throw error;
    return;
  }
  const row = docToRow({ ...data, id: ref._id });
  if (ref._table === "users") {
    delete row.uid;
    // Убираем undefined, чтобы не ломать запрос; массивы — только валидные
    for (const k of Object.keys(row)) {
      if ((row)[k] === undefined) delete (row)[k];
    }
    const arrCols = ["blocked", "pinned_chats", "following_ids", "follower_ids"];
    for (const col of arrCols) {
      const v = (row)[col];
      if (v !== undefined && !Array.isArray(v)) (row)[col] = [];
    }
  }
  if (row.created_at === "[serverTimestamp]") row.created_at = new Date().toISOString();
  if (row.last_seen === "[serverTimestamp]") row.last_seen = new Date().toISOString();
  const { error } = await supabase.from(ref._table).upsert(row, { onConflict: "id" });
  if (error) {
    const err = new Error(error.message || error.details || "Ошибка записи в БД");
    err.code = error.code;
    err.details = error.details;
    throw err;
  }
}

const ARRAY_FIELDS = { blocked: "blocked", pinnedChats: "pinned_chats", memberIds: "member_ids", subscriberIds: "subscriber_ids" };

function isDeleteField(v) {
  return typeof v === "symbol" && v.description === "deleteField";
}

export async function updateDoc(ref, updates) {
  if (!ref || typeof ref !== "object" || ref._table == null) throw new Error("updateDoc: invalid ref");
  const id = ref._id ?? ref._postId;
  const tbl = ref._table;
  if (updates.likes?.__inc != null || updates.likedBy?.__arrayUnion || updates.likedBy?.__arrayRemove) {
    return updateDocSpecial(ref, updates);
  }
  const commentsCountInc = updates.commentsCount?.__inc;
  if (tbl === "posts" && commentsCountInc != null) {
    const { data: cur } = await supabase.from("posts").select("comments_count").eq("id", id).single();
    const next = (cur?.comments_count ?? 0) + commentsCountInc;
    await supabase.from("posts").update({ comments_count: next }).eq("id", id);
    return;
  }
  // Dot-notation (e.g. reactions.uid) for JSONB columns
  const dotKeys = Object.keys(updates).filter((k) => k.includes("."));
  if (dotKeys.length > 0) {
    const [colName, ...keyParts] = dotKeys[0].split(".");
    const col = fieldToSnake(colName);
    const { data: cur } = await supabase.from(tbl).select(col).eq(tbl === "typing" ? "chat_id" : "id", id).single();
    let obj = cur?.[col] && typeof cur[col] === "object" ? { ...cur[col] } : {};
    for (const key of dotKeys) {
      const [, ...parts] = key.split(".");
      const subKey = parts.join(".");
      const val = updates[key];
      if (isDeleteField(val)) delete obj[subKey];
      else obj[subKey] = val;
    }
    const { error } = await supabase.from(tbl).update({ [col]: obj }).eq(tbl === "typing" ? "chat_id" : "id", id);
    if (error) throw error;
    return;
  }
  for (const [k, col] of Object.entries(ARRAY_FIELDS)) {
    const v = updates[k];
    if (v?.__arrayUnion || v?.__arrayRemove) {
      const { data: cur } = await supabase.from(tbl).select(col).eq("id", id).single();
      let arr = Array.isArray(cur?.[col]) ? cur[col] : [];
      if (v.__arrayUnion) arr = [...new Set([...arr, ...(v.__arrayUnion)])];
      if (v.__arrayRemove) arr = arr.filter((x) => !(v.__arrayRemove).includes(x));
      const rest = { ...updates }; delete rest[k];
      const row = docToRow(rest);
      row[col] = arr;
      const idCol = tbl === "typing" ? "chat_id" : "id";
      const { error } = await supabase.from(tbl).update(row).eq(idCol, id);
      if (error) throw error;
      return;
    }
  }
  const row = docToRow(updates);
  const idCol = tbl === "typing" ? "chat_id" : "id";
  const { error } = await supabase.from(tbl).update(row).eq(idCol, id);
  if (error) throw error;
}

export async function addDoc(ref, data) {
  if (!ref || typeof ref !== "object" || ref._table == null) throw new Error("addDoc: invalid ref");
  const row = docToRow(data);
  if (row.created_at === "[serverTimestamp]") row.created_at = new Date().toISOString();
  if (ref._postId) row.post_id = ref._postId;
  if (ref._table === "messages") {
    for (const k of Object.keys(row)) {
      if (row[k] === undefined) delete row[k];
    }
    if (!Array.isArray(row.participants)) row.participants = [];
  }
  const tbl = ref._table;
  const selectCol = tbl === "app_developers" ? "uid" : "id";
  const { data: inserted, error } = await supabase.from(tbl).insert(row).select(selectCol).single();
  if (error) {
    const err = new Error(error.message || error.details || "Ошибка записи");
    err.code = error.code;
    throw err;
  }
  return { id: inserted?.[selectCol] ?? inserted?.id };
}

export async function deleteDoc(ref) {
  if (!ref || typeof ref !== "object" || ref._table == null) throw new Error("deleteDoc: invalid ref");
  const idCol = ref._table === "typing" ? "chat_id" : ref._table === "app_developers" ? "uid" : "id";
  const { error } = await supabase.from(ref._table).delete().eq(idCol, ref._id);
  if (error) throw error;
}

export function increment(n) {
  return { __inc: n };
}
export function arrayUnion(...v) {
  return { __arrayUnion: v };
}
export function arrayRemove(...v) {
  return { __arrayRemove: v };
}

// Реализация updateDoc с increment/arrayUnion/arrayRemove (отдельный вызов для posts)
export async function updateDocSpecial(ref, updates) {
  if (!ref || typeof ref !== "object" || ref._table == null) throw new Error("updateDocSpecial: invalid ref");
  const inc = updates.likes;
  const arrU = updates.likedBy?.__arrayUnion;
  const arrR = updates.likedBy?.__arrayRemove;
  if (inc?.__inc != null || arrU || arrR) {
    const { data: cur } = await supabase.from(ref._table).select("likes, liked_by").eq("id", ref._id).single();
    let likes = (cur?.likes ?? 0) + (inc?.__inc ?? 0);
    let likedBy = (cur?.liked_by) ?? [];
    if (arrU) likedBy = [...new Set([...likedBy, ...(arrU)])];
    if (arrR) likedBy = likedBy.filter((x) => !(arrR).includes(x));
    await supabase.from(ref._table).update({ likes, liked_by: likedBy }).eq("id", ref._id);
    return;
  }
  const row = docToRow(updates);
  const { error } = await supabase.from(ref._table).update(row).eq("id", ref._id);
  if (error) throw error;
}

export function onSnapshot(ref, callback, _err) {
  if (!ref || typeof ref !== "object" || ref._table == null) return () => {};
  const table = ref._table;
  const isDoc = ref._id != null && !ref._where;
  if (isDoc) {
    const docRef = ref;
    const fetch = async () => {
      try {
        const snap = await getDoc(docRef);
        try {
          callback({ exists: snap.exists, data: snap.data });
        } catch (cbErr) {
          console.warn("onSnapshot doc callback error", cbErr);
          _err?.(cbErr);
        }
      } catch (e) {
        _err?.(e);
      }
    };
    fetch();
    const idCol = table === "typing" ? "chat_id" : "id";
    const channel = supabase.channel("doc-" + table + "-" + docRef._id).on(
      "postgres_changes",
      { event: "*", schema: "public", table, filter: `${idCol}=eq.${docRef._id}` },
      () => fetch()
    ).subscribe();
    return ()=> {
      void supabase.removeChannel(channel);
    };
  }
  const fetch = async () => {
    try {
      const snap = await getDocs(ref);
      const docs = Array.isArray(snap.docs) ? snap.docs : [];
      try {
        callback({ docs: docs.map((d) => ({ id: d.id, data: d.data })) });
      } catch (cbErr) {
        console.warn("onSnapshot collection callback error", cbErr);
        _err?.(cbErr);
      }
    } catch (e) {
      _err?.(e);
    }
  };
  fetch();
  const channel = supabase.channel("db-" + table + "-" + Math.random().toString(36).slice(2)).on(
    "postgres_changes",
    { event: "*", schema: "public", table: table === "post_comments" ? "post_comments" : table },
    () => fetch()
  ).subscribe();
  return ()=> {
    void supabase.removeChannel(channel);
  };
}

export function onSnapshotDoc(ref, callback) {
  if (!ref || typeof ref !== "object" || ref._table == null) return () => {};
  const fetch = async () => {
    try {
      const snap = await getDoc(ref);
      callback({ exists: snap.exists, data: snap.data });
    } catch (e) {
      console.warn("onSnapshotDoc fetch error", e);
    }
  };
  fetch();
  const channel = supabase.channel("doc-" + ref._table + "-" + ref._id).on(
    "postgres_changes",
    { event: "*", schema: "public", table: ref._table, filter: `id=eq.${ref._id}` },
    () => fetch()
  ).subscribe();
  return () => supabase.removeChannel(channel);
}

// Экспорт для совместимости: db как объект (не используется, только для вызовов collection(db, ...))
export const db = { _: "supabase" };
