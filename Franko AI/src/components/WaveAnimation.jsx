
import React, { useMemo } from 'react';
import { motion } from 'framer-motion';

const WaveAnimation = ({ isActive, audioLevel = 0, isListening = false }) => {
  const waveCount = 5;
  
  const waves = useMemo(() => {
    return Array.from({ length: waveCount }, (_, i) => ({
      id: i,
      delay: i * 0.1,
      baseHeight: 15 + (i * 6),
      frequency: 0.5 + (i * 0.2)
    }));
  }, [waveCount]);

  const getWaveHeight = (wave, time) => {
    if (!isActive && !isListening) return 2;
    
    if (isListening && !isActive) {
      return 2 + Math.sin(time * 0.5 + wave.delay) * 1;
    }
    
    const baseAmplitude = wave.baseHeight;
    const audioAmplitude = audioLevel * 40;
    const totalAmplitude = baseAmplitude + audioAmplitude;
    
    return totalAmplitude * Math.sin(time * wave.frequency + wave.delay);
  };

  return (
    <div className="flex items-center justify-center gap-1.5 h-full">
      {waves.map((wave) => (
        <motion.div
          key={wave.id}
          className={`w-1.5 rounded-full ${
            isActive 
              ? 'bg-white' 
              : isListening 
                ? 'bg-white/80' 
                : 'bg-white/50'
          }`}
          animate={{
            height: [
              getWaveHeight(wave, 0),
              getWaveHeight(wave, Math.PI),
              getWaveHeight(wave, Math.PI * 2)
            ]
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut",
            delay: wave.delay
          }}
          style={{
            minHeight: '2px'
          }}
        />
      ))}
    </div>
  );
};

export default WaveAnimation;
