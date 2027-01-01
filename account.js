/* Loaded after index.html: integrates cloud accounts without uploading guest data automatically. */
let cuenta = null;
let clienteSupabase = null;
let autenticando = false;
// Capture only the flow type before the SDK consumes URL fragments. Never store tokens here.
const { tipoRetorno, errorRetorno } = (() => {
  const params = new URLSearchParams(window.location.hash.slice(1));
  return { tipoRetorno: params.get('type'), errorRetorno: params.has('error') || params.has('error_code') };
})();
let flujoAuthBloqueado = tipoRetorno === 'signup' || tipoRetorno === 'recovery' || errorRetorno;
let sesionRecuperacion = false;
let recuperandoClave = false;
let avisarSesionRecuperacion;
const esperaSesionRecuperacion = new Promise(resolve => { avisarSesionRecuperacion = resolve; });


function estadoCuenta(texto) {
  document.getElementById('sync-status-modal').textContent = texto;
}
function mensajeAuth(texto) {
  document.getElementById('auth-message').textContent = texto;
}
function abrirCuenta() { document.getElementById('modal-cuenta').classList.remove('hidden'); }
function cerrarCuenta() {
  if (flujoAuthBloqueado) return;
  ocultarClaves();
  document.getElementById('modal-cuenta').classList.add('hidden');
}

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
  cerrarCamara(false);
  cerrarHistorial(false);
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
  document.getElementById('cuenta-titulo').textContent = user ? 'Mi cuenta' : 'Iniciar sesión';
  document.getElementById('auth-forgot').classList.toggle('hidden', !!user);
  document.getElementById('cuenta-billing').open = false;
  document.getElementById('cuenta-opciones').open = false;
  mensajeAuth('');
  document.getElementById('cuenta-form').classList.toggle('hidden', !!user);
  document.getElementById('cuenta-conectada').classList.toggle('hidden', !user);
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
  if (!clienteSupabase || autenticando || flujoAuthBloqueado) return;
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
    ocultarClaves();
    mensajeAuth(result.data.session ? '' : 'Revisá tu email para confirmar el registro. Después iniciá sesión.');
    if (result.data.session) {
      cuenta.setSession(result.data.session);
      await cuenta.refresh();
    }
  } catch {
    passwordInput.value = '';
    mensajeAuth('No se pudo completar. Revisá email, contraseña, confirmación de correo y conexión. Si creás una cuenta, usá al menos 8 caracteres y respetá las reglas de Supabase.');
  } finally { autenticando = false; ocultarClaves(); }
}
async function salirCuenta() {
  if (!clienteSupabase || autenticando || cuenta.busy) return;
  autenticando = true;
  try {
    const { error } = await clienteSupabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    cuenta.setSession(null);
    ocultarClaves();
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

function alternarClave(button) {
  const input = document.getElementById(button.dataset.passwordToggle);
  if (!input) return;
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(visible));
  button.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
  button.innerHTML = '<i data-lucide="' + (visible ? 'eye-off' : 'eye') + '" class="w-5 h-5" aria-hidden="true"></i>';
  lucide.createIcons();
}
function ocultarClaves() {
  document.querySelectorAll('[data-password-toggle]').forEach(button => {
    const input = document.getElementById(button.dataset.passwordToggle);
    input.type = 'password';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', 'Mostrar contraseña');
    button.innerHTML = '<i data-lucide="eye" class="w-5 h-5" aria-hidden="true"></i>';
  });
  lucide.createIcons();
}
function limpiarRetornoAuth() {
  // Only remove the auth callback fragment; keep ordinary links and query parameters intact.
  if (tipoRetorno || errorRetorno) window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
}
function mostrarIngreso(texto, email = '') {
  document.getElementById('cuenta-titulo').textContent = 'Iniciar sesión';
  document.getElementById('cuenta-form').classList.remove('hidden');
  document.getElementById('recovery-form').classList.add('hidden');
  document.getElementById('auth-forgot').classList.remove('hidden');
  document.getElementById('cuenta-billing').classList.remove('hidden');
  if (email) document.getElementById('auth-email').value = email;
  document.getElementById('auth-password').value = '';
  ocultarClaves();
  abrirCuenta();
  mensajeAuth(texto);
  document.getElementById('auth-email').focus();
}
function mostrarRecuperacion() {
  flujoAuthBloqueado = true;
  document.getElementById('cuenta-titulo').textContent = 'Crear nueva contraseña';
  document.getElementById('cuenta-form').classList.add('hidden');
  document.getElementById('recovery-form').classList.remove('hidden');
  document.getElementById('auth-forgot').classList.add('hidden');
  document.getElementById('cuenta-billing').classList.add('hidden');
  document.getElementById('cuenta-conectada').classList.add('hidden');
  abrirCuenta();
  mensajeAuth('Enlace de recuperación verificado. Ingresá y repetí tu nueva contraseña.');
  document.getElementById('recovery-password').focus();
}
async function recuperarClave() {
  if (!clienteSupabase) { mensajeAuth('No se pudo conectar. Recargá la página y reintentá.'); return; }
  if (autenticando || recuperandoClave || flujoAuthBloqueado) return;
  const input = document.getElementById('auth-email');
  if (!input.reportValidity() || !input.value.trim()) return;
  recuperandoClave = true;
  document.getElementById('auth-forgot').disabled = true;
  mensajeAuth('Solicitando enlace de recuperación…');
  try {
    const { error } = await clienteSupabase.auth.resetPasswordForEmail(input.value.trim(), { redirectTo: window.location.origin + '/' });
    if (error) throw error;
    // Same text whether or not an account exists; do not reveal membership.
    mensajeAuth('Si existe una cuenta con ese email, recibirás un enlace para recuperar la contraseña. Revisá también spam.');
  } catch {
    mensajeAuth('No se pudo enviar el enlace. Revisá conexión y email, o esperá unos minutos antes de reintentar.');
  } finally {
    recuperandoClave = false;
    document.getElementById('auth-forgot').disabled = false;
  }
}
async function guardarNuevaClave(event) {
  event.preventDefault();
  if (!clienteSupabase || !sesionRecuperacion || autenticando) return;
  const input = document.getElementById('recovery-password');
  const confirm = document.getElementById('recovery-confirm');
  if (input.value.length < 8 || input.value.length > 128) { mensajeAuth('Usá entre 8 y 128 caracteres.'); return; }
  if (input.value !== confirm.value) { mensajeAuth('Las contraseñas no coinciden.'); return; }
  autenticando = true;
  document.getElementById('recovery-save').disabled = true;
  mensajeAuth('Guardando nueva contraseña…');
  try {
    const { error } = await clienteSupabase.auth.updateUser({ password: input.value });
    if (error) throw error;
    input.value = '';
    confirm.value = '';
    // Outside the auth callback to avoid SDK locks. The SDK decides session validity.
    const { error: signOutError } = await clienteSupabase.auth.signOut({ scope: 'local' });
    if (signOutError) {
      mensajeAuth('Contraseña actualizada, pero no se pudo cerrar la sesión de recuperación. Recargá e iniciá sesión con la nueva contraseña.');
      return;
    }
    cuenta.setSession(null);
    sesionRecuperacion = false;
    flujoAuthBloqueado = false;
    limpiarRetornoAuth();
    mostrarIngreso('Contraseña actualizada. Iniciá sesión con tu email y la nueva contraseña.');
  } catch {
    mensajeAuth('No se pudo actualizar. El enlace puede haber vencido o la contraseña no cumple las reglas de Supabase. Solicitá un nuevo enlace si hace falta.');
  } finally {
    input.value = '';
    confirm.value = '';
    ocultarClaves();
    autenticando = false;
    document.getElementById('recovery-save').disabled = false;
  }
}

async function salirRecuperacion() {
  if (autenticando || !clienteSupabase) return;
  autenticando = true;
  try {
    const { error } = await clienteSupabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    cuenta.setSession(null);
    sesionRecuperacion = false;
    flujoAuthBloqueado = false;
    document.getElementById('recovery-password').value = '';
    document.getElementById('recovery-confirm').value = '';
    limpiarRetornoAuth();
    mostrarIngreso('Ingresá con tu email y contraseña, o solicitá un nuevo enlace de recuperación.');
  } catch { mensajeAuth('No se pudo cerrar la recuperación. Revisá conexión y reintentá.'); }
  finally { autenticando = false; }
}

async function iniciarCuenta() {
  try {
    const response = await fetch('/api/config');
    if (!response.ok) throw new Error('Falta completar la configuración de Supabase.');
    const config = await response.json();
    if (!window.supabase?.createClient) throw new Error('No se cargó Supabase. Revisá tu conexión y recargá.');
    clienteSupabase = window.supabase.createClient(config.url, config.publishableKey);
    cuenta = new CaloriaSync.Controller(clienteSupabase, { status: estadoCuenta, account: cambiarUsuario, state: aplicarEstadoCuenta });
    // Never await Supabase methods inside this callback (SDK lock).
    clienteSupabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) {
        sesionRecuperacion = true;
        avisarSesionRecuperacion();
        mostrarRecuperacion();
        return;
      }
      if (flujoAuthBloqueado) return;
      cuenta.setSession(session);
      if (session) setTimeout(() => { if (!cuenta.ready) cuenta.refresh(); }, 0);
    });
    const { data, error } = await clienteSupabase.auth.getSession();
    if (error) throw new Error('No se pudo recuperar la sesión. El enlace puede haber vencido.');
    document.querySelectorAll('[data-auth-submit]').forEach(button => { button.disabled = false; });
    window.addEventListener('focus', () => { if (cuenta?.user && !autenticando && !flujoAuthBloqueado) cuenta.refresh(); });
    if (flujoAuthBloqueado) {
      // The SDK emits PASSWORD_RECOVERY on a timer after initialization/getSession.
      if (tipoRetorno === 'recovery' && data.session && !sesionRecuperacion) {
        await Promise.race([esperaSesionRecuperacion, new Promise(resolve => setTimeout(resolve, 3000))]);
      }
      if (sesionRecuperacion && data.session) {
        limpiarRetornoAuth();
        mostrarRecuperacion();
        return;
      }
      const email = data.session?.user?.email || '';
      if (data.session) {
        const { error: signOutError } = await clienteSupabase.auth.signOut({ scope: 'local' });
        if (signOutError) throw new Error('No se pudo finalizar la confirmación. Recargá y volvé a intentar.');
      }
      cuenta.setSession(null);
      flujoAuthBloqueado = false;
      limpiarRetornoAuth();
      mostrarIngreso(tipoRetorno === 'signup' && data.session && !errorRetorno
        ? 'Email confirmado. Ingresá tu email y contraseña para entrar.'
        : 'El enlace no es válido o ya venció. Iniciá sesión o solicitá un nuevo enlace de recuperación.', email);
      return;
    }
    cuenta.setSession(data.session);
    if (data.session) {
      await cuenta.refresh();
      if (typeof actualizarSuscripcion === 'function') await actualizarSuscripcion();
    } else estadoCuenta('Iniciá sesión para usar tu cuenta y sincronizar.');
    mensajeAuth(cuenta?.user ? '' : 'Ingresá con tu email y contraseña.');
  } catch (error) {
    estadoCuenta(error.message || 'No se pudo iniciar la sincronización. Recargá para reintentar.');
    mensajeAuth('No se pudo abrir la cuenta. Revisá la configuración de Supabase o pedí un enlace nuevo si el anterior venció.');
    if (flujoAuthBloqueado && !sesionRecuperacion) {
      flujoAuthBloqueado = false;
      limpiarRetornoAuth();
      mostrarIngreso('El enlace no se pudo verificar o venció. Iniciá sesión o solicitá otro enlace de recuperación.');
    }
  }
}
iniciarCuenta();
