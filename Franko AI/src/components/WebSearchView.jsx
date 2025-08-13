// src/components/WebSearchView.jsx
import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Send, Loader2, ArrowLeft } from "lucide-react";
import SearchResultCard from "./SearchResultCard";
import InlineWebViewer from "./InlineWebViewer";
import { searchWeb, webDetail } from "@/lib/apiClient";
import { useToast } from "@/components/ui/use-toast";

const AiOverviewBubble = ({ overview, onSpeak }) => (
  <motion.div
    className="bg-gradient-to-r from-sky-500 to-indigo-600 rounded-2xl shadow-lg p-4 text-white"
    initial={{ opacity: 0, y: -12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.35 }}
  >
    <div className="text-[10px] uppercase tracking-widest font-semibold mb-1 opacity-80">
      AI Overview
    </div>
    <p className="leading-relaxed">{overview}</p>
    <button
      onClick={() => onSpeak?.(overview)}
      className="mt-2 text-xs font-semibold underline underline-offset-4 opacity-90 hover:opacity-100"
    >
      Leggi ad alta voce
    </button>
  </motion.div>
);

const DetailView = ({ detail, onBack, onOpenUrl }) => (
  <motion.div
    className="bg-white rounded-2xl shadow-xl p-4"
    initial={{ opacity: 0, scale: 0.98 }}
    animate={{ opacity: 1, scale: 1 }}
  >
    <button
      onClick={onBack}
      className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-3"
    >
      <ArrowLeft size={16} /> Torna ai risultati
    </button>

    <div className="flex items-start gap-4">
      <img
        src={detail.image || "/favicon.ico"}
        className="w-12 h-12 rounded-lg object-contain bg-slate-100"
        alt="favicon"
      />
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-slate-800 text-lg break-words">
          {detail.title}
        </h3>
        <a
          href={detail.url}
          onClick={(e) => {
            e.preventDefault();
            onOpenUrl(detail.url, true);
          }}
          className="text-sm text-sky-600 hover:underline break-all"
        >
          {detail.url}
        </a>

        <p className="mt-3 text-slate-700 leading-relaxed whitespace-pre-wrap">
          {detail.summary}
        </p>
      </div>
    </div>
  </motion.div>
);

/**
 * WebSearchView
 * Props:
 *  - open: boolean
 *  - onClose: fn()
 *  - initialData: { query, overview, results[], next_cursor } | null
 *  - onSpeak: fn(text) -> fa parlare Franko (non tronchiamo conversazione)
 */
export default function WebSearchView({
  open,
  onClose,
  initialData,
  onSpeak,
}) {
  const { toast } = useToast();

  const [data, setData] = useState(initialData || null);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const [inlineUrl, setInlineUrl] = useState(null);
  const [query, setQuery] = useState(initialData?.query || "");

  // Sync quando arriva una nuova ricerca dal livello superiore
  useEffect(() => {
    setData(initialData || null);
    setDetail(null);
    setQuery(initialData?.query || "");
    // Legge overview (non tronca frase corrente: è l’utente ad aver attivato web)
    if (initialData?.overview) {
      onSpeak?.(initialData.overview);
    }
  }, [initialData, onSpeak]);

  const handleSearch = useCallback(
    async (q, cursor) => {
      if (!q) return;
      setLoading(true);
      setDetail(null);
      try {
        const res = await searchWeb(q, cursor);
        setData((prev) => {
          // append se paginazione; reset se nuova query
          const merged = cursor
            ? {
                ...res,
                results: [...(prev?.results || []), ...(res?.results || [])],
              }
            : res;
          return merged;
        });
        // Solo per ricerche “nuove” leggiamo la overview
        if (!cursor && res?.overview) {
          onSpeak?.(res.overview);
        }
      } catch (e) {
        toast({
          title: "Errore di ricerca",
          description: e.message,
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    },
    [toast, onSpeak]
  );

  const onSubmit = (e) => {
    e.preventDefault();
    handleSearch(query);
  };

  const openDetail = useCallback(
    async (item) => {
      setLoading(true);
      try {
        const d = await webDetail(item.url);
        const enriched = { ...d, url: item.url };
        setDetail(enriched);
        onSpeak?.(`Ecco un riassunto di ${item.title}. ${d.summary}`);
      } catch (e) {
        toast({
          title: "Errore nel dettaglio",
          description: e.message,
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    },
    [toast, onSpeak]
  );

  const handleOpenUrl = (url, external) => {
    if (external) {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      setInlineUrl(url);
    }
  };

  if (!open) return null;

  return (
    <>
      <AnimatePresence>
        <motion.div
          className="fixed inset-0 z-50 bg-slate-100/80 backdrop-blur-lg overflow-y-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* Pulsante “Esci da Web” fisso */}
          <div className="fixed top-4 right-4 z-10">
            <button
              className="px-4 py-2 rounded-full bg-slate-800 text-white hover:bg-slate-900 shadow-lg"
              onClick={onClose}
            >
              Esci da Web
            </button>
          </div>

          <div className="max-w-4xl mx-auto pt-24 pb-16 px-4 space-y-6">
            {/* Input di ricerca */}
            <form onSubmit={onSubmit} className="relative">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Fai una domanda o cerca sul web…"
                className="w-full pl-4 pr-12 py-3 rounded-full border-2 border-slate-300 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none shadow-md"
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-sky-600 text-white hover:bg-sky-700"
                disabled={loading}
                aria-label="Cerca"
                title="Cerca"
              >
                {loading ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
              </button>
            </form>

            {/* Stato iniziale */}
            {loading && !data && (
              <div className="text-center text-slate-600">Sto cercando…</div>
            )}

            {/* Vista Dettaglio o Lista Risultati */}
            {detail ? (
              <DetailView
                detail={detail}
                onBack={() => setDetail(null)}
                onOpenUrl={handleOpenUrl}
              />
            ) : (
              <>
                {data?.overview && (
                  <AiOverviewBubble overview={data.overview} onSpeak={onSpeak} />
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(data?.results || []).map((r, i) => (
                    <SearchResultCard
                      key={(r.url || "") + i}
                      item={r}
                      index={i}
                      onOpenDetail={openDetail}
                      onOpenUrl={handleOpenUrl}
                    />
                  ))}
                </div>

                {data?.next_cursor && (
                  <div className="flex items-center justify-center">
                    <button
                      className="px-4 py-2 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 disabled:opacity-50 shadow-sm"
                      onClick={() => handleSearch(data.query, data.next_cursor)}
                      disabled={loading}
                    >
                      {loading ? "Caricamento…" : "Mostra altri risultati"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Viewer inline (opzionale) */}
      <InlineWebViewer
        url={inlineUrl}
        onClose={() => setInlineUrl(null)}
        onSpeak={onSpeak}
      />
    </>
  );
}
