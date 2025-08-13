
import React from "react";

const VOICES = [
  { id: "alloy", label: "Alloy" },
  { id: "ash", label: "Ash" },
  { id: "ballad", label: "Ballad" },
  { id: "coral", label: "Coral" },
  { id: "echo", label: "Echo" },
  { id: "sage", label: "Sage" },
  { id: "shimmer", label: "Shimmer" },
  { id: "verse", label: "Verse" },
];

export default function VoiceSelector({ selectedVoice = "ash", onVoiceChange }) {
  return (
    <div className="w-full max-w-md mx-auto rounded-2xl bg-white p-4 shadow-lg border border-slate-100">
      <div className="mb-3">
        <h3 className="text-slate-800 font-semibold">Voce di Franko</h3>
        <p className="text-slate-500 text-sm">
          Scegli la voce che preferisci per l'assistente.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {VOICES.map(v => {
          const active = v.id === selectedVoice;
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={active}
              onClick={() => onVoiceChange?.(v.id)}
              className={`px-3 py-2 rounded-lg text-sm font-medium border-2 transition-all duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-sky-500 ${
                active
                  ? "bg-slate-900 text-white border-slate-900 shadow-inner"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300"
              }`}
            >
              {v.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
