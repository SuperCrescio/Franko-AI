// src/hooks/useOpenAIRealtime.js
import { useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { searchWeb } from '@/lib/apiClient';

export const useOpenAIRealtime = ({
  onSpeakingStart,
  onSpeakingEnd,
  onAudioLevel,
  onError,
  onWebResults, // riceve {overview, results[], next_cursor, query} per la Web UI
}) => {
  const [isConnected, setIsConnected] = useState(false);

  const peerConnection = useRef(null);
  const audioContext = useRef(null);
  const mediaStream = useRef(null);
  const dataChannel = useRef(null);
  const remoteAudioElement = useRef(null);
  const analyserNode = useRef(null);
  const rafRef = useRef(null);

  const fnArgBuffers = useRef({});      // accumula delta JSON args dei tool
  const currentVoice = useRef('ash');
  const modelRef = useRef('gpt-4o-realtime-preview'); // default sicuro

  /* ------------------------------ Helpers --------------------------------- */

  const getEphemeralToken = async (model) => {
    try {
      const { data, error } = await supabase.functions.invoke('openai-token', {
        body: { model },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const token = String(data?.client_secret || '').trim();
      if (!token || !token.startsWith('ek_')) {
        throw new Error('Token effimero non valido (ek_…).');
      }
      return token;
    } catch (e) {
      throw new Error(`Impossibile ottenere il token effimero: ${e.message || e}`);
    }
  };

  const stopAnalyser = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    analyserNode.current = null;
  };

  const say = useCallback((text) => {
    if (!text) return;
    const dc = dataChannel.current;
    if (dc && dc.readyState === 'open') {
      dc.send(JSON.stringify({
        type: 'response.create',
        response: { modalities: ['audio'], instructions: text },
      }));
    }
  }, []);

  // Booster per “modalità Web”: evita spiegoni e forza la chiamata tool
  const WEB_SEARCH_BOOSTER =
    "Quando l'utente ti dice cosa cercare, NON spiegare come fare: " +
    "chiama SUBITO il tool `web_search` con un campo `query` chiaro. " +
    "Dopo la ricerca, riassumi in poche frasi.";

  const configureSession = (voice, boosterText = '') => {
    const dc = dataChannel.current;
    if (dc && dc.readyState === 'open') {
      const instructions =
        "Sei Franko. Parla SOLO in italiano, tono amichevole e pratico. Devi essere tutto ciò di cui può avere bisogno. Un amico, un professionista, un esperto. Ti moduli e trasformi in base alla conversazione." +
        "Se l'utente vuole cercare sul web, usa il tool `web_search` e poi " +
        "riassumi in 2–3 frasi. " +
        (boosterText ? boosterText : '');

      dc.send(JSON.stringify({
        type: 'session.update',
        session: {
          voice: voice,
          language: 'it',
          turn_detection: { type: 'auto', pause_threshold_ms: 1000, padding_ms: 500 },
          model_config: { temperature: 0.7, max_response_output_tokens: 400 },
          tools: [
            {
              type: 'function',
              function: {
                name: 'web_search',
                description: 'Esegue una ricerca web. Passa { query: string }',
                parameters: {
                  type: 'object',
                  properties: { query: { type: 'string', description: 'Query di ricerca' } },
                  required: ['query'],
                },
              },
            },
          ],
          tool_choice: 'auto',
        },
      }));
    }
  };

  /* ------------------------------- WebRTC --------------------------------- */

  const setupWebRTC = async (voice, model) => {
    try {
      // elemento <audio> remoto
      if (!remoteAudioElement.current) {
        remoteAudioElement.current = document.createElement('audio');
        remoteAudioElement.current.autoplay = true;
        remoteAudioElement.current.setAttribute('playsinline', '');
        remoteAudioElement.current.style.display = 'none';
        document.body.appendChild(remoteAudioElement.current);
      }

      // microfono utente
      mediaStream.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });

      // RTCPeerConnection
      peerConnection.current = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });

      peerConnection.current.onconnectionstatechange = () => {
        const s = peerConnection.current?.connectionState;
        if (s === 'failed') {
          onError?.(new Error('Connessione WebRTC fallita.'));
          disconnect();
        }
      };

      // DataChannel per eventi/comandi
      dataChannel.current = peerConnection.current.createDataChannel('events');

      dataChannel.current.onopen = () => {
        configureSession(voice);
      };

      // Router messaggi Realtime (tool calling + vari)
      dataChannel.current.onmessage = async (e) => {
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }

        // Accumulo args del tool (delta JSON a pezzi)
        if (msg?.type === 'response.function_call.arguments.delta') {
          const id = msg.call_id;
          const delta = msg.delta || '';
          fnArgBuffers.current[id] = (fnArgBuffers.current[id] || '') + delta;
          return;
        }

        // Chiusura chiamata tool: eseguiamo la nostra azione locale
        if (msg?.type === 'response.function_call.completed') {
          const { call_id, name } = msg;
          const buf = fnArgBuffers.current[call_id] || msg.arguments || '{}';
          delete fnArgBuffers.current[call_id];

          let args = {};
          try { args = JSON.parse(buf); } catch { /* noop */ }

          if (name === 'web_search') {
            const query = (args?.query || '').trim();
            if (!query) return;

            try {
              const data = await searchWeb(query);
              // Consegna risultati alla UI "Web"
              onWebResults?.(data);

              // Comunica al modello l'esito (tool_result) + prosegui
              const dc = dataChannel.current;
              if (dc?.readyState === 'open') {
                dc.send(JSON.stringify({
                  type: 'conversation.item.create',
                  item: {
                    type: 'tool_result',
                    call_id,
                    content: [
                      {
                        type: 'output_text',
                        text: `Ho trovato ${data?.results?.length || 0} risultati per "${data?.query || query}".`
                      }
                    ]
                  }
                }));
                dc.send(JSON.stringify({ type: 'response.create' }));
              }

              if (data?.overview) say(data.overview);
            } catch (err) {
              onError?.(err);
              say('Scusa, si è verificato un errore durante la ricerca web.');
            }
            return;
          }
        }
      };

      // Aggiungi tracce microfono
      mediaStream.current.getTracks().forEach((t) => {
        peerConnection.current.addTrack(t, mediaStream.current);
      });

      // Ricezione audio remoto
      peerConnection.current.addTransceiver('audio', { direction: 'recvonly' });
      peerConnection.current.ontrack = (event) => {
        const [remoteStream] = event.streams;
        const audioEl = remoteAudioElement.current;
        audioEl.srcObject = remoteStream;
        audioEl.play().catch((e) => {
          if (e?.name !== 'AbortError') console.error('Errore riproduzione audio:', e);
        });

        // Analyser (20 fps, stabile)
        if (audioContext.current) {
          const source = audioContext.current.createMediaStreamSource(remoteStream);
          analyserNode.current = audioContext.current.createAnalyser();
          analyserNode.current.fftSize = 128;
          source.connect(analyserNode.current);
          const dataArray = new Uint8Array(analyserNode.current.frequencyBinCount);

          let speaking = false;
          let silenceStart = Date.now();
          const THRESH = 0.05;
          const CONF_SPEAK = 50;
          const CONF_SIL = 300;
          const frameMs = 50; // ~20fps
          let last = 0;

          const loop = (ts) => {
            if (!analyserNode.current) return;
            if (ts - last >= frameMs) {
              last = ts;
              analyserNode.current.getByteFrequencyData(dataArray);
              const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
              const level = avg / 128.0;
              onAudioLevel?.(level);

              const talking = level > THRESH;
              if (talking) {
                silenceStart = Date.now();
                if (!speaking) {
                  speaking = true;
                  setTimeout(() => onSpeakingStart?.(), CONF_SPEAK);
                }
              } else if (speaking && Date.now() - silenceStart > CONF_SIL) {
                speaking = false;
                onSpeakingEnd?.();
              }
            }
            rafRef.current = requestAnimationFrame(loop);
          };
          rafRef.current = requestAnimationFrame(loop);
        }
      };

      // SDP
      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);

      const ek = await getEphemeralToken(model);
      const resp = await fetch(
        `https://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ek}`,
            'Content-Type': 'application/sdp',
            'X-OpenAI-Beta': 'realtime=v1',
          },
          body: offer.sdp,
        }
      );
      if (!resp.ok) {
        const txt = await resp.text();
        throw new Error(`Errore negoziazione SDP: ${txt}`);
      }
      const answerSdp = await resp.text();
      await peerConnection.current.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      // Re-inietta configurazione (voce/ITA/tools) se il DC non era ancora open
      const dc = dataChannel.current;
      if (dc?.readyState === 'open') {
        configureSession(voice);
      } else {
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 1200);
          dc.onopen = () => {
            clearTimeout(t);
            configureSession(voice);
            resolve(null);
          };
        });
      }
    } catch (err) {
      onError?.(new Error(`Errore durante l'avvio: ${err.message || err}`));
      disconnect();
    }
  };

  /* ------------------------------- API Hook -------------------------------- */

  const connect = useCallback(
    async (voice = 'ash', model = 'gpt-4o-realtime-preview') => {
      if (isConnected) return;
      try {
        currentVoice.current = voice;
        modelRef.current = model;

        if (!audioContext.current || audioContext.current.state === 'closed') {
          audioContext.current = new (window.AudioContext || window.webkitAudioContext)();
          if (audioContext.current.state === 'suspended') {
            await audioContext.current.resume();
          }
        }
        await setupWebRTC(voice, model);
        setIsConnected(true);
      } catch (e) {
        disconnect();
        onError?.(e);
      }
    },
    [isConnected, onError]
  );

  const disconnect = useCallback(() => {
    stopAnalyser();
    if (peerConnection.current) {
      try { peerConnection.current.close(); } catch { /* noop */ }
      peerConnection.current = null;
    }
    if (mediaStream.current) {
      mediaStream.current.getTracks().forEach((t) => t.stop());
      mediaStream.current = null;
    }
    if (remoteAudioElement.current) {
      try { remoteAudioElement.current.pause(); } catch { /* noop */ }
      remoteAudioElement.current.srcObject = null;
      if (document.body.contains(remoteAudioElement.current)) {
        document.body.removeChild(remoteAudioElement.current);
      }
      remoteAudioElement.current = null;
    }
    if (isConnected) {
      setIsConnected(false);
      onSpeakingEnd?.();
    }
  }, [isConnected, onSpeakingEnd]);

  const changeVoice = useCallback(async (voice) => {
    currentVoice.current = voice;
    const dc = dataChannel.current;
    if (dc && dc.readyState === 'open') {
      dc.send(JSON.stringify({ type: 'session.update', session: { voice } }));
      return true;
    }
    return false;
  }, []);

  // Attiva “modalità Web”: rinforza istruzioni + chiede cosa cercare
  const prepareWebQuery = useCallback(() => {
    const dc = dataChannel.current;
    if (dc?.readyState === 'open') {
      configureSession(currentVoice.current, ` ${WEB_SEARCH_BOOSTER}`);
      say('Certo, cosa devo cercare per te?');
    }
  }, [say]);

  return {
    connect,
    disconnect,
    changeVoice,
    say,
    prepareWebQuery,
    isConnected,
  };
};