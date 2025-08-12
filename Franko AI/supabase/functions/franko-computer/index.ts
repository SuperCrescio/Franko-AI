// supabase/functions/franko-computer/index.ts
// Franko — Handless Web + Computer Use (Responses API) — Model: gpt-5-nano
// Rotte:
//  POST /start   { task: string, context?: object } -> { run_id, stream_url }
//  GET  /stream?run_id=...&step?=N                 -> SSE eventi (frame + log)
//  POST /input   { run_id, text?|code?|confirm? }  -> { ok, stream_url (nuovo step) }
//  POST /cancel  { run_id }                         -> { ok }

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

// ---------- Config / util ----------
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY")?.trim();
const OPENAI_BASE = "https://api.openai.com/v1/responses";
// Headers beta per tool integrati (web_search, computer_use)
const OPENAI_BETA = "assistants=v2, computer-use=v1";

type FollowUp =
  | { kind: "text"; value: string }
  | { kind: "confirm"; value: "yes" | "no" }
  | { kind: "code"; value: string };

type Run = {
  id: string;
  task: string;
  context?: Record<string, unknown>;
  createdAt: number;
  step: number; // parte da 0; ogni /input crea step+1
  history: FollowUp[]; // input utente (yes/no, OTP, prompt extra)
  aborted?: boolean;
};

// In-memory store (vive finché l’istanza è attiva)
const RUNS = new Map<string, Run>();

function j(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}
function bad(msg: string, status = 400) {
  return j({ error: msg }, status);
}

function sysPrompt(): string {
  return [
    "Sei Franko. Parla in italiano, tono amichevole e pratico.",
    "Usa `web_search` per trovare informazioni/prodotti/ristoranti.",
    "Poi usa `computer` per AGIRE sul web: naviga, clicca, scrivi, scorri.",
    "Chiedi sempre conferma PRIMA di acquisti o prenotazioni.",
    "Se vedi login/2FA/CAPTCHA: spiega e chiedi all'utente il codice o l'intervento.",
    "Mentre agisci, descrivi brevemente cosa stai facendo.",
    "Quando hai completato, fai un riepilogo e proponi il prossimo passo.",
  ].join(" ");
}

function buildInputForStep(run: Run): string {
  // Costruisce un input testuale che include compito, contesto e follow-up raccolti
  const ctx = run.context ? `\nContesto: ${JSON.stringify(run.context)}` : "";
  const fu =
    run.history.length > 0
      ? "\n\nAggiornamenti utente:\n" +
        run.history
          .map((e, i) => {
            if (e.kind === "text") return `- [${i + 1}] ${e.value}`;
            if (e.kind === "confirm")
              return `- [${i + 1}] Conferma: ${e.value === "yes" ? "SI" : "NO"}`;
            return `- [${i + 1}] Codice/OTP: ${e.value}`;
          })
          .join("\n")
      : "";
  const guide =
    "\n\nIstruzioni operative:\n" +
    "- Se devi procedere con pagamento/prenotazione, chiedi prima conferma.\n" +
    "- Se serve OTP, attendi il codice dall'utente.\n" +
    "- Evita azioni distruttive senza permesso esplicito.\n";

  return `Compito: ${run.task}${ctx}${fu}${guide}`;
}

async function openaiStream(run: Run): Promise<ReadableStream<Uint8Array>> {
  // Crea una nuova risposta stream (uno "step") con tools abilitati
  const body = {
    model: "gpt-5-nano", // richiesto
    input: buildInputForStep(run),
    instructions: sysPrompt(),
    tools: [{ type: "web_search" }, { type: "computer" }],
    stream: true,
  };

  const r = await fetch(OPENAI_BASE, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
      "OpenAI-Beta": OPENAI_BETA,
    },
    body: JSON.stringify(body),
  });

  if (!r.ok || !r.body) {
    const text = await r.text().catch(() => "");
    throw new Error(`OpenAI error ${r.status}: ${text}`);
  }
  return r.body;
}

// ---------- HTTP handler ----------
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!OPENAI_API_KEY) return bad("OPENAI_API_KEY non configurata", 500);

  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "");

    // POST /start  { task, context? }
    if (req.method === "POST" && path.endsWith("/start")) {
      const { task, context } = await req.json().catch(() => ({}));
      if (!task || typeof task !== "string")
        return bad("Parametro 'task' mancante");

      const run_id = crypto.randomUUID();
      const run: Run = {
        id: run_id,
        task,
        context,
        createdAt: Date.now(),
        step: 0,
        history: [],
      };
      RUNS.set(run_id, run);

      const stream_url = `${url.origin}${url.pathname.replace(
        /\/start$/,
        "/stream",
      )}?run_id=${run_id}`;
      return j({ run_id, stream_url });
    }

    // GET /stream?run_id=...&step?=N
    if (req.method === "GET" && path.endsWith("/stream")) {
      const run_id = url.searchParams.get("run_id") ?? "";
      const stepParam = url.searchParams.get("step");
      const run = RUNS.get(run_id);
      if (!run) return bad("run_id non valido", 404);

      const step =
        stepParam !== null ? parseInt(stepParam || "0", 10) : run.step;

      // Avvia lo stream per lo step richiesto
      const stream = await openaiStream(run);

      // Proxy SSE (byte-for-byte) verso il client
      const proxied = new ReadableStream<Uint8Array>({
        start(controller) {
          const reader = stream.getReader();
          const pump = () =>
            reader.read().then(({ done, value }) => {
              if (done) {
                controller.close();
                return;
              }
              controller.enqueue(value!);
              return pump();
            }).catch((e) => {
              console.error("SSE proxy error:", e);
              controller.error(e);
            });
          pump();
        },
      });

      return new Response(proxied, {
        headers: {
          ...CORS,
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "Connection": "keep-alive",
          "X-Accel-Buffering": "no",
          // Nota: non settiamo Transfer-Encoding; Deno gestisce lo stream
        },
      });
    }

    // POST /input { run_id, text? | code? | confirm? }
    if (req.method === "POST" && path.endsWith("/input")) {
      const { run_id, text, code, confirm } = await req.json().catch(() => ({}));
      const run = RUNS.get(run_id);
      if (!run) return bad("run_id non valido", 404);

      let fu: FollowUp | null = null;
      if (typeof text === "string" && text.trim()) {
        fu = { kind: "text", value: text.trim() };
      } else if (typeof code === "string" && code.trim()) {
        fu = { kind: "code", value: code.trim() };
      } else if (confirm === "yes" || confirm === "no") {
        fu = { kind: "confirm", value: confirm };
      }
      if (!fu) return bad("Nessun input valido (text/code/confirm)");

      run.history.push(fu);
      run.step += 1; // nuovo step

      const stream_url = new URL(
        `${req.url.split("?")[0].replace(/\/input$/, "/stream")}`,
      );
      stream_url.searchParams.set("run_id", run_id);
      stream_url.searchParams.set("step", String(run.step));

      return j({ ok: true, stream_url: stream_url.toString() });
    }

    // POST /cancel { run_id }
    if (req.method === "POST" && path.endsWith("/cancel")) {
      const { run_id } = await req.json().catch(() => ({}));
      const run = RUNS.get(run_id);
      if (run) run.aborted = true;
      RUNS.delete(run_id);
      return j({ ok: true });
    }

    return bad("Route non trovata", 404);
  } catch (err) {
    console.error("franko-computer error:", err);
    return bad(err?.message || "Errore interno", 500);
  }
});
