
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // const WEATHER_API_KEY = Deno.env.get('WEATHER_API_KEY')
    // if (!WEATHER_API_KEY) throw new Error('WEATHER_API_KEY not set in secrets')

    const { location } = await req.json()
    if (!location) throw new Error('Location parameter is required.')

    // TODO: Sostituire con una vera chiamata a un servizio meteo (es. OpenWeatherMap)
    // const weatherResponse = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${location}&appid=${WEATHER_API_KEY}&units=metric`);
    // const weatherData = await weatherResponse.json();

    const mockWeatherData = {
      location,
      temperature: Math.floor(Math.random() * 20 + 10),
      condition: "Soleggiato con qualche nuvola",
      humidity: Math.floor(Math.random() * 40 + 50),
    }

    return new Response(JSON.stringify(mockWeatherData), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})
