/* PNGs are generated locally: no photos, account identifiers or network requests. */
let generandoHistorial = false;
let archivosHistorial = [];

function cerrarHistorial(devolverFoco = true) {
  document.getElementById('modal-historial').classList.add('hidden');
  document.getElementById('historial-imagenes').replaceChildren();
  archivosHistorial.forEach(archivo => URL.revokeObjectURL(archivo.url));
  archivosHistorial = [];
  if (devolverFoco) document.getElementById('btn-historial').focus();
}

function lineasHistorial(ctx, texto, ancho) {
  const lineas = [];
  let linea = '';
  // Character wrapping also handles names without spaces and emoji code points.
  for (const letra of Array.from(String(texto).replace(/\s+/gu, ' ').trim())) {
    if (linea && ctx.measureText(linea + letra).width > ancho) {
      lineas.push(linea);
      linea = '';
    }
    linea += letra;
  }
  if (linea || !lineas.length) lineas.push(linea);
  return lineas;
}

function crearImagenHistorial(datos, pagina, paginas) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear la imagen.');
  ctx.font = 'bold 26px sans-serif';
  const filas = datos.comidas.slice(pagina * 10, (pagina + 1) * 10).map(comida => {
    const lineas = lineasHistorial(ctx, comida.nombre, 772);
    return { comida, lineas, alto: 98 + lineas.length * 34 };
  });
  canvas.height = 660 + filas.reduce((alto, fila) => alto + fila.alto, 0);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texto = (valor, x, y, tamano = 24, color = '#fafafa', negrita = false) => {
    ctx.font = `${negrita ? 'bold ' : ''}${tamano}px sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(String(valor), x, y);
  };
  const numero = valor => Math.round(valor).toLocaleString('es-AR');
  texto('CalorIA · Historial del día', 48, 72, 36, '#a3e635', true);
  texto(datos.fecha, 48, 116, 24, '#a1a1aa');
  ctx.fillStyle = '#18181b';
  ctx.fillRect(32, 150, 836, 290);
  texto(`${numero(datos.totales.calorias)} kcal`, 56, 214, 44, '#fafafa', true);
  texto(`Objetivo diario: ${numero(datos.meta)} kcal`, 56, 257, 24, '#a1a1aa');
  texto(`Proteínas: ${numero(datos.totales.proteinas)} g`, 56, 304, 24, '#7dd3fc');
  texto(`Carbohidratos: ${numero(datos.totales.carbohidratos)} g`, 56, 348, 24, '#fcd34d');
  texto(`Grasas: ${numero(datos.totales.grasas)} g`, 56, 392, 24, '#fda4af');
  texto(`Agua: ${datos.agua} vasos · ${(datos.agua * 0.25).toLocaleString('es-AR')} L`, 48, 488, 26, '#7dd3fc', true);
  texto(`Comidas registradas: ${datos.comidas.length}`, 48, 540, 26, '#fafafa', true);
  let y = 570;
  if (!filas.length) texto('Todavía no registraste comidas este día.', 48, y + 28, 24, '#a1a1aa');
  for (const { comida, lineas, alto } of filas) {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(32, y, 836, alto - 12);
    texto(comida.hora || 'Sin hora', 56, y + 30, 20, '#a1a1aa');
    lineas.forEach((linea, i) => texto(linea, 56, y + 68 + i * 34, 26, '#fafafa', true));
    texto(`${numero(comida.calorias)} kcal   ·   P: ${numero(comida.proteinas)} g   C: ${numero(comida.carbohidratos)} g   G: ${numero(comida.grasas)} g`, 56, y + alto - 30, 21, '#a3e635');
    y += alto;
  }
  texto(`Valores orientativos · Página ${pagina + 1} de ${paginas}`, 48, canvas.height - 30, 20, '#a1a1aa');
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error('No se pudo generar el PNG.'));
  }, 'image/png'));
}

async function descargarHistorialDia() {
  if (generandoHistorial) return;
  if (autenticando || (cuenta?.user && (!cuenta.ready || cuenta.busy))) {
    showToast('Esperá a que terminen de cargar o guardarse tus datos.');
    return;
  }
  if (cuenta?.user && cuenta.day !== CaloriaSync.localDay()) {
    await actualizarCuenta();
    showToast('Cambió el día. Revisá los datos y volvé a descargar.');
    return;
  }
  const epoch = cuenta?.epoch;
  const boton = document.getElementById('btn-historial');
  generandoHistorial = true;
  boton.disabled = true;
  cerrarHistorial(false);
  const nuevos = [];
  try {
    const dia = CaloriaSync.localDay();
    const datos = {
      fecha: new Date(`${dia}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }),
      comidas: comidas.map(comida => ({ ...comida })),
      meta: metaKcal,
      agua: vasosAgua
    };
    datos.totales = Object.fromEntries(['calorias', 'proteinas', 'carbohidratos', 'grasas'].map(clave => [clave, datos.comidas.reduce((suma, comida) => suma + (comida[clave] || 0), 0)]));
    // Bound image dimensions on mobile, including the maximum 100 meals/day.
    const paginas = Math.max(1, Math.ceil(datos.comidas.length / 10));
    for (let pagina = 0; pagina < paginas; pagina++) {
      const blob = await crearImagenHistorial(datos, pagina, paginas);
      const nombre = `CalorIA-${dia}${paginas > 1 ? `-${pagina + 1}` : ''}.png`;
      nuevos.push({ blob, nombre, url: URL.createObjectURL(blob) });
    }
    if (epoch !== cuenta?.epoch) return;
    archivosHistorial = nuevos;
    const contenedor = document.getElementById('historial-imagenes');
    for (const archivo of archivosHistorial) {
      const grupo = document.createElement('div');
      grupo.className = 'space-y-3';
      const imagen = document.createElement('img');
      imagen.src = archivo.url;
      imagen.alt = `Historial del día, ${archivo.nombre}`;
      imagen.className = 'w-full rounded-xl border border-zinc-700';
      const enlace = document.createElement('a');
      enlace.href = archivo.url;
      enlace.download = archivo.nombre;
      enlace.textContent = paginas > 1 ? `Descargar PNG ${archivosHistorial.indexOf(archivo) + 1} de ${paginas}` : 'Descargar PNG';
      enlace.className = 'block text-center rounded-xl bg-lime-400 text-zinc-950 px-4 py-3 font-bold text-sm';
      grupo.append(imagen, enlace);
      const fichero = typeof File === 'function' ? new File([archivo.blob], archivo.nombre, { type: 'image/png' }) : null;
      if (fichero && navigator.canShare?.({ files: [fichero] }) && navigator.share) {
        const compartir = document.createElement('button');
        compartir.textContent = 'Compartir / Guardar en Fotos';
        compartir.className = 'w-full rounded-xl border border-zinc-600 px-4 py-3 text-sm';
        compartir.onclick = async () => {
          try {
            await navigator.share({ files: [fichero] });
          } catch (error) {
            if (error.name !== 'AbortError') document.getElementById('historial-estado').textContent = 'No se pudo compartir. Usá Descargar PNG.';
          }
        };
        grupo.append(compartir);
      }
      contenedor.append(grupo);
    }
    document.getElementById('historial-estado').textContent = paginas > 1 ? `Tu historial ocupa ${paginas} imágenes. Descargá cada una para conservar el día completo.` : 'Tu imagen está lista para descargar.';
    document.getElementById('modal-historial').classList.remove('hidden');
    document.getElementById('historial-modal-titulo').focus();
  } catch {
    cerrarHistorial(false);
    showToast('No se pudo generar la imagen. Intentá de nuevo.');
  } finally {
    nuevos.filter(archivo => !archivosHistorial.includes(archivo)).forEach(archivo => URL.revokeObjectURL(archivo.url));
    generandoHistorial = false;
    boton.disabled = false;
  }
}

document.getElementById('modal-historial').addEventListener('keydown', event => {
  if (event.key === 'Escape') cerrarHistorial();
  if (event.key !== 'Tab') return;
  const controles = [...event.currentTarget.querySelectorAll('button, a[href]')];
  const primero = controles[0];
  const ultimo = controles[controles.length - 1];
  if (event.shiftKey && (document.activeElement === primero || document.activeElement.id === 'historial-modal-titulo')) {
    event.preventDefault();
    ultimo.focus();
  } else if (!event.shiftKey && document.activeElement === ultimo) {
    event.preventDefault();
    primero.focus();
  }
});
