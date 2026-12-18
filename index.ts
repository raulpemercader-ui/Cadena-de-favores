// Endpoint de registro preparado para integrarse con un formulario externo,
// QR de campaña o futura interfaz discreta. No recibe ni guarda identidades.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const { latitude, longitude, turnstileToken } = await req.json();
    const lat = Number(latitude), lon = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180)
      return json({ error: 'Ubicación no válida' }, 400);
    if (!turnstileToken) return json({ error: 'Falta la verificación anti-bots' }, 400);

    const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
    const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: secret ?? '', response: turnstileToken })
    });
    const verification = await verify.json();
    if (!verification.success) return json({ error: 'Verificación no superada' }, 403);

    // Cuadrícula de 0,25°: aprox. 28 km de latitud. La coordenada original se descarta.
    const roundedLat = Math.round(lat * 4) / 4;
    const roundedLon = Math.round(lon * 4) / 4;
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { error } = await db.rpc('add_aggregated_favor', { p_latitude: roundedLat, p_longitude: roundedLon });
    if (error) throw error;
    return json({ ok: true }, 200);
  } catch (error) {
    console.error('register-favor:', error);
    return json({ error: 'No se pudo registrar el favor' }, 500);
  }
});
function json(data: unknown, status: number) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } });
}
