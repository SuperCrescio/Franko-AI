
import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

const VoiceSelector = ({ selectedVoice, onVoiceChange, disabled = false }) => {
  const voices = [
    { id: 'ash', name: 'Ash', description: 'Voce naturale' },
    { id: 'alloy', name: 'Alloy', description: 'Tono professionale' },
    { id: 'verse', name: 'Verse', description: 'Voce espressiva' },
    { id: 'shimmer', name: 'Shimmer', description: 'Tono brillante' },
    { id: 'coral', name: 'Coral', description: 'Voce calda' },
    { id: 'sage', name: 'Sage', description: 'Tono saggio' },
    { id: 'ballad', name: 'Ballad', description: 'Voce melodica' },
    { id: 'echo', name: 'Echo', description: 'Tono risonante' }
  ];

  return (
    <div className="bg-white/30 backdrop-blur-sm rounded-2xl p-4 shadow-lg">
      <h3 className="text-slate-800 font-semibold mb-4 text-center">Seleziona Voce</h3>
      
      <div className="grid grid-cols-2 gap-2">
        {voices.map((voice) => (
          <motion.button
            key={voice.id}
            className={`p-3 rounded-xl text-left transition-all relative ${
              selectedVoice === voice.id
                ? 'bg-blue-500/80 border border-blue-400/50 text-white'
                : 'bg-white/40 hover:bg-white/60 text-slate-700'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            whileHover={!disabled ? { scale: 1.02 } : {}}
            whileTap={!disabled ? { scale: 0.98 } : {}}
            onClick={() => !disabled && onVoiceChange(voice.id)}
            disabled={disabled}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="font-medium text-sm">{voice.name}</p>
                <p className={`${selectedVoice === voice.id ? 'text-white/80' : 'text-slate-600'} text-xs mt-1`}>{voice.description}</p>
              </div>
              
              {selectedVoice === voice.id && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="text-white ml-2"
                >
                  <Check size={16} />
                </motion.div>
              )}
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export default VoiceSelector;
