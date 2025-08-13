
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ExternalLink } from 'lucide-react';

export default function InlineWebViewer({ url, onClose, onSpeak }) {
  const handleOpenExternal = () => {
    window.open(url, '_blank', 'noopener,noreferrer');
    onSpeak("Ho aperto la pagina in una nuova scheda. Quando hai finito, dimmelo pure.");
    onClose();
  };

  return (
    <AnimatePresence>
      {url && (
        <motion.div
          className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="flex-shrink-0 p-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
              <div className="text-sm text-slate-600 truncate pr-4">{url}</div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenExternal}
                  className="p-2 rounded-full hover:bg-slate-200 text-slate-600"
                  title="Apri in una nuova scheda"
                >
                  <ExternalLink size={18} />
                </button>
                <button
                  onClick={onClose}
                  className="p-2 rounded-full hover:bg-slate-200 text-slate-600"
                  title="Chiudi"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-grow bg-slate-50">
              <iframe
                src={url}
                title="Contenuto Web"
                className="w-full h-full border-none"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                onError={() => {
                  onSpeak("Non riesco a caricare questa pagina qui. Te la apro in una nuova scheda.");
                  handleOpenExternal();
                }}
              />
            </div>
            <div className="flex-shrink-0 p-3 bg-slate-100 border-t border-slate-200 text-center">
              <button
                onClick={() => {
                  onSpeak("Perfetto, torniamo a noi.");
                  onClose();
                }}
                className="px-4 py-2 bg-sky-600 text-white rounded-full font-medium hover:bg-sky-700"
              >
                Ho finito, torna a Franko
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
