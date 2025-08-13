import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Settings, Volume2, Globe, X } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import VoiceSelector from '@/components/VoiceSelector';
import WaveAnimation from '@/components/WaveAnimation';
import { useOpenAIRealtime } from '@/hooks/useOpenAIRealtime';
import WebSearchView from '@/components/WebSearchView';
const VoiceAssistant = () => {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState('ash');
  const [audioLevel, setAudioLevel] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [webOpen, setWebOpen] = useState(false);
  const [webData, setWebData] = useState(null);
  const longPressTimer = useRef(null);
  const lastTapTime = useRef(0);
  const hasMicPermission = useRef(false);
  const {
    toast
  } = useToast();
  const {
    connect,
    disconnect,
    changeVoice,
    say,
    prepareWebQuery,
    isConnected
  } = useOpenAIRealtime({
    onSpeakingStart: () => {
      setIsSpeaking(true);
      setIsListening(false);
    },
    onSpeakingEnd: () => {
      setIsSpeaking(false);
      if (connectionStatus === 'connected' && !webOpen) setIsListening(true);
    },
    onAudioLevel: setAudioLevel,
    onError: err => {
      setConnectionStatus('disconnected');
      setIsListening(false);
      setIsSpeaking(false);
      toast({
        title: "Errore di connessione",
        description: err.message || "Qualcosa è andato storto. Riprova.",
        variant: "destructive"
      });
    },
    onWebResults: data => {
      setWebData(data);
      if (!webOpen) setWebOpen(true);
    }
  });
  const requestMicrophonePermission = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });
      stream.getTracks().forEach(track => track.stop());
      hasMicPermission.current = true;
      return true;
    } catch (err) {
      toast({
        title: "Accesso al microfono negato",
        description: "Per favore, consenti l'accesso al microfono nelle impostazioni del browser per usare Franko.",
        variant: "destructive"
      });
      hasMicPermission.current = false;
      return false;
    }
  }, [toast]);
  const handleConnect = useCallback(async () => {
    if (connectionStatus === 'connecting' || connectionStatus === 'connected') return;
    if (!hasMicPermission.current) {
      const permissionGranted = await requestMicrophonePermission();
      if (!permissionGranted) {
        setConnectionStatus('disconnected');
        return;
      }
    }
    try {
      setConnectionStatus('connecting');
      await connect(selectedVoice);
      setConnectionStatus('connected');
      setIsListening(true);
      toast({
        title: "Franko è online! 🎙️",
        description: "Inizia a parlare per conversare con il tuo assistente vocale."
      });
    } catch {
      setConnectionStatus('disconnected');
    }
  }, [connectionStatus, requestMicrophonePermission, connect, selectedVoice, toast]);
  const handleDisconnect = useCallback(() => {
    disconnect();
    setConnectionStatus('disconnected');
    setIsListening(false);
    setIsSpeaking(false);
    setWebOpen(false);
    setWebData(null);
  }, [disconnect]);
  const handleVoiceChange = useCallback(async voice => {
    setSelectedVoice(voice);
    if (isConnected) {
      const success = await changeVoice(voice);
      if (success) {
        toast({
          title: "Voce cambiata",
          description: `Franko ora usa la voce ${voice}`
        });
      }
    }
  }, [isConnected, changeVoice, toast]);
  const handleBubblePress = useCallback(() => {
    const now = Date.now();
    if (now - lastTapTime.current < 300) {
      toast({
        title: "🚧 Funzione non implementata",
        description: "La ripetizione dell'ultima risposta non è ancora disponibile."
      });
      lastTapTime.current = 0;
      return;
    }
    lastTapTime.current = now;
    if (connectionStatus !== 'connected' && connectionStatus !== 'connecting') handleConnect();
  }, [connectionStatus, handleConnect, toast]);
  const handleLongPressStart = useCallback(() => {
    longPressTimer.current = setTimeout(() => {
      if (isConnected) {
        setIsMuted(prev => {
          const newMutedState = !prev;
          toast({
            title: newMutedState ? "🔇 Audio disattivato" : "🔊 Audio riattivato",
            description: newMutedState ? "Franko non può sentirti" : "Franko può sentire di nuovo"
          });
          return newMutedState;
        });
      }
    }, 500);
  }, [isConnected, toast]);
  const handleLongPressEnd = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);
  useEffect(() => {
    if (!isConnected) setIsMuted(false);
  }, [isConnected]);
  const getBubbleColor = () => {
    if (connectionStatus !== 'connected') return 'from-gray-400 to-gray-500';
    if (isSpeaking) return 'from-green-400 to-emerald-500';
    if (isListening) return 'from-blue-400 to-sky-500';
    return 'from-gray-400 to-gray-500';
  };
  const getStatusText = () => {
    const textClass = "text-slate-600";
    if (connectionStatus === 'connecting') return <span className={textClass}>Connessione...</span>;
    if (connectionStatus !== 'connected') return <span className={textClass}>Tocca per iniziare</span>;
    if (isMuted) return <span className="text-red-500">Muto</span>;
    if (isSpeaking) return <span className={textClass}>Franko sta parlando</span>;
    if (isListening) return <span className={textClass}>In ascolto...</span>;
    return <span className={textClass}>Pronto</span>;
  };
  const handleWebToggle = () => {
    if (!isConnected) return;
    if (webOpen) {
      setWebOpen(false);
      setWebData(null);
      setIsListening(true);
    } else {
      setWebOpen(true);
      setWebData(null);
      prepareWebQuery();
    }
  };
  return <>
      <div className="flex flex-col items-center justify-center min-h-screen w-full max-w-md mx-auto px-4">
        <motion.div className="relative mb-8" initial={{
        scale: 0
      }} animate={{
        scale: 1
      }} transition={{
        duration: 0.5,
        ease: "easeOut"
      }}>
          <motion.div className={`w-48 h-48 md:w-64 md:h-64 rounded-full bg-gradient-to-br ${getBubbleColor()} 
                       shadow-xl cursor-pointer select-none relative overflow-hidden
                       ${isConnected ? 'shadow-lg shadow-blue-500/20' : ''}`} whileHover={{
          scale: 1.05
        }} whileTap={{
          scale: 0.95
        }} onMouseDown={handleLongPressStart} onMouseUp={handleLongPressEnd} onTouchStart={handleLongPressStart} onTouchEnd={handleLongPressEnd} onClick={handleBubblePress} animate={{
          boxShadow: isSpeaking ? '0 0 40px rgba(34, 197, 94, 0.4)' : isListening ? '0 0 30px rgba(59, 130, 246, 0.3)' : '0 0 20px rgba(0, 0, 0, 0.1)'
        }}>
            <div className="absolute inset-0 flex items-center justify-center">
              <WaveAnimation isActive={isSpeaking} audioLevel={audioLevel} isListening={isListening} />
            </div>

            <div className="absolute inset-0 flex items-center justify-center">
              <AnimatePresence mode="wait">
                {!isConnected ? <motion.div key="mic" initial={{
                opacity: 0,
                scale: 0.5
              }} animate={{
                opacity: 1,
                scale: 1
              }} exit={{
                opacity: 0,
                scale: 0.5
              }} className="text-white">
                    <Mic size={48} />
                  </motion.div> : isMuted ? <motion.div key="muted" initial={{
                opacity: 0,
                scale: 0.5
              }} animate={{
                opacity: 1,
                scale: 1
              }} exit={{
                opacity: 0,
                scale: 0.5
              }} className="text-red-200">
                    <MicOff size={48} />
                  </motion.div> : isSpeaking ? <motion.div key="speaking" initial={{
                opacity: 0,
                scale: 0.5
              }} animate={{
                opacity: 1,
                scale: 1
              }} exit={{
                opacity: 0,
                scale: 0.5
              }} className="text-white">
                    <Volume2 size={48} />
                  </motion.div> : <motion.div key="listening" initial={{
                opacity: 0,
                scale: 0.5
              }} animate={{
                opacity: 1,
                scale: 1
              }} exit={{
                opacity: 0,
                scale: 0.5
              }} className="text-white">
                    <Mic size={48} />
                  </motion.div>}
              </AnimatePresence>
            </div>

            {connectionStatus === 'connecting' && <div className="absolute inset-0">
                <motion.div className="w-full h-full rounded-full border-4 border-white/30" animate={{
              rotate: 360
            }} transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: "linear"
            }} />
              </div>}
          </motion.div>
        </motion.div>

        <motion.div className="text-lg font-medium mb-6 text-center h-7" initial={{
        opacity: 0,
        y: 10
      }} animate={{
        opacity: 1,
        y: 0
      }}>
          <AnimatePresence mode="wait">
            <motion.div key={getStatusText().props.children} initial={{
            opacity: 0,
            y: 10
          }} animate={{
            opacity: 1,
            y: 0
          }} exit={{
            opacity: 0,
            y: -10
          }} transition={{
            duration: 0.2
          }}>
              {getStatusText()}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        <motion.div className="flex items-center gap-4" initial={{
        opacity: 0,
        y: 20
      }} animate={{
        opacity: 1,
        y: 0
      }} transition={{
        delay: 0.5
      }}>
          <motion.button className="p-3 rounded-full bg-white/50 backdrop-blur-sm text-slate-700 hover:bg-white/70 transition-colors shadow-md" whileHover={{
          scale: 1.1
        }} whileTap={{
          scale: 0.9
        }} onClick={() => setShowSettings(!showSettings)}>
            <Settings size={24} />
          </motion.button>

          {isConnected && <>
              <motion.button className="px-6 py-3 rounded-full bg-red-500/80 backdrop-blur-sm text-white hover:bg-red-500 transition-colors font-medium shadow-md" whileHover={{
            scale: 1.05
          }} whileTap={{
            scale: 0.95
          }} onClick={handleDisconnect} initial={{
            opacity: 0,
            scale: 0.8
          }} animate={{
            opacity: 1,
            scale: 1
          }}>
                Disconnetti
              </motion.button>

              <motion.button className="px-5 py-3 rounded-full bg-sky-600 text-white hover:bg-sky-700 transition-colors font-medium shadow-md flex items-center gap-2" whileHover={{
            scale: 1.05
          }} whileTap={{
            scale: 0.95
          }} onClick={handleWebToggle} initial={{
            opacity: 0,
            scale: 0.8
          }} animate={{
            opacity: 1,
            scale: 1
          }}>
                {webOpen ? <X size={18} /> : <Globe size={18} />}
                {webOpen ? "Esci da Web" : "Vai sul Web"}
              </motion.button>
            </>}
        </motion.div>

        <AnimatePresence>
          {showSettings && <motion.div className="mt-6 w-full" initial={{
          opacity: 0,
          height: 0
        }} animate={{
          opacity: 1,
          height: 'auto'
        }} exit={{
          opacity: 0,
          height: 0
        }} transition={{
          duration: 0.3
        }}>
              <VoiceSelector selectedVoice={selectedVoice} onVoiceChange={handleVoiceChange} />
            </motion.div>}
        </AnimatePresence>

        <motion.div className="mt-8 text-center text-slate-500 text-sm max-w-sm" initial={{
        opacity: 0
      }} animate={{
        opacity: 1
      }} transition={{
        delay: 0.7
      }}>
          <p className="mb-2">• Tocca per iniziare</p>
          <p className="mb-2"></p>
          <p>Ciao, io sono Franko!</p>
        </motion.div>
      </div>

      <WebSearchView open={webOpen} onClose={handleWebToggle} initialData={webData} onSpeak={say} onQuery={query => {
      // Questa funzione potrebbe essere usata per inviare una query testuale
      // al momento la logica è gestita vocalmente tramite il tool calling
    }} />
    </>;
};
export default VoiceAssistant;