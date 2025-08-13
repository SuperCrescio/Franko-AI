
import React from 'react';
import { Helmet } from 'react-helmet';
import { Toaster } from '@/components/ui/toaster';
import VoiceAssistant from '@/components/VoiceAssistant';
import { AgentStateProvider } from '@/contexts/AgentStateContext';

function App() {
  return (
    <>
      <Helmet>
        <title>Franko - Assistente Vocale AI</title>
        <meta
          name="description"
          content="Franko è il tuo assistente vocale AI con tecnologia OpenAI Realtime per conversazioni naturali a bassa latenza."
        />
        <meta property="og:title" content="Franko - Assistente Vocale AI" />
        <meta
          property="og:description"
          content="Franko è il tuo assistente vocale AI con tecnologia OpenAI Realtime per conversazioni naturali a bassa latenza."
        />
      </Helmet>
      
      <AgentStateProvider>
        <main className="min-h-screen w-full bg-slate-50 flex items-center justify-center p-4">
          <VoiceAssistant />
          <Toaster />
        </main>
      </AgentStateProvider>
    </>
  );
}

export default App;
