import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY')
    if (!openaiApiKey) {
      console.error('OPENAI_API_KEY non trovata nei secrets di Supabase.')
      return new Response(JSON.stringify({ error: 'Missing OpenAI API Key on the server.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { model = 'gpt-4o-mini' } = await req.json()

    const response = await fetch(`https://api.openai.com/v1/realtime/sessions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: model,
      })
    })

    const responseBody = await response.text();

    if (!response.ok) {
      console.error(`Errore dalla API di OpenAI: ${response.status}`, responseBody)
      return new Response(JSON.stringify({ error: `OpenAI API Error: ${responseBody}` }), {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    
    const data = JSON.parse(responseBody);
    const clientSecret = data?.client_secret?.value;
    const sessionId = data?.id;

    if (!clientSecret || !sessionId) {
      console.error('client_secret o session_id non trovati nella risposta di OpenAI:', data)
      return new Response(JSON.stringify({ error: 'client_secret or session_id not found in OpenAI response' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ client_secret: clientSecret, session_id: sessionId }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Errore imprevisto nella funzione openai-token:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})