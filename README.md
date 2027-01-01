# CalorIA Pro

Interfaz en español basada en el último HTML proporcionado, con registro/login de Supabase, comidas y agua por día, meta por cuenta, Coach y análisis de fotos con Gemini y suscripción recurrente con Mercado Pago.

**Estado de implementación ≠ activación:** la prueba gratuita necesita Supabase Auth y Gemini configurados; la sincronización necesita el SQL de datos. El cobro posterior necesita además las credenciales de facturación y su SQL. No se hizo ningún cobro real durante el desarrollo.

## Precio y acceso

- $12.000 ARS cada **30 días** (`frequency: 30`, `frequency_type: days`), no un mes calendario. Precio, moneda y frecuencia se fijan en el servidor.
- Para pagar después de la prueba requiere registro/login por email y contraseña, confirmación del email y autorización de la suscripción en el checkout hospedado de Mercado Pago. El correo de la cuenta debe ser el mismo que el del pagador; Mercado Pago valida esa coincidencia en este flujo sin plan.
- `authorized` significa medio de pago autorizado: **no prueba un cobro**. El servidor verifica la suscripción y sus cobros, y consulta el pago asociado para exigir `approved`, ARS 12000 y ausencia de reembolsos. Contracargos, disputas, rechazos, pagos pendientes, fechas futuras o vencidas no conceden acceso. Un pago cubre 30 días desde su `debit_date` programada; el cobro tardío no reinicia el período.
- La API de Gemini verifica identidad en Supabase y prueba de 24 horas o pago vigente **en cada solicitud**. No confía en emails/IDs proporcionados por el navegador, parámetros de retorno ni localStorage. No se envían claves del vendedor al cliente. No existe un botón demo que conceda acceso en producción.
- La pantalla pública/HTML y ejemplos son recursos del navegador, no contenido cifrado. El límite efectivo protege las funciones pagas del servidor. El usuario puede seguir consultando sus propios datos de Supabase bajo RLS aunque no tenga pago vigente.
- No se promete uso ilimitado: sujeto a disponibilidad del proveedor y uso razonable. Todavía no hay cuotas distribuidas por cuenta: configurar límites y alertas de Gemini/Vercel antes de ampliar difusión.

## Prueba gratuita de 24 horas

- Comienza en `created_at` de la cuenta de Supabase y vence exactamente 24 horas después (no al final del día calendario). Requiere email confirmado para usarla; confirmar el correo tarde no reinicia el plazo.
- Una vez por cuenta, sin tarjeta ni creación de suscripción en Mercado Pago. No hay cobro ni renovación automática al vencer: el usuario debe elegir suscribirse y autorizar el checkout.
- La fecha se obtiene en servidor desde Supabase Auth, nunca de metadata editable, query, localStorage o reloj del dispositivo. Cambiar de dispositivo o volver a iniciar sesión no reinicia el plazo. Las cuentas existentes también pueden usar lo que reste de sus primeras 24 horas.
- Durante la prueba no se consultan Mercado Pago ni la tabla de suscripciones y no se necesita `SUPABASE_SECRET_KEY` para habilitar IA. Solo URL/publicable de Supabase, sesión confirmada y Gemini. Para comidas/agua/meta sincronizados sigue siendo necesario el SQL inicial.
- Al vencer se vuelve al paywall y el servidor exige un pago vigente para nuevas llamadas de IA. La interfaz muestra fecha/hora de vencimiento y un temporizador la vuelve a verificar; el servidor conserva la decisión definitiva aun si se manipula el reloj del navegador.
- Esto no evita que una persona cree varias cuentas con emails distintos. Antes de difundir ampliamente, configurar protección de registro, cuotas y alertas del proveedor. No se modifican credenciales ni se activa `BILLING_ENABLED` por agregar esta prueba.

## Confirmación de email, ingreso y recuperación

