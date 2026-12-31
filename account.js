/* Loaded after index.html: integrates cloud accounts without uploading guest data automatically. */
let cuenta = null;
let clienteSupabase = null;
let autenticando = false;

function estadoCuenta(texto) {
  document.getElementById('sync-status').textContent = texto;
  document.getElementById('sync-status-modal').textContent = texto;
}
function mensajeAuth(texto) {
  document.getElementById('auth-message').textContent = texto;
}
function abrirCuenta() { document.getElementById('modal-cuenta').classList.remove('hidden'); }
function cerrarCuenta() { document.getElementById('modal-cuenta').classList.add('hidden'); }

function leerLocal(clave, respaldo) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? respaldo; } catch { return respaldo; }
}
function claveChat() { return cuenta?.user ? `${STORAGE_KEY_CHAT}:${cuenta.user.id}` : STORAGE_KEY_CHAT; }

function aplicarEstadoCuenta({ goal, meals, water }) {
  document.getElementById('fecha-hoy').textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  document.getElementById('fecha-hoy-desktop').textContent = document.getElementById('fecha-hoy').textContent;
  metaKcal = goal;
  comidas = meals.map(c => ({ ...c, imagen: c.imagen || crearBannerEjemplo('🍽️', 'Comida guardada', '#3f3f46', '#18181b') }));
  vasosAgua = water;
  renderizar();
}
function cambiarUsuario(user) {
  if (typeof cambioCuentaPago === 'function') cambioCuentaPago();
  versionChat++;
  enviandoChat = false;
  analisisPendiente = null;
  cerrarAnalisis();
  cerrarChatIA();
  cerrarConfig();
  cerrarConfirmarBorrar();
  document.getElementById('input-chat-ia').value = '';
  document.getElementById('chat-mensajes').innerHTML = '';
  document.getElementById('chat-typing').classList.add('hidden');
  document.getElementById('btn-enviar-chat').disabled = false;
  historialChat = leerLocal(claveChat(), []);
  document.getElementById('cuenta-email').textContent = user?.email || 'Sin sesión';
  document.getElementById('cuenta-form').classList.toggle('hidden', !!user);
  document.getElementById('cuenta-conectada').classList.toggle('hidden', !user);
  document.getElementById('btn-cuenta').textContent = user ? 'Mi cuenta' : 'Entrar / Crear cuenta';
  if (user) aplicarEstadoCuenta({ goal: 2000, meals: [], water: 0 });
  else aplicarEstadoCuenta({
    goal: leerLocal(STORAGE_KEY_META, 2000),
    meals: leerLocal(STORAGE_KEY_COMIDAS, []),
    water: leerLocal(STORAGE_KEY_AGUA, 0)
  });
}

async function persistirCambio(tipo, cambios) {
  if (autenticando) { showToast('Esperá a que termine el cambio de sesión.'); return false; }
  if (cuenta?.user) return cuenta.save(tipo, cambios);
  try {
    if (tipo === 'profile') {
      localStorage.setItem(STORAGE_KEY_META, cambios.goal);
      metaKcal = cambios.goal;
    } else {
      localStorage.setItem(STORAGE_KEY_COMIDAS, JSON.stringify(cambios.meals));
      localStorage.setItem(STORAGE_KEY_AGUA, cambios.water);
      comidas = cambios.meals;
      vasosAgua = cambios.water;
    }
    renderizar();
    return true;
  } catch {
    showToast('No se pudo guardar en este navegador. Revisá el espacio disponible.');
    return false;
  }
}

