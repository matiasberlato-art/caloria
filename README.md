# CalorIA

Contador de calorías en español. `index.html` contiene la interfaz y `api/generar.js` implementa `POST /api/generar` como una función Node.js de Vercel, sin dependencias adicionales.

## Configuración

1. Creá una clave de Gemini en Google AI Studio. Si una clave fue compartida en un chat o publicada, revocala y generá otra.
2. En el proyecto de Vercel, abrí **Environment Variables** y agregá `GEMINI_API_KEY` como **Secret** para los entornos donde usarás el análisis (Production y Preview). No pongas la clave en el HTML, GitHub ni mensajes.
3. Desplegá el commit que incluye la función. Si guardás o cambiás la variable después, necesitás un nuevo despliegue para que se aplique.

La función usa `gemini-3.5-flash-lite` mediante la API REST de Gemini. El navegador envía una imagen a `/api/generar`; solo el servidor llama a Google usando la variable. Las fotos se envían a Google para procesarlas. No se registran fotos, claves ni respuestas crudas del proveedor en los logs de la función. El Coach envía a Gemini la consulta y un resumen de kcal, macros, objetivo y vasos de agua, sin fotos ni historial de comidas/chat. Sin sesión, las comidas se guardan en el navegador. Con sesión, sus valores nutricionales se guardan en Supabase bajo el usuario y fecha local; las fotos no se suben a Supabase.

## Contrato de la API

- Solo acepta `POST` con `Content-Type: application/json`.
- Cuerpo: `{ "image": "<imagen en base64 sin prefijo data:>", "mimeType": "image/jpeg" }`. También admite PNG y WebP. Máximo 2 MiB una vez decodificada.
- El servidor establece el prompt; no utiliza instrucciones arbitrarias enviadas por el cliente.
- Coach: `{ "mode": "coach", "message": "<consulta de hasta 2000 caracteres>", "context": { "metaKcal": 2000, "totalKcal": 0, "totalProt": 0, "totalCarb": 0, "totalGras": 0, "vasosAgua": 0 } }`. Devuelve `{ "text": "..." }`. El servidor establece las instrucciones del Coach; no acepta prompts arbitrarios.
- Para fotos devuelve `nombre`, `calorias`, `proteinas`, `carbohidratos`, `grasas`, `nota` e `ingredientes` (`item`, `kcal`).
- Errores JSON: 400 entrada inválida, 403 petición de navegador de otro sitio, 405 método incorrecto, 413 imagen demasiado grande, 415 tipo de contenido incorrecto, 422 no se reconoce comida, 429 cuota de Gemini, 502 error del proveedor o respuesta inválida, 503 clave sin configurar y 504 tiempo agotado.

## Límites y seguridad

- Los resultados son estimaciones, no mediciones ni consejo médico.
- **El endpoint es público y no implementa autenticación ni un límite distribuido de peticiones.** Las comprobaciones de formato y origen no impiden el consumo por clientes directos. Antes de compartirlo ampliamente, configurá cuotas y alertas en Google y protección contra abuso/autenticación según el uso previsto. Las llamadas pueden generar cargos en Google y Vercel.
- La interfaz del archivo adjunto usa dos columnas en escritorio y una en móvil, con Coach IA. Si Gemini no está disponible, el chat identifica explícitamente las sugerencias locales predefinidas. El chat no reemplaza asesoramiento profesional ni produce estimaciones personalizadas de gasto energético.
- Supabase es opcional hasta completar la configuración indicada abajo. Con sesión iniciada se sincronizan comidas, hidratación diaria y meta; el chat queda en almacenamiento local separado por cuenta. Sin sesión se conserva el modo local anterior.
- La interfaz usa el diseño oscuro de CalorIA, con anillo de progreso, hidratación, 20 platos de ejemplo y ajustes de meta. Conserva las comidas y la meta ya guardadas en este navegador. Las fotos se seleccionan desde el dispositivo y se comprimen a JPEG. Para HEIC/HEIF se convierte con heic2any 0.0.4; si falta o falla el conversor, se indica exportar como JPG o PNG.
- La interfaz carga Tailwind, Lucide, heic2any y supabase-js 2.121.0 desde CDN y requiere conexión a internet.

## Verificación

Se probó localmente el handler con solicitudes y respuestas de Gemini simuladas (sin claves reales ni consumo de API). Una prueba real de análisis requiere configurar una nueva clave válida y ejecutar la aplicación desplegada.