- El usuario de ingreso es el **email**. Los enlaces nuevos de registro vuelven al origen de la app terminado en `/`; al recibir `type=signup`, el SDK valida la sesión de confirmación, la app cierra esa sesión local y muestra el formulario de email/contraseña, con el email completado cuando está disponible. No se entra automáticamente al panel desde el enlace.
- **Olvidé mi contraseña** usa el email del formulario sin exigir que se complete la contraseña. Llama a `resetPasswordForEmail` con retorno a la raíz del mismo sitio y muestra una respuesta genérica para no revelar si existe esa cuenta. No se registra ni persiste la contraseña en la aplicación.
- El evento validado `PASSWORD_RECOVERY` del SDK abre el formulario de nueva contraseña y repetición, sin cargar automáticamente la app, facturación ni datos privados. Se espera ese evento aunque llegue después de `getSession`. El cambio se envía a `updateUser` solo en recuperación válida, con coincidencia y mínimo de 8 caracteres (además de reglas de Supabase). Al guardar se cierra la sesión local y se vuelve al ingreso. Enlaces vencidos/errores muestran cómo solicitar otro. No se puede reutilizar el mismo enlace indefinidamente; ante error volver a pedirlo.
- Los campos de contraseña tienen un ojo accesible (Mostrar/Ocultar contraseña, `aria-pressed`), incluso en la repetición. Se vuelven a ocultar al cerrar o finalizar el flujo y los nuevos valores se limpian después del intento. El historial del navegador se limpia de fragmentos de callback; no se guardan esos tokens manualmente.
- En Supabase **URL Configuration**, **Site URL** y **Redirect URLs** deben permitir la raíz HTTPS exacta donde se abrirán los correos (producción: `https://calorias-mu-three.vercel.app/`). Las plantillas deben conservar el enlace de confirmación/recuperación generado por Supabase. Si apuntan a localhost o a otro sitio, hay que corregir esa configuración en Supabase; el código no puede cambiar un email ya enviado. No se agregan rutas ni permisos de retorno nuevos para este cambio.
- No se enviaron correos reales ni se alteraron contraseñas de usuarios en las pruebas. El envío depende de la configuración, cuota y proveedor de email de Supabase. La prueba gratuita no se reinicia por confirmar correo o recuperar contraseña.

## Configuración requerida

### 1. Supabase

En el proyecto Supabase:

1. Ejecutá **una vez y en orden** en **SQL Editor**:
   - `supabase/migrations/202612310001_caloria_sync.sql` (comidas, agua, meta y RLS).
   - `supabase/migrations/202612310002_caloria_billing.sql` (registro de suscripciones solo para backend).
   Si ya ejecutaste la primera, no la repitas; ejecutá solo la segunda. Son migraciones transaccionales, no borran tablas ajenas y fallan si esas tablas ya existen.
2. En **Connect** o **Settings > API Keys**, obtené una clave **publishable** y una **secret**. La publicable va al navegador; la secret se usa **solo en servidor** para registrar la vinculación entre cuenta y suscripción. Nunca uses una clave con privilegios como variable `NEXT_PUBLIC_*`.
3. En **URL Configuration**, fijá **Site URL** y **Redirect URLs** a la URL exacta de producción terminada en `/`. Mantené la confirmación de email habilitada. Para otra instalación, ajustá la URL y `APP_URL` de forma coherente.

### 2. Variables de Vercel

En el proyecto, **Environment Variables**. El propietario carga los valores directamente allí, nunca en un chat, archivo HTML ni Git:

| Nombre | Tipo / entorno | Uso |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Config, Production (y Preview para UI/Auth) | URL del proyecto Supabase; ya configurada en la instalación actual |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable, Production/Preview apropiados | `sb_publishable_…`; única clave que expone `/api/config` |
| `SUPABASE_SECRET_KEY` | **Secret**, Production | `sb_secret_…`; acceso administrativo del backend al registro de suscripciones |
| `MERCADOPAGO_ACCESS_TOKEN` | **Secret**, Production | Access Token de la aplicación de la cuenta vendedora; no requiere Public Key porque se usa checkout hospedado |
| `GEMINI_API_KEY` | **Secret**, Production | Ya configurada; solo se usa en servidor |
| `BILLING_ENABLED` | Config, Production | Debe ser `true` para crear suscripciones; ausente significa deshabilitado. Habilitar deliberadamente después de configurar y probar |
| `APP_URL` | Config opcional | Origen HTTPS fijo; por defecto `https://calorias-mu-three.vercel.app`. No se toma del Host ni del cliente |

Los cobros solo se crean si **BILLING_ENABLED=true** y Vercel informa **VERCEL_ENV=production**. Una preview no crea suscripciones. No copiar credenciales reales de cobro a Preview. Cambiar variables exige **redesplegar**. Las APIs no permiten extraer secretos.

### 3. Credenciales y prueba de Mercado Pago

- En la aplicación del vendedor, abrí **Credenciales**, seleccioná **Producción**, activá el ambiente y copiá el **Access Token** directamente a la variable de Vercel indicada. Solo las credenciales de tu cuenta vendedora real deben usarse para cobrar a clientes reales.
- **Suscripciones tiene un procedimiento especial de pruebas:** usar dos cuentas de prueba del mismo país. Se usan las credenciales de producción de la **cuenta vendedora de prueba**, no las de tu cuenta real. En un proyecto/entorno de pruebas aislado (despliegue Production con su propia base, dominio y APP_URL), cargar ese token, habilitar BILLING_ENABLED y usar comprador/tarjeta de prueba en el checkout. No confundir una prueba con habilitar cobros reales en esta instalación.
- Después de probar registro/confirmación, checkout, primer pago, retorno, verificación, renovación, rechazo, cancelación y vencimiento, cargar el token del vendedor real en Production, habilitar los cobros y redesplegar.
- Crear una suscripción no cobra desde el servidor sin autorización del pagador: se crea `pending` y se redirige al `init_point` validado de Mercado Pago. No se recopilan datos de tarjeta en CalorIA.

