
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { format } from "https://deno.land/std@0.208.0/datetime/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (_req) => {
  try {
    const now = new Date();
    const responseData = {
      iso: now.toISOString(),
      date: format(now, "EEEE, d MMMM yyyy"),
      time: format(now, "HH:mm:ss"),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    return new Response(JSON.stringify(responseData), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
