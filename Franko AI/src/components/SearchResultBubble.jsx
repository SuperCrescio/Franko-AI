import React from 'react';
import { motion } from 'framer-motion';
import { Globe } from 'lucide-react';

const SearchResultBubble = ({ result, onOpenLink, index }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 * (index + 1) }}
      className="bg-white/90 backdrop-blur-md rounded-2xl p-4 shadow-md border border-slate-200/80 transition-transform hover:scale-[1.02]"
      onClick={() => onOpenLink(result.link)}
    >
      <div className="flex items-start gap-4">
        {result.logoUrl ? (
          <img 
            src={result.logoUrl}
            alt={`Logo per ${result.title}`}
            className="w-10 h-10 rounded-full bg-slate-200"
           src="https://images.unsplash.com/photo-1513600684907-999315c1b06b" />
        ) : (
          <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center">
            <Globe className="w-5 h-5 text-slate-400" />
          </div>
        )}
        <div className="flex-1">
          <h4 className="font-semibold text-slate-800 text-sm leading-tight hover:underline cursor-pointer">
            {result.title}
          </h4>
          <p className="text-xs text-slate-500 mt-1">{new URL(result.link).hostname}</p>
        </div>
      </div>
      <p className="text-sm text-slate-600 mt-3 leading-relaxed">{result.description}</p>
      {result.date && <p className="text-xs text-slate-400 mt-3 text-right">{result.date}</p>}
    </motion.div>
  );
};

export default SearchResultBubble;