## APIs y verificación en vivo

- `GET /api/config`: solo URL y clave publicable validada; 503 si falta configuración. Rechaza claves legacy/privilegiadas por seguridad.
- `POST /api/crear-suscripcion`: Bearer de Supabase verificado por `/auth/v1/user`; crea/reutiliza checkout para esa cuenta. No acepta precio ni email arbitrarios. Reserva una fila única antes de contactar a Mercado Pago, evitando dos altas concurrentes.
- `GET /api/estado-suscripcion`: solo la sesión autenticada; ignora email/ID/fechas de query. Si está dentro de la prueba devuelve `active: true`, `status: trial`, `trial_until` y no contacta facturación. Fuera de la prueba consulta el registro del servidor y verifica en Mercado Pago. No guarda un permiso Pro permanente en localStorage.
- `POST /api/cancelar-suscripcion`: requiere `{ "confirm": true }` y sesión de la cuenta dueña. Cancela la renovación definitivamente. El período ya pagado se mantiene hasta vencer, salvo reembolso/contracargo; un cobro que ya esté en curso puede continuar. Cerrar sesión **no cancela** la suscripción.
- `POST /api/generar`: exige sesión y prueba vigente o pago. Fotos: `{ "image": "<base64 sin prefijo>", "mimeType": "image/jpeg" }` (también PNG/WebP, máximo 2 MiB decodificado, validación del formato). Coach: `{ "mode": "coach", "message": "<hasta 2000 caracteres>", "context": { "metaKcal": 2000, "totalKcal": 0, "totalProt": 0, "totalCarb": 0, "totalGras": 0, "vasosAgua": 0 } }`. Instrucciones fijadas en servidor, respuestas validadas y sin secretos ni contenido crudo del proveedor en logs.

No se implementa webhook: la decisión de acceso usa el estado **actual de las APIs** al entrar, al volver a enfocar, con **Ya pagué / Verificar pago** y en cada llamada a Gemini. No se acepta una notificación no validada como prueba de pago. Fuera de la prueba, si el proveedor de pagos está caído, el acceso a Gemini se deniega; no hay permiso cacheado. El navegador puede seguir mostrando la interfaz hasta la próxima verificación, pero el servidor vuelve a verificar antes de usar Gemini.

### Resultados inciertos / duplicados

Si la creación de checkout agota el tiempo o falla después de reservar la fila, **no se intenta crear otra suscripción automáticamente**. Se informa revisión requerida. El administrador debe consultar en Mercado Pago la `reference` guardada y conciliar con la suscripción realmente creada antes de cambiar la fila. No borrar la reserva ni volver a suscribirse sin verificar: podría producir cobros duplicados. Un checkout pendiente se reutiliza; una suscripción activa/pausada no se duplica. Tras cancelar, no se permite volver a suscribirse hasta finalizar el período pagado.

## Foto del plato con cámara en vivo

**Sacar foto del plato** abre una vista de cámara (`getUserMedia`), preferentemente trasera, sin audio ni selector de galería. **Tomar foto y analizar** captura un único fotograma JPEG (lado mayor de hasta 512 px) y lo pasa al análisis autenticado existente. No se envía video ni se analiza al abrir la cámara. Se retiraron la carga de archivos y el conversor HEIC.

Requiere HTTPS, una cámara disponible y permiso del usuario. Si no está disponible o se deniega el permiso, muestra un aviso con reintento; no ofrece galería como alternativa. Cancelar/Escape, ocultar la app/página, salir, cambiar de cuenta o perder acceso detienen la cámara. Si llega una autorización después de cancelar, el stream tardío también se detiene. El modal conserva el foco de teclado.

La app móvil del PR #3 muestra esta web en una WebView y declara el permiso de cámara; no se modifica ni se recompila el APK con este cambio. Hay que probar permiso, captura, cancelación y análisis en Android/iPhone reales. El panel requiere una cuenta con prueba o pago vigente y no hay cuenta de prueba ni bypass de preview documentado.

## Historial del día en imagen

El botón **Descargar historial** reemplaza el aviso de sincronización del panel. Abre una vista previa con descarga PNG de la fecha local, comidas y horarios, calorías, macronutrientes, objetivo y agua actualmente visibles. Genera la imagen en el navegador, sin subir datos ni incluir email, chat o fotos. Más de 10 comidas se reparten en imágenes numeradas con los totales del día en cada una. No consulta días anteriores.

