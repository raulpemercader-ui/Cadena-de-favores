# CADENA DE FAVORES

Web responsive de mapa mundial de solidaridad. El mapa muestra exclusivamente celdas geográficas agregadas y estadísticas anónimas. Si no hay datos, muestra cero y un estado vacío real.

## Requisitos
- Node.js 20+
- Proyecto Supabase
- Cuenta Cloudflare (Turnstile) para habilitar el endpoint de registro

## Desarrollo local
```bash
npm install
cp .env.example .env
# Completa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev
```
Abre la URL local que indique Vite. Sin variables de Supabase la web muestra un estado de configuración pendiente y cero datos; no inventa puntos.

## Configurar Supabase
1. Crea un proyecto en https://supabase.com.
2. En SQL Editor ejecuta el contenido completo de `supabase/schema.sql`.
3. En Project Settings → API copia Project URL y la clave `anon` pública al archivo `.env`.
4. En Database → Replication verifica que `favor_zones` esté habilitada en `supabase_realtime`.
5. En Edge Functions configura los secretos `TURNSTILE_SECRET_KEY`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`. La service role key solo va en secretos del servidor, nunca en el frontend.
6. Crea un widget Cloudflare Turnstile y configura su clave secreta en Supabase. La clave pública del widget se necesitará en la futura interfaz de envío.
7. Despliega la función: `supabase functions deploy register-favor`.

## Registro de favores
La página pública es deliberadamente solo de exploración, sin cuentas, perfiles ni formulario. El endpoint `register-favor` queda preparado para recibir `POST` JSON con `latitude`, `longitude` y `turnstileToken`. Valida coordenadas, verifica Turnstile y descarta la ubicación original después de redondearla a una cuadrícula de 0,25° (aprox. 28 km de latitud). Solo incrementa el contador de la celda. No almacena nombre, email, IP, texto libre ni ubicación exacta.

Ejemplo de cuerpo (no ejecutar sin un token Turnstile real):
```json
{"latitude": 40.4168, "longitude": -3.7038, "turnstileToken": "TOKEN_REAL"}
```

**Importante:** no hay una vía pública de envío visible en el mapa todavía, por decisión de respetar el requisito de no mostrar formularios. Para que visitantes puedan sumar favores habrá que decidir una experiencia de registro mínima (por ejemplo, un panel voluntario muy discreto o un QR secundario de registro). No debe aceptarse una ubicación sin consentimiento explícito.

## Publicar y crear QR
1. Sube el repositorio a GitHub.
2. Importa el repositorio en Vercel o Netlify.
3. Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como variables de entorno de producción.
4. Ejecuta el build `npm run build`; publica la carpeta `dist`.
5. Abre la URL pública final y comprueba el estado de conexión y los contadores.
6. Genera el QR con esa URL HTTPS. El QR solo necesita apuntar a la web; no requiere app móvil.

## Privacidad y operación
- El navegador solo tiene permiso de lectura.
- La clave `service_role` nunca debe ponerse en variables `VITE_*` ni enviarse al navegador.
- Las coordenadas se agregan en celdas aproximadas antes de persistirse.
- Para un lanzamiento público, añade límites de frecuencia en Cloudflare/WAF y monitorización de errores/costes. Turnstile reduce bots, pero no sustituye un límite de frecuencia.
- El mapa usa teselas CARTO y Leaflet; requiere conexión a internet y está sujeto a sus condiciones de uso y límites.
