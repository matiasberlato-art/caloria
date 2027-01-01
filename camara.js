/* Captura en vivo: sin selector de archivos ni acceso a la galería. */
(() => {
  const modal = document.getElementById('modal-camara');
  const video = document.getElementById('video-camara');
  const estado = document.getElementById('camara-estado');
  const capturar = document.getElementById('btn-capturar-foto');
  const reintentar = document.getElementById('btn-reintentar-camara');
  const cancelar = document.getElementById('btn-cerrar-camara');
  let stream = null;
  let solicitud = 0;
  let focoAnterior = null;

  function detenerCamara() {
    video.onloadeddata = null;
    video.oncanplay = null;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
    }
    stream = null;
    video.srcObject = null;
    capturar.disabled = true;
  }

  function errorCamara(mensaje) {
    detenerCamara();
    estado.textContent = mensaje;
    reintentar.classList.remove('hidden');
  }

  window.cerrarCamara = (restaurarFoco = true) => {
    const estabaAbierta = !modal.classList.contains('hidden');
    solicitud++;
    detenerCamara();
    modal.classList.add('hidden');
    if (estabaAbierta && restaurarFoco) focoAnterior?.focus();
    focoAnterior = null;
  };

  window.abrirCamara = async () => {
    if (modal.classList.contains('hidden')) focoAnterior = document.activeElement;
    const actual = ++solicitud;
    detenerCamara();
    modal.classList.remove('hidden');
    reintentar.classList.add('hidden');
    estado.textContent = 'Abriendo cámara… Si se solicita, permití el acceso.';
    cancelar.focus();

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      errorCamara('La cámara no está disponible aquí. Abrí CalorIA por HTTPS en un navegador compatible o revisá los permisos de la app. No se abrirá la galería.');
      return;
    }
    try {
      // La cámara trasera es preferida, no obligatoria (también permite webcam).
      const nuevoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      if (actual !== solicitud) {
        nuevoStream.getTracks().forEach(track => track.stop());
        return;
      }
      stream = nuevoStream;
      const videoListo = () => {
        if (actual !== solicitud || !stream) return;
        capturar.disabled = video.readyState < 2 || !video.videoWidth || !video.videoHeight;
        if (!capturar.disabled) estado.textContent = 'Encuadrá el plato completo con buena luz. Al tomar la foto se enviará para analizar.';
      };
      video.onloadeddata = videoListo;
      video.oncanplay = videoListo;
      for (const track of stream.getVideoTracks()) {
        track.onended = () => {
          if (actual === solicitud) errorCamara('La cámara se interrumpió. Revisá los permisos y volvé a intentarlo.');
        };
      }
      video.srcObject = stream;
      await video.play();
      videoListo();
    } catch (error) {
      if (actual !== solicitud) return;
      const mensajes = {
        NotAllowedError: 'No se permitió usar la cámara. Habilitá el permiso de cámara para CalorIA en tu navegador o dispositivo y reintentá.',
        NotFoundError: 'No se encontró una cámara en este dispositivo.',
        NotReadableError: 'No se pudo iniciar la cámara. Cerrá otras aplicaciones que la estén usando y reintentá.'
      };
      errorCamara(mensajes[error.name] || 'No se pudo abrir la cámara. Revisá el permiso e intentá nuevamente. No se abrirá la galería.');
    }
  };

  window.capturarFoto = async () => {
    if (capturar.disabled || !stream || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    capturar.disabled = true;
    let dataUrl;
    try {
      const canvas = document.createElement('canvas');
      const escala = Math.min(1, 512 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * escala));
      canvas.height = Math.max(1, Math.round(video.videoHeight * escala));
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      if (!dataUrl.startsWith('data:image/jpeg;base64,')) throw new Error('Captura vacía');
    } catch (_) {
      errorCamara('No se pudo tomar la foto. Volvé a abrir la cámara e intentá nuevamente.');
      return;
    }
    // Liberar la cámara antes de subir la única foto que el usuario capturó.
    window.cerrarCamara();
    await analizarDataUrl(dataUrl);
  };

  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      window.cerrarCamara();
    } else if (event.key === 'Tab') {
      const controles = [cancelar, reintentar, capturar].filter(el => !el.disabled && !el.classList.contains('hidden'));
      const primero = controles[0];
      const ultimo = controles[controles.length - 1];
      if (event.shiftKey && document.activeElement === primero) {
        event.preventDefault();
        ultimo.focus();
      } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primero.focus();
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) window.cerrarCamara(false);
  });
  window.addEventListener('pagehide', () => window.cerrarCamara(false));
})();
