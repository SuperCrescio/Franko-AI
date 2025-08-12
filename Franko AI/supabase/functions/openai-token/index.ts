import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const sk = Deno.env.get('OPENAI_API_KEY')?.trim();
    if (!sk) {
      return new Response(JSON.stringify({ error: 'Missing OPENAI_API_KEY' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!sk.startsWith('sk-')) {
      return new Response(JSON.stringify({ error: 'OPENAI_API_KEY must start with "sk-"' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bodyIn = await req.json().catch(() => ({}));
    const {
      model = 'gpt-4o-mini-realtime-preview-2024-12-17',
      voice = 'ash',
      temperature = 0.7,
      max_response_output_tokens = 150,
      instructions,
    } = bodyIn || {};

    const payload = {
      model,
      voice,
      language: 'it',
      turn_detection: { type: 'auto', pause_threshold_ms: 1000, padding_ms: 500 },
      instructions:
        instructions ??
        'Sei Franko, un assistente vocale amichevole. Rispondi SOLO in italiano con frasi brevi, pratiche e concrete. Per richieste complesse guida in 2–3 micro-passi.',
      temperature,
      max_response_output_tokens,
    };

    const resp = await fetch('https://api.openai.com/v1/realtime/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${sk}`,
        'Content-Type': 'application/json',
        'X-OpenAI-Beta': 'realtime=v1',
      },
      body: JSON.stringify(payload),
    });

    if (!resp.ok) {
      const errorBody = await resp.text();
      console.error('OpenAI API error:', errorBody);
      return new Response(JSON.stringify({ error: 'OpenAI API Error', details: errorBody }), {
        status: resp.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const data = await resp.json();
    const ek = data?.client_secret?.value;
    if (!ek || !ek.startsWith('ek_')) {
      return new Response(JSON.stringify({ error: 'Missing ephemeral client_secret from OpenAI' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ client_secret: ek, model, voice }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Unexpected error in Edge Function:', error?.message || error);
    return new Response(JSON.stringify({ error: String(error?.message || error) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
