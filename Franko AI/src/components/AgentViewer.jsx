// src/components/AgentViewer.jsx
import React, { useEffect, useRef, useState, useCallback } from "react";
import { sendRunInput, cancelRun } from "@/lib/apiClient";

/**
 * AgentViewer
 * Props:
 *  - runId: string            // id della run
 *  - streamUrl: string        // URL SSE corrente (GET /stream?run_id=...)
 *  - onStreamUrl: fn(url)     // chiamato quando /input restituisce una nuova stream_url
 *  - onClose: fn()            // chiudi viewer
 */
export default function AgentViewer({ runId, streamUrl, onStreamUrl, onClose }) {
  const [connected, setConnected] = useState(false);
  const [lastError, setLastError] = useState("");
  const [imgSrc, setImgSrc] = useState(""); // frame live
  const [log, setLog] = useState([]);       // array di stringhe log
  const [pending, setPending] = useState(false);

  const evtSrcRef = useRef(null);
  const textRef = useRef(null);
  const codeRef = useRef(null);

  // Buffer per immagini delta (alcune varianti stream inviano chunk base64)
  const imageBufRef = useRef("");

  const appendLog = useCallback((line) => {
    setLog((prev) => {
      const next = [...prev, line];
      // limita lunghezza
      if (next.length > 300) next.shift();
      return next;
    });
  }, []);

  const closeEventSource = useCallback(() => {
    try {
      evtSrcRef.current?.close?.();
    } catch { }
    evtSrcRef.current = null;
  }, []);

  // Parsing robusto dei messaggi SSE di OpenAI Responses (Computer Use + Web Search)
  const handleEventData = useCallback((raw) => {
    if (!raw) return;

    if (raw === "[DONE]") {
      appendLog("✅ Sessione completata.");
      return;
    }

    let obj = null;
    try {
      obj = JSON.parse(raw);
    } catch {
      // Alcuni provider inviano keep-alive/righe non JSON
      return;
    }

    // 1) Errori
    if (obj.error || obj.type === "response.error") {
      const msg = obj.error?.message || obj.message || "Errore durante lo stream";
      setLastError(msg);
      appendLog(`❌ ${msg}`);
      return;
    }

    const t = obj.type || obj.event || "";

    // 2) Testo (delta / done)
    if (t.includes("output_text.delta")) {
      const delta = obj.delta || obj.text || "";
      if (delta) appendLog(`🗣️ ${delta}`);
    }
    if (t.includes("output_text.done") && obj.output_text) {
      appendLog(`🗣️ ${obj.output_text}`);
    }

    // 3) Log di azioni/tool (nome azione, URL, selettori, ecc.)
    if (t.includes("tool") || t.includes("step") || t.includes("computer")) {
      // Prova a estrarre un riassunto leggibile
      const summary =
        obj.name ||
        obj.action ||
        obj.status ||
        obj.message ||
        (obj.delta && typeof obj.delta === "string" ? obj.delta.slice(0, 200) : "");
      if (summary) appendLog(`⚙️ ${summary}`);
      // Mostra anche URL se presente
      if (obj.url) appendLog(`🌐 ${obj.url}`);
      if (obj.selector) appendLog(`🎯 selector: ${obj.selector}`);
    }

    // 4) Frame immagine (varianti comuni)
    //   - response.output_image.delta  -> chunk base64 (accumulo)
    //   - response.output_image.done   -> frame completo
    //   - oppure shape diretta: { image_base64: "...", mime?: "image/jpeg" }
    if (t.includes("output_image.delta") && obj.delta) {
      const chunk = obj.delta.image_base64 || obj.delta.image || obj.delta; // varianti
      if (typeof chunk === "string") {
        imageBufRef.current += chunk;
      }
    } else if (t.includes("output_image.done")) {
      if (imageBufRef.current.length > 0) {
        setImgSrc(`data:image/jpeg;base64,${imageBufRef.current}`);
        imageBufRef.current = "";
      }
    } else if (obj.image_base64 || obj.screenshot_base64 || obj.frame_b64) {
      const b64 =
        obj.image_base64 || obj.screenshot_base64 || obj.frame_b64 || "";
      if (b64) setImgSrc(`data:image/jpeg;base64,${b64}`);
    }

    // 5) Stato generico
    if (obj.status && typeof obj.status === "string") {
      appendLog(`📶 Stato: ${obj.status}`);
    }
  }, [appendLog]);

  // Connessione SSE
  useEffect(() => {
    if (!streamUrl) return;
    setLastError("");
    setConnected(false);
    imageBufRef.current = "";
    appendLog("▶️ Avvio sessione live…");

    // EventSource non supporta header custom — ma la nostra edge non richiede auth
    const es = new EventSource(streamUrl);
    evtSrcRef.current = es;

    es.onopen = () => {
      setConnected(true);
      appendLog("🟢 Connesso allo stream.");
    };

    es.onerror = (e) => {
      setConnected(false);
      setLastError("Errore di connessione allo stream.");
      appendLog("🔴 Errore stream (SSE).");
      // non chiudiamo, EventSource tenterà retry; ma se vuoi:
      // es.close();
    };

    es.onmessage = (ev) => {
      // L’API Responses invia molte linee: filtriamo le vuote
      if (!ev?.data || ev.data === ": keep-alive") return;
      handleEventData(ev.data);
    };

    return () => {
      closeEventSource();
    };
  }, [streamUrl, handleEventData, appendLog, closeEventSource]);

  // Invio input (text / confirm / code) → ricevo nuova stream_url e la propago
  const doSend = useCallback(
    async (payload) => {
      if (!runId) return;
      try {
        setPending(true);
        const res = await sendRunInput(runId, payload);
        if (res?.stream_url) {
          // chiudi stream corrente e apri il nuovo
          closeEventSource();
          onStreamUrl?.(res.stream_url);
          appendLog("🔁 Continuo con il nuovo step…");
        } else {
          appendLog("ℹ️ Input registrato.");
        }
      } catch (err) {
        setLastError(err?.message || "Errore invio input");
        appendLog(`❌ ${err?.message || "Errore invio input"}`);
      } finally {
        setPending(false);
      }
    },
    [runId, onStreamUrl, appendLog, closeEventSource]
  );

  const onConfirm = () => doSend({ confirm: "yes" });
  const onDeny = () => doSend({ confirm: "no" });

  const onSendCode = () => {
    const v = codeRef.current?.value?.trim();
    if (v) doSend({ code: v });
    codeRef.current.value = "";
  };
  const onSendText = () => {
    const v = textRef.current?.value?.trim();
    if (v) doSend({ text: v });
    textRef.current.value = "";
  };

  const onCancel = async () => {
    try {
      setPending(true);
      await cancelRun(runId);
      appendLog("⏹️ Run annullata dall’utente.");
      onClose?.();
    } catch (e) {
      setLastError(e?.message || "Errore annullamento");
      appendLog(`❌ ${e?.message || "Errore annullamento"}`);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${connected ? "bg-green-500" : "bg-red-500"}`} />
            <h2 className="font-semibold text-slate-800">
              Sessione web live
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {pending && <span className="text-xs text-slate-500">…</span>}
            <button
              className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
              onClick={onCancel}
            >
              Termina
            </button>
            <button
              className="px-3 py-1.5 rounded-md bg-slate-800 text-white hover:bg-slate-900"
              onClick={onClose}
            >
              Chiudi
            </button>
          </div>
        </div>

        {/* Body: viewport + side log */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-0">
          {/* Viewport */}
          <div className="md:col-span-2 bg-slate-950 flex items-center justify-center min-h-[320px] relative">
            {imgSrc ? (
              <img
                src={imgSrc}
                alt="Schermo remoto"
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="text-slate-300 text-sm p-6 text-center">
                In attesa di frame…<br />
                (Franko potrebbe essere in fase di ricerca o di avvio del browser.)
              </div>
            )}
            {/* badge stato */}
            <div className="absolute top-2 left-2 text-xs px-2 py-1 rounded bg-black/50 text-white">
              {connected ? "LIVE" : "CONNESSIONE…"}
            </div>
          </div>

          {/* Log */}
          <div className="md:border-l bg-white">
            <div className="px-3 py-2 border-b text-slate-600 text-sm">
              Attività
            </div>
            <div className="h-[280px] md:h-[400px] overflow-auto px-3 py-2 text-sm text-slate-700 space-y-1">
              {log.length === 0 ? (
                <div className="text-slate-400">Nessuna attività ancora.</div>
              ) : (
                log.map((l, i) => (
                  <div key={i} className="whitespace-pre-wrap">
                    {l}
                  </div>
                ))
              )}
            </div>

            {/* Controls */}
            <div className="border-t p-3 space-y-2">
              <div className="flex gap-2">
                <button
                  className="px-3 py-2 rounded-md bg-green-600 text-white hover:bg-green-700"
                  onClick={onConfirm}
                  disabled={pending}
                >
                  Conferma
                </button>
                <button
                  className="px-3 py-2 rounded-md bg-red-600 text-white hover:bg-red-700"
                  onClick={onDeny}
                  disabled={pending}
                >
                  Annulla
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  ref={codeRef}
                  type="text"
                  placeholder="Codice/OTP"
                  className="flex-1 px-3 py-2 rounded-md border"
                />
                <button
                  className="px-3 py-2 rounded-md bg-slate-100 hover:bg-slate-200"
                  onClick={onSendCode}
                  disabled={pending}
                >
                  Invia codice
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  ref={textRef}
                  type="text"
                  placeholder="Istruzione aggiuntiva…"
                  className="flex-1 px-3 py-2 rounded-md border"
                />
                <button
                  className="px-3 py-2 rounded-md bg-slate-100 hover:bg-slate-200"
                  onClick={onSendText}
                  disabled={pending}
                >
                  Invia
                </button>
              </div>

              {lastError && (
                <div className="text-xs text-red-600 pt-1">{lastError}</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
