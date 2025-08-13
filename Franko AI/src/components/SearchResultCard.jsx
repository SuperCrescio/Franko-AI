// src/components/SearchResultCard.jsx
import React from "react";
import { motion } from "framer-motion";
import { Phone, MapPin, Globe, FileText, Star } from "lucide-react";

const ActionButton = ({ icon, label, onClick, href, className = "" }) => {
  const base =
    "inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2";
  const content = (
    <>
      {icon} <span>{label}</span>
    </>
  );

  if (href) {
    return (
      <motion.a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`${base} ${className}`}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        aria-label={label}
        title={label}
      >
        {content}
      </motion.a>
    );
  }

  return (
    <motion.button
      onClick={onClick}
      className={`${base} ${className}`}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      aria-label={label}
      title={label}
      type="button"
    >
      {content}
    </motion.button>
  );
};

function safeFavicon(item) {
  try {
    const host =
      item?.site ||
      (item?.url ? new URL(item.url).hostname : "example.com");
    return `https://www.google.com/s2/favicons?domain=${host}&sz=64`;
  } catch {
    return "/favicon.ico";
  }
}

export default function SearchResultCard({
  item,
  index = 0,
  onOpenDetail,
  onOpenUrl,
}) {
  const favicon = item?.favicon || safeFavicon(item);
  const site =
    item?.site ||
    (() => {
      try {
        return new URL(item?.url).hostname;
      } catch {
        return "";
      }
    })();

  return (
    <motion.div
      className="bg-white rounded-2xl shadow-lg border border-slate-100 p-4 flex flex-col gap-3"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.4) }}
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <img
          src={favicon}
          alt={site ? `Favicon ${site}` : "Favicon"}
          className="w-8 h-8 rounded-md object-contain bg-slate-100 mt-1"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = "/favicon.ico";
          }}
        />
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-500 mb-1 flex justify-between items-center gap-2">
            <span className="truncate" title={site}>
              {site}
            </span>
            {item?.date && (
              <span className="text-[11px] whitespace-nowrap">{item.date}</span>
            )}
          </div>
          <h3 className="font-semibold text-slate-800 leading-snug mb-1">
            {item?.title || "Senza titolo"}
          </h3>
          <p className="text-sm text-slate-600 line-clamp-3">
            {item?.snippet || ""}
          </p>
        </div>
      </div>

      {/* Meta (prezzo / rating) */}
      {(item?.price || typeof item?.rating === "number") && (
        <div className="flex items-center gap-4 text-sm text-slate-700 pt-2 border-t border-slate-100">
          {item?.price && <div className="font-semibold">{item.price}</div>}
          {typeof item?.rating === "number" && (
            <div className="flex items-center gap-1" title="Valutazione">
              <Star size={16} className="text-amber-400 fill-current" />
              <span>{item.rating.toFixed(1)}</span>
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 mt-1 flex-wrap">
        {/* Sito */}
        <ActionButton
          icon={<Globe size={16} />}
          label="Sito"
          className="bg-slate-800 text-white hover:bg-slate-900 focus:ring-slate-700"
          onClick={() => onOpenUrl?.(item.url, true)}
        />

        {/* Mappa */}
        {item?.map_url && (
          <ActionButton
            icon={<MapPin size={16} />}
            label="Mappa"
            className="bg-sky-600 text-white hover:bg-sky-700 focus:ring-sky-500"
            onClick={() => onOpenUrl?.(item.map_url, true)}
          />
        )}

        {/* Telefono */}
        {item?.phone && (
          <ActionButton
            icon={<Phone size={16} />}
            label="Chiama"
            className="bg-emerald-600 text-white hover:bg-emerald-700 focus:ring-emerald-500"
            href={`tel:${item.phone}`}
          />
        )}

        {/* Dettaglio (riassunto AI) */}
        <ActionButton
          icon={<FileText size={16} />}
          label="Dettaglio"
          className="bg-slate-100 text-slate-700 hover:bg-slate-200 focus:ring-slate-400"
          onClick={() => onOpenDetail?.(item)}
        />
      </div>
    </motion.div>
  );
}
