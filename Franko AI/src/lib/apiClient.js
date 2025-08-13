// src/lib/apiClient.js
//
// Client centralizzato per chiamare le Edge Functions Supabase di Franko.
// Tutte le chiavi restano lato server; dal client usiamo solo supabase.functions.invoke.
//
// Dipendenze: '@/lib/customSupabaseClient' deve esportare { supabase }

import { supabase } from '@/lib/customSupabaseClient';

/* -------------------------------------------------------------------------- */
/* Utils comuni                                                                */
/* -------------------------------------------------------------------------- */

function normError(prefix, err) {
  const msg =
    (err && err.message) ||
    (typeof err === 'string' ? err : '') ||
    'Errore sconosciuto';
  return new Error(`${prefix}: ${msg}`);
}

async function invokeEdgeFunction(functionName, body) {
  try {
    const { data, error } = await supabase.functions.invoke(functionName, { body });
    if (error) throw normError(`Edge '${functionName}'`, error);

    // Alcune edge restituiscono { error: "..."} in data
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      throw normError(`Edge '${functionName}'`, { message: data.error });
    }
    return data;
  } catch (e) {
    // Rilanciamo un Error pulito per il livello superiore/UX
    throw normError(`Chiamata a '${functionName}' fallita`, e);
  }
}

/* -------------------------------------------------------------------------- */
/* WEB SEARCH (NUOVO)                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Esegue una ricerca web tramite la Edge `web-search`.
 * @param {string} q - query testuale utente
 * @param {string=} cursor - cursore per "Mostra altri risultati"
 * @returns {Promise<{ query: string, overview: string, results: Array, next_cursor?: string|null }>}
 */
export async function searchWeb(q, cursor) {
  if (!q || typeof q !== 'string') {
    throw new Error("Il parametro 'q' (query) è obbligatorio");
  }

  const payload = { endpoint: 'search', q, cursor: cursor ?? null };
  const data = await invokeEdgeFunction('web-search', payload);

  // Validazione minima per evitare rotture UI
  const out = {
    query: typeof data?.query === 'string' ? data.query : q,
    overview: typeof data?.overview === 'string' ? data.overview : '',
    results: Array.isArray(data?.results) ? data.results : [],
    next_cursor:
      data && 'next_cursor' in data
        ? data.next_cursor ?? null
        : null,
  };

  // Normalizza singole card (campi facoltativi ignorati se mancanti)
  out.results = out.results
    .filter(r => r && typeof r === 'object')
    .map(r => ({
      title: String(r.title ?? ''),
      url: String(r.url ?? ''),
      snippet: String(r.snippet ?? ''),
      site: r.site ? String(r.site) : undefined,
      date: r.date ? String(r.date) : undefined,
      phone: r.phone ? String(r.phone) : undefined,
      map_url: r.map_url ? String(r.map_url) : undefined,
      price: r.price ? String(r.price) : undefined,
      rating: typeof r.rating === 'number' ? r.rating : undefined,
      favicon: r.favicon ? String(r.favicon) : undefined,
    }))
    .filter(r => r.title && r.url && r.snippet); // campi minimi

  return out;
}

/**
 * Riassume una singola pagina web (titolo + sommario).
 * @param {string} url - URL pubblico
 * @returns {Promise<{ title: string, url: string, image?: string, summary: string }>}
 */
export async function webDetail(url) {
  if (!url || typeof url !== 'string') {
    throw new Error("Il parametro 'url' è obbligatorio");
  }
  const data = await invokeEdgeFunction('web-search', {
    endpoint: 'detail',
    url,
  });

  return {
    title: typeof data?.title === 'string' ? data.title : (new URL(url).hostname),
    url,
    image: typeof data?.image === 'string' ? data.image : undefined,
    summary: typeof data?.summary === 'string' ? data.summary : '',
  };
}

/* -------------------------------------------------------------------------- */
/* (Facoltativo) Funzioni legacy — lasciate per compatibilità progetto         */
/* -------------------------------------------------------------------------- */

/**
 * Avvia una (eventuale) run "computer use".
 * Mantenuta per compatibilità con codice esistente: se non usata, si può rimuovere.
 */
export async function startComputerRun(task, context = {}) {
  if (!task || typeof task !== 'string') throw new Error('Parametro "task" mancante');
  return invokeEdgeFunction('franko-computer', {
    endpoint: 'start',
    task,
    context,
  });
}

/**
 * Invia input a una run "computer use" (conferme, OTP, testo libero).
 */
export async function sendRunInput(runId, payload) {
  if (!runId) throw new Error('runId mancante');
  if (!payload || typeof payload !== 'object') throw new Error('payload mancante');
  return invokeEdgeFunction('franko-computer', {
    endpoint: 'input',
    run_id: runId,
    ...payload,
  });
}

/**
 * Annulla run "computer use".
 */
export async function cancelRun(runId) {
  if (!runId) throw new Error('runId mancante');
  return invokeEdgeFunction('franko-computer', {
    endpoint: 'cancel',
    run_id: runId,
  });
}

/* -------------------------------------------------------------------------- */
/* Tool extra (Edge Functions già nel progetto)                                */
/* -------------------------------------------------------------------------- */

export async function getWeather(args = {}) {
  return invokeEdgeFunction('get-weather', args);
}

export async function getTime() {
  return invokeEdgeFunction('get-time-date', { type: 'time' });
}

export async function getDate() {
  return invokeEdgeFunction('get-time-date', { type: 'date' });
}

export async function getIp() {
  return invokeEdgeFunction('get-ip', {});
}

export async function calendarCreateEvent(args) {
  return invokeEdgeFunction('google-calendar', { action: 'create_event', ...args });
}

export async function calendarListEvents(args = {}) {
  return invokeEdgeFunction('google-calendar', { action: 'list_events', ...args });
}
