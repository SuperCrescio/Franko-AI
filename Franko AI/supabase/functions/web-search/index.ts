// supabase/functions/web-search/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { load } from "https://deno.land/x/cheerio@1.0.0-rc.12/mod.ts";

/* ----------------------------- CORS & Helpers ----------------------------- */
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function bad(message: string, status = 400) {
  return json({ error: message }, status);
}
async function readBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
function getApiKey(): string {
  const key = Deno.env.get("OPENAI_API_KEY")?.trim();
  if (!key) throw new Error("Missing OPENAI_API_KEY");
  return key;
}
function faviconFor(urlStr: string): string | null {
  try {
    const u = new URL(urlStr);
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=64`;
  } catch {
    return null;
  }
}
function stripHtml(html: string): string {
  const $ = load(html);
  $("script, style, noscript, iframe, header, footer, nav").remove();
  return $("body").text().replace(/\s\s+/g, " ").trim();
}

/* ----------------------- OpenAI Responses API client ---------------------- */
type ResponsesJSON = Record<string, unknown> & {
  output_text?: string;
  output_parsed?: unknown;
  output?: Array<
    | { type: "output_text"; text: string }
    | { type: "output_image"; image_base64: string }
    | Record<string, unknown>
  >;
};

async function callResponses(
  payload: Record<string, unknown>,
  models: string[] = ["gpt-5-mini", "gpt-5-nano", "gpt-4o-mini"],
): Promise<ResponsesJSON> {
  const key = getApiKey();
  let lastErr: unknown = null;

  for (const model of models) {
    const body = { ...payload, model };
    try {
      const r = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        // keep trying next model
        lastErr = new Error(`OpenAI ${model} ${r.status}: ${await r.text()}`);
        continue;
      }
      const data = (await r.json()) as ResponsesJSON;
      return data;
    } catch (e) {
      lastErr = e;
      // try next model
      continue;
    }
  }
  throw lastErr ?? new Error("OpenAI Responses request failed");
}

function extractStructuredOutput(res: ResponsesJSON): unknown {
  // Prefer structured outputs:
  if (res.output_parsed) return res.output_parsed;
  // Some builds put parsed inside output[0].parsed or similar; try to find it.
  if (Array.isArray(res.output)) {
    for (const item of res.output) {
      const anyItem = item as Record<string, unknown>;
      if (anyItem && typeof anyItem === "object") {
        if ("parsed" in anyItem) return (anyItem as any).parsed;
        if ("text" in anyItem && typeof anyItem.text === "string") {
          try {
            return JSON.parse(anyItem.text);
          } catch {
            /* ignore */
          }
        }
      }
    }
  }
  // Fallback to output_text as JSON
  if (typeof res.output_text === "string") {
    try {
      return JSON.parse(res.output_text);
    } catch {
      /* ignore */
    }
  }
  throw new Error("Structured output not found");
}

/* -------------------------------- Handlers -------------------------------- */

type SearchInput = { endpoint?: string; q?: string; cursor?: string | null };
type SearchResultItem = {
  title: string;
  url: string;
  snippet: string;
  site?: string;
  date?: string;
  phone?: string;
  map_url?: string;
  price?: string;
  rating?: number;
  favicon?: string | null;
};
type SearchOutput = {
  query: string;
  overview: string;
  results: SearchResultItem[];
  next_cursor?: string | null;
};

async function handleSearch(body: SearchInput) {
  const q = (body.q ?? "").toString().trim();
  const cursor = body.cursor ? String(body.cursor) : null;
  if (!q) return bad("Parametro 'q' mancante");

  // JSON schema per Structured Outputs (stabile per la UI a bolle)
  const schema = {
    name: "WebSearchResults",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        overview: { type: "string" },
        results: {
          type: "array",
          maxItems: 4,
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              title: { type: "string" },
              url: { type: "string" },
              snippet: { type: "string" },
              site: { type: "string" },
              date: { type: "string" },
              phone: { type: "string" },
              map_url: { type: "string" },
              price: { type: "string" },
              rating: { type: "number" },
            },
            required: ["title", "url", "snippet"],
          },
        },
        next_cursor: { type: ["string", "null"] },
      },
      required: ["overview", "results"],
    },
    strict: true,
  };

  // Istruzioni in ITA + tool web_search
  const sys =
    "Sei Franko. Parla SOLO in italiano. " +
    "Usa il tool 'web_search' per cercare sul web in base alla query, poi restituisci SOLO un JSON che rispetti lo schema richiesto. " +
    "Inserisci overview concisa e fino a 4 risultati di qualità. " +
    "Se possibile, includi data, telefono, map_url, price e rating quando pertinenti. " +
    "Se è presente un cursore, continua la ricerca dalla pagina successiva. " +
    "Non aggiungere testo fuori dal JSON.";

  // Prompt di input (inseriamo cursor come contesto)
  const input =
    cursor && cursor.length > 0
      ? `Query: ${q}\nCursor: ${cursor}\nEsegui la ricerca continuando dal cursore se supportato.`
      : `Query: ${q}\nEsegui la ricerca.`;

  const payload = {
    input,
    // abilita tool web_search
    tools: [{ type: "web_search" }],
    // structured outputs
    response_format: { type: "json_schema", json_schema: schema },
    // contesto e stile
    system: sys,
    temperature: 0.3,
  };

  const res = await callResponses(payload);
  let parsed = extractStructuredOutput(res) as {
    overview?: string;
    results?: Array<Omit<SearchResultItem, "favicon">>;
    next_cursor?: string | null;
  };

  const out: SearchOutput = {
    query: q,
    overview: parsed?.overview ?? "",
    results: (parsed?.results ?? []).slice(0, 4).map((r) => ({
      ...r,
      favicon: faviconFor(r.url),
    })),
    next_cursor:
      parsed && "next_cursor" in parsed ? (parsed.next_cursor ?? null) : null,
  };

  return json(out);
}

type DetailInput = { endpoint?: string; url?: string };
async function handleDetail(body: DetailInput) {
  const target = (body.url ?? "").toString().trim();
  if (!target) return bad("Parametro 'url' mancante");

  // Fetch HTML (public)
  let html = "";
  try {
    const r = await fetch(target, {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
          "(KHTML, like Gecko) Chrome/115 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      },
    });
    html = await r.text();
  } catch (e) {
    return bad(`Fetch della pagina fallito: ${String(e)}`, 502);
  }

  const $ = load(html);
  const title = $("title").first().text().trim() || target;
  const text = stripHtml(html).slice(0, 15000);

  // Riassunto in ITA con Responses (testo libero)
  const payload = {
    input:
      "Riassumi in ITALIANO il seguente contenuto web in 5-7 frasi chiare, " +
      "utile e conciso. Evita preamboli come 'questo articolo parla di'. " +
      "Testo:\n" +
      text,
    temperature: 0.5,
  };

  const res = await callResponses(payload, ["gpt-5-nano", "gpt-4o-mini"]);
  const summary =
    (res.output_text && String(res.output_text)) ||
    // fallback: se l'output è array con output_text
    (Array.isArray(res.output)
      ? res.output
        .map((i: any) => (i?.type === "output_text" ? i.text : ""))
        .join("\n")
      : "") ||
    "";

  return json({
    title,
    url: target,
    image: faviconFor(target),
    summary,
  });
}

/* --------------------------------- Server --------------------------------- */

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    // path dopo /functions/v1/web-search
    const path = url.pathname.replace(/^\/functions\/v1\/web-search/, "");

    // 1) Routing per chi chiama con path esplicito (/search | /detail)
    if (req.method === "POST" && path === "/search") {
      return await handleSearch(await readBody(req));
    }
    if (req.method === "POST" && path === "/detail") {
      return await handleDetail(await readBody(req));
    }

    // 2) Compatibilità con supabase.functions.invoke('web-search', { body: { endpoint } })
    if (req.method === "POST" && (path === "" || path === "/")) {
      const body = await readBody<{ endpoint?: string }>(req);
      const ep = (body.endpoint || "").toString();

      if (ep === "search") return await handleSearch(body as SearchInput);
      if (ep === "detail") return await handleDetail(body as DetailInput);

      return bad("Missing or invalid 'endpoint' (use 'search' or 'detail').", 400);
    }

    return bad("Not found", 404);
  } catch (e) {
    console.error("[web-search] error:", e);
    return bad(`Server error: ${String((e as any)?.message || e)}`, 500);
  }
});
