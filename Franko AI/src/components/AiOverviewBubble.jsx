import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

const AiOverviewBubble = ({ overview }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl p-6 shadow-lg text-white"
    >
      <div className="flex items-center gap-3 mb-3">
        <Sparkles className="w-6 h-6 text-yellow-300" />
        <h3 className="text-lg font-bold">Panoramica AI</h3>
      </div>
      <p className="text-white/90 text-sm leading-relaxed">{overview}</p>
    </motion.div>
  );
};

export default AiOverviewBubble;