async function enviarCuenta(event) {
  event.preventDefault();
  if (!clienteSupabase || autenticando) return;
  const action = event.submitter?.value || 'login';
  const email = document.getElementById('auth-email').value.trim();
  const passwordInput = document.getElementById('auth-password');
  const password = passwordInput.value;
  autenticando = true;
  mensajeAuth('Conectando…');
  try {
    const result = action === 'signup'
      ? await clienteSupabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + '/' } })
      : await clienteSupabase.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    passwordInput.value = '';
    mensajeAuth(result.data.session ? 'Sesión iniciada.' : 'Revisá tu email para confirmar el registro. Después iniciá sesión.');
    if (result.data.session) {
      cuenta.setSession(result.data.session);
      await cuenta.refresh();
    }
  } catch {
    passwordInput.value = '';
    mensajeAuth('No se pudo completar. Revisá email, contraseña, confirmación de correo y conexión. Si creás una cuenta, usá al menos 8 caracteres y respetá las reglas de Supabase.');
  } finally { autenticando = false; }
}
async function salirCuenta() {
  if (!clienteSupabase || autenticando || cuenta.busy) return;
  autenticando = true;
  try {
    const { error } = await clienteSupabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    cuenta.setSession(null);
    mensajeAuth('Sesión cerrada en este dispositivo.');
  } catch { estadoCuenta('No se pudo cerrar la sesión. Reintentá con conexión.'); }
  finally { autenticando = false; }
}
async function actualizarCuenta() {
  if (!cuenta?.user || autenticando) return;
  await cuenta.refresh();
}
async function importarLocal() {
  if (!cuenta?.ready || cuenta.busy || !cuenta.user) return;
  if (comidas.length || vasosAgua) {
    estadoCuenta('La cuenta ya tiene datos hoy. No se importó nada para evitar duplicados.');
    return;
  }
  if (!window.confirm('¿Estos datos locales te pertenecen y corresponden a hoy? Se copiarán comidas y agua (sin fotos) a esta cuenta. La meta se configura por separado.')) return;
  try {
    const meals = CaloriaSync.cleanMeals(leerLocal(STORAGE_KEY_COMIDAS, []));
    const water = Number(leerLocal(STORAGE_KEY_AGUA, 0));
    await cuenta.save('day', { meals, water });
  } catch { estadoCuenta('No se pudieron importar los datos locales. El original sigue en este navegador.'); }
}

async function iniciarCuenta() {
  try {
    const response = await fetch('/api/config');
    if (!response.ok) throw new Error('Falta completar la configuración de Supabase. Podés seguir en modo local.');
    const config = await response.json();
    if (!window.supabase?.createClient) throw new Error('No se cargó Supabase. Revisá tu conexión y recargá.');
    clienteSupabase = window.supabase.createClient(config.url, config.publishableKey);
    cuenta = new CaloriaSync.Controller(clienteSupabase, { status: estadoCuenta, account: cambiarUsuario, state: aplicarEstadoCuenta });
    // No asynchronous Supabase operations inside the auth callback (SDK lock).
    clienteSupabase.auth.onAuthStateChange((_event, session) => {
      cuenta.setSession(session);
      if (session) setTimeout(() => { if (!cuenta.ready) cuenta.refresh(); }, 0);
    });
    const { data, error } = await clienteSupabase.auth.getSession();
    if (error) throw new Error('No se pudo recuperar la sesión. Revisá la conexión.');
    cuenta.setSession(data.session);
    if (data.session) {
      await cuenta.refresh();
      if (typeof actualizarSuscripcion === 'function') await actualizarSuscripcion();
    }
    else estadoCuenta('Modo local: iniciá sesión para sincronizar entre dispositivos.');
    document.querySelectorAll('[data-auth-submit]').forEach(button => { button.disabled = false; });
    mensajeAuth('Usá tu email y contraseña. Tus datos se guardan separados de otras cuentas.');
    window.addEventListener('focus', () => { if (cuenta?.user && !autenticando) cuenta.refresh(); });
  } catch (error) {
    estadoCuenta(error.message || 'No se pudo iniciar la sincronización. Recargá para reintentar.');
    mensajeAuth('Configuración pendiente: falta la clave publicable en Vercel o el SQL en Supabase. No uses una clave secreta ni service_role.');
  }
}
iniciarCuenta();