Referencias: [Gemini generateContent](https://aistudio.google.com/api-reference/generate-content/generate-content), [modelos retirados y reemplazos](https://aistudio.google.com/docs/deprecations), [funciones Node.js en Vercel](https://vercel.com/docs/functions/runtimes/node-js).


## Activar Supabase (email y contraseña)

El HTML estático obtiene únicamente la URL y una **publishable key** desde `GET /api/config`. El endpoint responde 503 mientras falta configuración; el modo local sigue funcionando. No acepta claves legacy ni privilegiadas para evitar exponer `service_role` por error.

1. En tu proyecto Supabase, ejecutá una vez `supabase/migrations/202612310001_caloria_sync.sql` en **SQL Editor**. Crea `caloria_profiles` (meta) y `caloria_days` (comidas y agua por fecha), grants mínimos y RLS de lectura/escritura por `auth.uid()`. No ejecutes la migración de nuevo si las tablas ya existen: es transaccional, no modifica tablas ajenas ni datos existentes.
2. En **Connect**, copiá la clave **publishable** (`sb_publishable_...`). No uses `sb_secret_...`, `service_role` ni la contraseña de la base de datos.
3. En Vercel, proyecto → **Environment Variables**, cargá personalmente `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_SUPABASE_URL` para los entornos elegidos. La clave publicable está diseñada para llegar al navegador; su seguridad depende de RLS, no de ocultarla. Ninguna clave debe pegarse en el chat o en Git.
4. En **URL Configuration** de Supabase, configurá **Site URL** y **Redirect URLs** con la URL exacta de producción terminada en `/`. Si usás una preview para confirmar correos, agregá su URL exacta por separado. Mantené la confirmación de email habilitada (por defecto). El registro indica revisar el correo antes de iniciar sesión.
5. Redesplegá después de cargar las variables. Ingresá en dos dispositivos con la misma cuenta, guardá una comida, agua y una meta, y tocá **Actualizar** en el otro. Repetí con una segunda cuenta para verificar el aislamiento en tu instancia real.

### Comportamiento y límites

- No hay importación automática de datos de invitado. **Importar comidas y agua locales a hoy** requiere confirmar que te pertenecen y corresponden a hoy; solo se permite si el día de la cuenta está vacío. No borra el original. La meta se configura por separado.
- Se sincronizan nombre, hora y valores nutricionales, **no fotos ni chat**. Las comidas en la nube muestran una imagen genérica. El chat se mantiene en este dispositivo bajo una clave local por cuenta y no se sube a Supabase (aunque las consultas se envían a Gemini para responder).
- La meta es global por usuario. Comidas y agua corresponden a la fecha local del dispositivo; mantener zona horaria y reloj correctos. Los días previos se conservan en la base, pero todavía no hay pantalla de historial diario.
- Con sesión iniciada se necesita conexión para guardar. No hay cola offline: si falla, se informa que no se pudo confirmar; **Actualizar** trae la verdad del servidor antes de reintentar. Sin sesión sigue disponible el modo local, sin sincronización.
- Los cambios de otro dispositivo se cargan al volver a enfocar la página o con **Actualizar**, no con Realtime. Cada escritura compara una versión; si cambió, se carga el estado actual y se pide repetir el cambio, evitando sobrescrituras silenciosas.
- El registro/login usan Supabase Auth (`signUp`, `signInWithPassword`); las contraseñas no se guardan por la aplicación. El SDK conserva la sesión en este navegador. **Cerrar sesión en este dispositivo** limpia la sesión y la vista de cuenta, no borra datos en Supabase ni el historial de chat local. No usar equipos públicos/compartidos para datos sensibles.
- No se agregó recuperación de contraseña, borrado de cuenta ni pantalla de días anteriores. El endpoint de Gemini conserva su alcance público anterior; este cambio no agrega autenticación a ese endpoint.

### Verificación de esta integración

Se verificaron localmente carga/guardado con cliente simulado, concurrencia de dos dispositivos, conflicto de versión, caída de red, cambio de día, separación de cuentas, descarte de solicitudes antiguas, importación explícita, registro/confirmación/login/logout con SDK simulado y regresión del modo local. El SQL se ejecutó en PostgreSQL local (PGlite) con roles `anon`/`authenticated`: se comprobaron permisos propios y rechazo de lectura/escritura de otra cuenta, de reasignación de dueño y de acceso anónimo en ambas tablas. Esto **no verifica** tu proyecto alojado: requiere ejecutar el SQL, cargar la clave y probar con dos usuarios reales.

Fuentes: [Supabase Auth con contraseña](https://supabase.com/docs/guides/auth/passwords), [claves publicables](https://supabase.com/docs/guides/getting-started/api-keys), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [URLs de retorno](https://supabase.com/docs/guides/auth/redirect-urls).