En PC se usa la descarga del navegador. En móviles compatibles también aparece **Compartir / Guardar en Fotos**; la posibilidad de guardar en Galería/Fotos depende del sistema y sus destinos de compartir. No se puede forzar esa carpeta desde la web. La sincronización sigue activa; el estado y la actualización manual quedan en **Mi cuenta**.

Comprobación local con DOM y codificador PNG: día vacío, totales, nombres largos/Unicode, 100 comidas paginadas sin recorte, enlaces de descarga, compartir simulado (éxito/cancelación/error), limpieza de imágenes, teclado y fallo del codificador. No se verificó el guardado en una galería móvil real. La vista desplegada requiere una cuenta con prueba o pago vigente; no hay cuenta de pruebas ni bypass de aplicación documentado.

## Datos y privacidad

- Meta global por usuario; comidas/agua por fecha local del dispositivo. Días previos quedan en la base, todavía sin pantalla de historial diario.
- RLS permite solo datos de la propia cuenta en `caloria_profiles` y `caloria_days`; el cliente no tiene ningún permiso en `caloria_subscriptions`. La secret key del backend omite RLS: mantenerla fuera del navegador y rotarla si se expone.
- No se suben fotos a Supabase; se sincronizan nombre, hora y valores nutricionales. Se muestran imágenes genéricas al cargar de la nube. El chat se mantiene local y separado por usuario.
- Fotos y consultas/resumen nutricional sí se envían a Google para responder mediante Gemini. Los resultados son orientativos y no reemplazan asesoramiento profesional.
- No se importan automáticamente datos de invitado. La importación de comidas/agua locales a un día vacío exige confirmación; conserva el original y no importa fotos. La meta se configura por separado.
- Guardar en cuenta requiere conexión. Al volver a enfocar o tocar Actualizar se cargan cambios; no hay Realtime ni cola offline. Se comparan versiones para evitar sobrescrituras silenciosas entre dispositivos.
- El SDK mantiene la sesión en el navegador. Cerrar sesión limpia la vista, pero no borra datos en la nube ni el historial local. Evitar equipos públicos/compartidos.
- Sin borrado de cuenta, reembolsos administrativos, historial contable ni webhook en esta versión. La dependencia de búsquedas en vivo limita escala/latencia; se requiere una cola de notificaciones y conciliación para ampliar el servicio. Los recursos externos de UI se cargan desde CDN.

## Verificación de desarrollo

Pruebas locales con DOM real y SDK simulado: confirmación a ingreso, evento de recuperación diferido, email genérico, coincidencia/validación de contraseña, enlace vencido, fallo al actualizar, éxito con cierre de sesión, cancelación y ojos accesibles. Pruebas locales simuladas: límites exactos de 24 horas, fechas ausentes/inválidas/futuras, email confirmado y cuenta no anónima, rechazo de metadata editable y query, prueba sin credenciales de pago ni acceso a sus tablas, acceso a Gemini durante prueba y vencimiento; precio/moneda/30 días, identidad, aislamiento por usuario, ausencia de acceso con email/URL/localStorage falsos, pago pendiente vs aprobado, reembolso, contracargo, vencimiento, cancelación, no duplicación concurrente, reserva tras timeout y bloqueo del endpoint de Gemini. No se usaron credenciales reales ni hubo cobros.

SQL probado en PostgreSQL local PGlite: RLS/grants de datos por cuenta y acceso a registros de facturación denegado para anon/authenticated y permitido solo al backend. DOM real con jsdom y el UMD fijado de supabase-js: paywall, ausencia de demo, modal de cuenta, estado sin configurar y regresiones de comidas/meta/agua. Las pruebas locales no verifican cuentas reales, checkout ni el proyecto Supabase alojado.

Fuentes: [crear suscripción](https://www.mercadopago.com.ar/developers/es/reference/online-payments/subscriptions/create-preapproval/post), [buscar cobros](https://www.mercadopago.com.ar/developers/es/reference/online-payments/subscriptions/authorized-payment-search/get), [gestión/cancelación](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/subscription-management), [pruebas de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/integration-test/payment-approval), [Supabase Auth](https://supabase.com/docs/guides/auth/passwords), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [API keys](https://supabase.com/docs/guides/getting-started/api-keys).


## Política de privacidad

`/privacidad.html` es una página pública estática, sin autenticación, scripts ni recursos externos. Incluye la política proporcionada por el responsable con ajustes autorizados al almacenamiento real, proveedores y tratamiento de pagos. Contacto indicado por el propietario: `soportecaloriaar@gmail.com`. Enlaces desde la pantalla de acceso, el formulario de cuenta (otra pestaña para no perder datos ingresados) y el pie del panel. Publicar el aviso no agrega consentimiento registrado, cambia retención ni implementa borrado automático de cuentas; solicitudes por correo según el texto. El contenido legal y la gestión de solicitudes quedan bajo responsabilidad del titular; no se certificó cumplimiento legal por publicarlo.
