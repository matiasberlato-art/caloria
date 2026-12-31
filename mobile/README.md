# CalorIA móvil — base para pruebas

Aplicación Expo / React Native para **Android e iPhone**. Al abrirla, carga **https://caloria.com.ar/** dentro de la app, no en Chrome/Safari. El sitio sigue alojado en Vercel: las actualizaciones de la web se reflejan al recargar, sin copiar HTML ni cambiar sus APIs.

**Estado: prototipo no publicado.** No hay APK/AAB/IPA firmado ni cuentas de tiendas vinculadas. El identificador de proyecto Expo facilitado por el titular está guardado en `extra.eas.projectId`; la vinculación remota aún requiere su sesión de Expo. No se modifican la web, sus cobros ni el PR existente del sitio.

## Qué incluye

- WebView, almacenamiento web persistente (no modo incógnito), márgenes de seguridad y barra nativa con Volver / Recargar.
- Botón y gesto de volver; en Android, Atrás vuelve en el historial y sale con el comportamiento del sistema al llegar al inicio.
- Indicador de carga, pantalla de error de conexión/HTTP/proceso y Reintentar (vuelve al inicio sin borrar cookies ni almacenamiento).
- Navegación interna solo en los orígenes HTTPS exactos `caloria.com.ar` y `www.caloria.com.ar`. Enlaces HTTPS ajenos o de correo se abren fuera **tras confirmación**. Los esquemas ejecutables/locales y HTTP se bloquean.
- Sin puente JavaScript hacia funciones nativas ni permisos de micrófono o ubicación. Configuración de permiso de cámara Android y descripciones de cámara/fotos iOS; WebView solicita la autorización cuando la página usa la cámara. Esto debe verificarse en dispositivos, no solo en Expo Go.
- Ícono provisional propio y configuración de builds internos / tiendas. Los recursos no son la identidad gráfica definitiva.

La app requiere internet; no guarda una copia sin conexión del sitio. La sesión de la WebView es independiente de la del navegador del teléfono. Abrir enlaces externos de acceso o pago **no garantiza volver con la sesión iniciada**.

## Ejecutar y comprobar

Desde `mobile/`, con Node 26 y npm:

```sh
npm ci
npm run typecheck
npm test
npm run bundle
npx expo start
```

Escanear el QR con Expo Go permite una primera prueba, si su versión es compatible con el SDK. La cámara, la selección de archivos, la sesión y los permisos deben probarse también en una compilación propia. `react-native-webview` solo se usa en Android/iOS; esta carpeta no ofrece una segunda versión web.

La configuración nativa se genera desde `app.json` (no se versionan `ios/` ni `android/`). No poner claves de Gemini, Supabase privadas, firmas ni credenciales de las tiendas en esta carpeta. La app carga la web pública y no necesita copiar secretos del servidor.

### Compilaciones para dispositivos y tiendas

Estos pasos se ejecutan desde una computadora del titular con acceso a su cuenta de Expo y a sus cuentas de desarrollador; pueden generar cargos según el servicio y plan. No se ejecutaron builds remotos en esta tarea.

1. Confirmar nombre, ícono e identificadores `ar.com.caloria.app` antes de registrar la app. Son provisionales; después de publicar no conviene cambiarlos.
2. Desde esta carpeta, iniciar sesión en la computadora del titular y sincronizar la vinculación con el proyecto existente:

   ```sh
   npx eas-cli@latest login
   npx eas-cli@latest init --id be78decb-00ff-4de7-9c7a-acc426adc73f
   ```

   Si EAS pide actualizar `slug` o `owner` para que coincidan con ese proyecto, comprobar que pertenece a la cuenta/organización correcta y aceptar. El `slug` local sigue siendo provisional: no se pudo consultar el remoto sin iniciar sesión. No crear otra app ni compartir contraseñas o tokens por chat. Después ejecutar `npx eas-cli@latest build:configure` y revisar los cambios generados.
3. Android de pruebas: `npx eas-cli@latest build --platform android --profile preview` (APK).
4. iPhone de pruebas: `npx eas-cli@latest build --platform ios --profile preview`. Requiere cuenta Apple Developer, firma y dispositivos registrados para distribución interna.
5. **Solo después de completar el checklist**, generar builds de tienda con `npx eas-cli@latest build --platform all --profile production`. El perfil Android genera AAB; iOS requiere la firma de Apple. Subir posteriormente con `npx eas-cli@latest submit --platform android` y/o `--platform ios`, siguiendo la configuración de las cuentas. Un build o envío no implica aprobación ni publicación automática.

## Pendiente antes de solicitar revisión

- [ ] Prueba real en Android y iPhone: inicio, rotación, texto grande, teclado, registro, acceso, recuperación y retorno de enlaces de correo, persistencia al cerrar y cerrar sesión.
- [ ] Cámara y galería: permiso concedido/denegado, reapertura, foto real y análisis. No se simuló que funcionen por declarar permisos.
- [ ] Historial PNG: las URLs `blob:`/descargas y Web Share de la web no se trasladan automáticamente a una WebView. **No se implementó un puente nativo de descarga/compartir**: probar e integrar una solución antes de prometer esa función móvil. Los esquemas `blob:` de navegación están bloqueados deliberadamente.
- [ ] Suscripciones: revisar el recorrido web actual por plataforma y país. **No hay compras nativas, restauración ni validación de recibos**. No enviar esta base con el checkout web sin resolver los requisitos aplicables. Abrir el pago en un navegador no evita las políticas.
- [ ] Funcionalidad suficiente para las tiendas: una web empaquetada puede ser rechazada. Apple exige una experiencia que vaya más allá de un sitio reempaquetado; la barra nativa por sí sola no garantiza cumplirlo. Google también exige utilidad y una experiencia funcional.
- [ ] Revisar eliminación de cuenta/datos, privacidad, tratamiento de fotos por IA y declaraciones de datos/salud para las tiendas según el funcionamiento real del sitio. No declarar que no se recopilan datos sin comprobarlo.
- [ ] Configurar cuentas de Google Play Console y Apple Developer; completar fichas, clasificación, capturas reales, soporte, privacidad y acceso de revisión. Confirmar derechos de marca/dominio.
- [ ] Revisar en el build final los permisos generados y eliminar cualquiera que no se use. No habilitar micrófono, HTTP, acceso a archivos o navegación arbitraria para sortear problemas.

## Dependencias y seguridad

El SDK usa las versiones compatibles de Expo. Se limita `@expo/fingerprint > minimatch` a `^11.0.31` mediante `overrides` por avisos de seguridad del rango anterior; se debe revisar al actualizar Expo y volver a probar fingerprint/exportación. No aplicar `npm audit fix --force` para bajar el SDK sin comprobar compatibilidad.

## Referencias

- [WebView en Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/webview/)
- [Safe areas en Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/safe-area-context/)
- [Apple: revisión, funcionalidad mínima y compras](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play: funcionalidad y experiencia](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en)
- [Google Play: pagos y excepciones por programa/territorio](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en)
