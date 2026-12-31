# CalorIA

Contador de calorías en español. `index.html` contiene la interfaz y `api/generar.js` implementa `POST /api/generar` como una función Node.js de Vercel, sin dependencias adicionales.

## Configuración

1. Creá una clave de Gemini en Google AI Studio. Si una clave fue compartida en un chat o publicada, revocala y generá otra.
2. En el proyecto de Vercel, abrí **Environment Variables** y agregá `GEMINI_API_KEY` como **Secret** para los entornos donde usarás el análisis (Production y Preview). No pongas la clave en el HTML, GitHub ni mensajes.
3. Desplegá el commit que incluye la función. Si guardás o cambiás la variable después, necesitás un nuevo despliegue para que se aplique.

La función usa `gemini-3.5-flash-lite` mediante la API REST de Gemini. El navegador envía una imagen a `/api/generar`; solo el servidor llama a Google usando la variable. Las fotos se envían a Google para procesarlas. No se registran fotos, claves ni respuestas crudas del proveedor en los logs de la función. El Coach envía a Gemini la consulta y un resumen de kcal, macros, objetivo y vasos de agua, sin fotos ni historial de comidas/chat. Las comidas guardadas por la interfaz permanecen en el almacenamiento local del navegador.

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
- No utiliza Supabase: `NEXT_PUBLIC_SUPABASE_URL` por sí sola no agrega sincronización. Los datos y el chat se guardan solo en este navegador.
- La interfaz usa el diseño oscuro de CalorIA, con anillo de progreso, hidratación, 20 platos de ejemplo y ajustes de meta. Conserva las comidas y la meta ya guardadas en este navegador. Las fotos se seleccionan desde el dispositivo y se comprimen a JPEG. Para HEIC/HEIF se convierte con heic2any 0.0.4; si falta o falla el conversor, se indica exportar como JPG o PNG.
- La interfaz carga Tailwind, Lucide y heic2any desde CDN y requiere conexión a internet.

## Verificación

Se probó localmente el handler con solicitudes y respuestas de Gemini simuladas (sin claves reales ni consumo de API). Una prueba real de análisis requiere configurar una nueva clave válida y ejecutar la aplicación desplegada.

Referencias: [Gemini generateContent](https://aistudio.google.com/api-reference/generate-content/generate-content), [modelos retirados y reemplazos](https://aistudio.google.com/docs/deprecations), [funciones Node.js en Vercel](https://vercel.com/docs/functions/runtimes/node-js).
