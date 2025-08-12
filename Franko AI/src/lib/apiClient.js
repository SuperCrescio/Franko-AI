// src/lib/apiClient.js
//
// Client per le Edge Functions Supabase di Franko.
// Richiede VITE_SUPABASE_URL configurata (es. https://<project>.supabase.co)

const ENV_URL =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_URL) ||
  (typeof window !== "undefined" && window.__SUPABASE_URL__) ||
  "";

if (!ENV_URL) {
  // Non blocchiamo l'app, ma avvisiamo: gli endpoint verranno falliti.
  // Imposta VITE_SUPABASE_URL nel tuo .env (client) o window.__SUPABASE_URL__ a runtime.
  console.warn("[apiClient] VITE_SUPABASE_URL mancante.");
}

const EDGE_BASE = (ENV_URL || "").replace(/\/+$/, "") + "/functions/v1";

async function http(path, { method = "GET", body, headers = {} } = {}) {
  const url = `${EDGE_BASE}${path}`;
  const init = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  };
  const res = await fetch(url, init);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // se non è JSON, restituiamo il testo grezzo
    data = text;
  }
  if (!res.ok) {
    const msg =
      (data && data.error) ||
      (typeof data === "string" ? data : "") ||
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

/* ===========================
 * Franko Computer Use
 * =========================== */

/**
 * Avvia una run "computer use".
 * @param {string} task - es: "Cerca batterie AA su Amazon e mettile nel carrello"
 * @param {object} context - opzionale, info aggiuntive
 * @returns {Promise<{run_id: string, stream_url: string}>}
 */
export async function startComputerRun(task, context = {}) {
  if (!task || typeof task !== "string") {
    throw new Error("Parametro 'task' mancante o non valido");
  }
  return http("/franko-computer/start", {
    method: "POST",
    body: { task, context },
  });
}

/**
 * Invia input alla run (conferma yes/no, OTP, testo libero).
 * @param {string} runId
 * @param {{ confirm?: "yes"|"no", code?: string, text?: string }} payload
 * @returns {Promise<{ok: boolean, stream_url?: string}>}
 */
export async function sendRunInput(runId, payload) {
  if (!runId) throw new Error("runId mancante");
  if (!payload || typeof payload !== "object") throw new Error("payload mancante");
  return http("/franko-computer/input", {
    method: "POST",
    body: { run_id: runId, ...payload },
  });
}

/**
 * Annulla una run attiva.
 * @param {string} runId
 * @returns {Promise<{ok: boolean}>}
 */
export async function cancelRun(runId) {
  if (!runId) throw new Error("runId mancante");
  return http("/franko-computer/cancel", {
    method: "POST",
    body: { run_id: runId },
  });
}

/* ===========================
 * Tool extra (Edge Functions)
 * =========================== */

/**
 * Meteo corrente con descrizione breve in IT.
 * Richiede la Edge Function: supabase/functions/get-weather
 * @param {{ location?: string }} args
 * @returns {Promise<{ weather: string }>}
 */
export async function getWeather(args = {}) {
  return http("/get-weather", { method: "POST", body: args });
}

/**
 * Ora corrente formattata (IT).
 * Edge: supabase/functions/get-time-date
 * @returns {Promise<{ time: string }>}
 */
export async function getTime() {
  return http("/get-time-date", { method: "POST", body: { type: "time" } });
}

/**
 * Data odierna formattata (IT).
 * Edge: supabase/functions/get-time-date
 * @returns {Promise<{ date: string }>}
 */
export async function getDate() {
  return http("/get-time-date", { method: "POST", body: { type: "date" } });
}

/**
 * Indirizzo IP pubblico (ed eventuale località).
 * Edge: supabase/functions/get-ip
 * @returns {Promise<{ ip: string, location?: string }>}
 */
export async function getIp() {
  return http("/get-ip", { method: "POST" });
}

/**
 * Google Calendar - crea evento.
 * Edge: supabase/functions/google-calendar
 * @param {{ title: string, start: string, end?: string, description?: string, timezone?: string, calendarId?: string }} args
 * @returns {Promise<{ success: boolean, eventId?: string, error?: string }>}
 */
export async function calendarCreateEvent(args) {
  return http("/google-calendar", {
    method: "POST",
    body: { action: "create_event", ...args },
  });
}

/**
 * Google Calendar - lista eventi per data o range.
 * @param {{ date?: string, from?: string, to?: string, calendarId?: string }} args
 * @returns {Promise<{ events: Array<{ id: string, title: string, start: string, end?: string }> }>}
 */
export async function calendarListEvents(args = {}) {
  return http("/google-calendar", {
    method: "POST",
    body: { action: "list_events", ...args },
  });
}

/* ===========================
 * Helper vari
 * =========================== */

/**
 * Restituisce la base URL delle Edge Functions (utile per debug).
 */
export function getEdgeBase() {
  return EDGE_BASE;
}
