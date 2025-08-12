import { useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/customSupabaseClient';

export const useOpenAIRealtime = ({
  onSpeakingStart,
  onSpeakingEnd,
  onAudioLevel,
  onError,
  onToolCall, // <- nuovo: riceve { name, arguments, call_id }
}) => {
  const [isConnected, setIsConnected] = useState(false);

  const peerConnection = useRef(null);
  const audioContext = useRef(null);
  const mediaStream = useRef(null);
  const dataChannel = useRef(null);
  const remoteAudioElement = useRef(null);
  const analyserNode = useRef(null);
  const audioLevelAnimationRef = useRef(null);

  const getEphemeralToken = async (model) => {
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('openai-token', {
        body: { model },
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      if (!data?.client_secret) throw new Error('Token effimero mancante nella risposta della funzione.');
      const token = String(data.client_secret).trim();
      if (!token.startsWith('ek_')) throw new Error('Il token ricevuto non è effimero (ek_...).');
      return token;
    } catch (err) {
      console.error('Errore getEphemeralToken:', err);
      throw new Error(`Errore nella configurazione del token: ${err.message}`);
    }
  };

  const stopAudioLevelMonitor = () => {
    if (audioLevelAnimationRef.current) {
      cancelAnimationFrame(audioLevelAnimationRef.current);
      audioLevelAnimationRef.current = null;
    }
  };

  const configureSession = (voice) => {
    if (dataChannel.current && dataChannel.current.readyState === 'open') {
      const configEvent = {
        type: 'session.update',
        session: {
          voice,
          language: 'it',
          turn_detection: { type: 'auto', pause_threshold_ms: 1000, padding_ms: 500 },
          model_config: { temperature: 0.8, max_response_output_tokens: 500 },
          instructions:
            'Sei Franko, parla SOLO in italiano. Tono amichevole, frasi brevi e pratiche. Per richieste complesse guida in 2–3 micro-passi.',
          // 👉 tool definiti per farsi "chiamare" dal modello
          tools: [
            {
              type: 'function',
              name: 'computer_use',
              description:
                'Esegui un compito sul web (naviga, clicca, scrivi, scorri). Chiedi conferma prima di acquisti/prenotazioni.',
              parameters: {
                type: 'object',
                properties: {
                  task: { type: 'string', description: 'Compito da svolgere, es.: "Cerca batterie AA su Amazon e mettile nel carrello, fermati prima del checkout".' },
                  context: { type: 'object', description: 'Info aggiuntive (opzionali).' }
                },
                required: ['task']
              }
            },
            {
              type: 'function',
              name: 'web_search',
              description: 'Ricerca rapida sul web per raccogliere poche fonti rilevanti.',
              parameters: {
                type: 'object',
                properties: {
                  query: { type: 'string', description: 'Cosa cercare' },
                  where: { type: 'string', description: 'Dominio/sito preferito (opzionale)' }
                },
                required: ['query']
              }
            }
          ],
          tool_choice: 'auto'
        },
      };
      dataChannel.current.send(JSON.stringify(configEvent));
    }
  };

  const setupWebRTC = async (voice, model) => {
    try {
      if (!remoteAudioElement.current) {
        remoteAudioElement.current = document.createElement('audio');
        remoteAudioElement.current.autoplay = true;
        remoteAudioElement.current.setAttribute('playsinline', '');
        remoteAudioElement.current.style.display = 'none';
        document.body.appendChild(remoteAudioElement.current);
      }

      mediaStream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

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

      dataChannel.current = peerConnection.current.createDataChannel('events');

      // 🔁 ricezione messaggi dal modello (inclusi tool_call)
      dataChannel.current.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg?.type === 'tool_call' && msg?.name) {
            const payload = {
              name: msg.name,
              arguments: msg.arguments || {},
              call_id: msg.call_id || msg.id || undefined,
            };
            onToolCall?.(payload);
          }
          // tutti gli altri eventi (transcript, delta, ecc.) li ignoriamo qui
        } catch {
          // non JSON → ignora
        }
      };

      dataChannel.current.onopen = () => configureSession(voice);

      mediaStream.current.getTracks().forEach((track) => {
        peerConnection.current.addTrack(track, mediaStream.current);
      });

      peerConnection.current.addTransceiver('audio', { direction: 'recvonly' });
      peerConnection.current.ontrack = (event) => {
        const [remoteStream] = event.streams;
        remoteAudioElement.current.srcObject = remoteStream;
        remoteAudioElement.current.play().catch((e) => {
          if (e?.name !== 'AbortError') console.error('Errore riproduzione audio:', e);
        });

        if (audioContext.current) {
          const source = audioContext.current.createMediaStreamSource(remoteStream);
          analyserNode.current = audioContext.current.createAnalyser();
          analyserNode.current.fftSize = 256;
          source.connect(analyserNode.current);
          const dataArray = new Uint8Array(analyserNode.current.frequencyBinCount);

          let speaking = false;
          let silenceStart = Date.now();
          const SILENCE_THRESHOLD = 0.05;
          const SPEAKING_CONFIRMATION = 50;
          const SILENCE_CONFIRMATION = 300;

          const updateAudioLevel = () => {
            if (!analyserNode.current) return;
            analyserNode.current.getByteFrequencyData(dataArray);
            const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
            const normalizedLevel = average / 128.0;
            onAudioLevel?.(normalizedLevel);

            const currentlySpeaking = normalizedLevel > SILENCE_THRESHOLD;
            if (currentlySpeaking) {
              silenceStart = Date.now();
              if (!speaking) {
                speaking = true;
                setTimeout(() => onSpeakingStart?.(), SPEAKING_CONFIRMATION);
              }
            } else if (speaking && Date.now() - silenceStart > SILENCE_CONFIRMATION) {
              speaking = false;
              onSpeakingEnd?.();
            }
            audioLevelAnimationRef.current = requestAnimationFrame(updateAudioLevel);
          };
          updateAudioLevel();
        }
      };

      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);

      const ephemeralToken = await getEphemeralToken(model);

      const resp = await fetch(
        `https://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ephemeralToken}`,
            'Content-Type': 'application/sdp',
            'X-OpenAI-Beta': 'realtime=v1',
          },
          body: offer.sdp,
        }
      );

      if (!resp.ok) {
        const errorText = await resp.text();
        throw new Error(`Errore negoziazione SDP: ${errorText}`);
      }

      const answerSdp = await resp.text();
      await peerConnection.current.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      if (dataChannel.current?.readyState === 'open') {
        configureSession(voice);
      } else {
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 1200);
          dataChannel.current.onopen = () => {
            clearTimeout(t);
            configureSession(voice);
            resolve();
          };
        });
      }
    } catch (err) {
      console.error('Errore setupWebRTC:', err);
      onError?.(new Error(`Errore durante l'avvio: ${err.message}`));
      disconnect();
    }
  };

  const connect = useCallback(
    async (voice = 'ash', model = 'gpt-4o-mini-realtime-preview-2024-12-17') => {
      try {
        if (isConnected) return;
        if (!audioContext.current || audioContext.current.state === 'closed') {
          audioContext.current = new (window.AudioContext || window.webkitAudioContext)();
          if (audioContext.current.state === 'suspended') {
            await audioContext.current.resume();
          }
        }
        await setupWebRTC(voice, model);
        setIsConnected(true);
      } catch (err) {
        disconnect();
        onError?.(err);
      }
    },
    [isConnected, onError]
  );

  const disconnect = useCallback(() => {
    stopAudioLevelMonitor();
    if (peerConnection.current) {
      try { peerConnection.current.close(); } catch {}
      peerConnection.current = null;
    }
    if (mediaStream.current) {
      mediaStream.current.getTracks().forEach((t) => t.stop());
      mediaStream.current = null;
    }
    if (remoteAudioElement.current) {
      try { remoteAudioElement.current.pause(); } catch {}
      remoteAudioElement.current.srcObject = null;
      if (document.body.contains(remoteAudioElement.current)) {
        document.body.removeChild(remoteAudioElement.current);
      }
      remoteAudioElement.current = null;
    }
    analyserNode.current = null;
    if (isConnected) {
      setIsConnected(false);
      onSpeakingEnd?.();
    }
  }, [onSpeakingEnd, isConnected]);

  const changeVoice = useCallback(async (voice) => {
    if (dataChannel.current && dataChannel.current.readyState === 'open') {
      dataChannel.current.send(JSON.stringify({ type: 'session.update', session: { voice } }));
      return true;
    }
    return false;
  }, []);

  return { connect, disconnect, changeVoice, isConnected };
};
