let comprobandoPago = false;
let operandoPago = false;
let accesoPago = false;
let versionPago = 0;
let vencimientoPrueba = null;
let temporizadorPrueba = null;

function avisoPago(texto) {
  document.getElementById('billing-status').textContent = texto;
  document.getElementById('paywall-alerta').textContent = texto;
  document.getElementById('paywall-alerta').classList.remove('hidden');
  document.getElementById('billing-status-modal').textContent = texto;
  document.getElementById('access-status').textContent = texto;
}
function mostrarAccesoPago(active) {
  accesoPago = active;
  document.getElementById('pantalla-paywall').classList.toggle('hidden', active);
  document.getElementById('app-principal').classList.toggle('hidden', !active);
  if (!active) { cerrarCamara(false); cerrarChatIA(); cerrarAnalisis(); cerrarConfig(); cerrarConfirmarBorrar(); }
}
function cambioCuentaPago() {
  versionPago++;
  clearTimeout(temporizadorPrueba);
  vencimientoPrueba = null;
  comprobandoPago = false;
  mostrarAccesoPago(false);
  avisoPago(cuenta?.user ? 'Verificando tu suscripción…' : 'Creá tu cuenta o iniciá sesión para probar 24 horas sin tarjeta.');
  if (cuenta?.user) setTimeout(() => actualizarSuscripcion(), 0);
}
async function cabecerasCuenta() {
  if (!clienteSupabase) throw new Error('Falta configurar Supabase.');
  const { data, error } = await clienteSupabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Iniciá sesión antes de continuar.');
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token };
}
async function apiPago(path, method = 'GET', body) {
  const response = await fetch(path, {
    method, headers: await cabecerasCuenta(), ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'No se pudo confirmar la operación. Actualizá antes de reintentar.');
  return data;
}
async function actualizarSuscripcion() {
  if (typeof flujoAuthBloqueado !== 'undefined' && flujoAuthBloqueado) return;
  if (!cuenta?.user) { abrirCuenta(); avisoPago('Primero iniciá sesión y confirmá tu email.'); return; }
  if (comprobandoPago || operandoPago) return;
  const version = versionPago;
  comprobandoPago = true;
  try {
    const data = await apiPago('/api/estado-suscripcion');
    if (version !== versionPago) return;
    clearTimeout(temporizadorPrueba);
    vencimientoPrueba = data.status === 'trial' ? Date.parse(data.trial_until) : null;
    mostrarAccesoPago(data.active === true);
    if (data.active) {
      if (data.status === 'trial') {
        avisoPago('Prueba gratuita activa hasta ' + new Date(data.trial_until).toLocaleString('es-AR') + '. Sin tarjeta ni cobro automático.');
        temporizadorPrueba = setTimeout(() => { mostrarAccesoPago(false); actualizarSuscripcion(); }, Math.max(0, vencimientoPrueba - Date.now()));
      } else avisoPago('Pago verificado. Acceso hasta ' + new Date(data.paid_until).toLocaleString('es-AR') + (data.status === 'cancelled' ? '. Renovación cancelada.' : '.'));
      cerrarCuenta();
    } else {
      const messages = {
        none: 'La prueba de 24 horas desde tu registro finalizó. Para continuar, suscribite con Mercado Pago.',
        pending: 'Completá la autorización en Mercado Pago y esperá la aprobación del primer cobro. Después tocá Ya pagué.',
        authorized: 'El medio de pago está autorizado, pero todavía no se confirmó un cobro aprobado vigente. Volvé a verificar en unos minutos.',
        cancelled: 'La renovación está cancelada y no hay un período pagado vigente.',
        paused: 'La suscripción está pausada. Revisala en Mercado Pago.',
        review_required: 'La creación quedó pendiente de revisión. Contactá al administrador antes de reintentar para evitar cobros duplicados.'
      };
      avisoPago(messages[data.status] || 'No hay un pago aprobado vigente.');
    }
  } catch (error) {
    if (version === versionPago) { mostrarAccesoPago(false); avisoPago(error.message); }
  } finally { if (version === versionPago) comprobandoPago = false; }
}
async function iniciarSuscripcionMercadoPago() {
  if (!cuenta?.user) { abrirCuenta(); avisoPago('Primero creá tu cuenta o iniciá sesión. Usá el email de tu cuenta de Mercado Pago.'); return; }
  if (operandoPago || comprobandoPago) return;
  if (vencimientoPrueba > Date.now()) { avisoPago('Tu prueba sigue activa. No necesitás suscribirte ni autorizar cobros ahora.'); return; }
  if (!window.confirm('Suscripción recurrente: $12.000 ARS cada 30 días. Mercado Pago pedirá tu autorización y medio de pago. Podés cancelar la renovación desde Mi cuenta. ¿Continuar?')) return;
  const version = versionPago;
  operandoPago = true;
  document.getElementById('btn-suscribirme-mp').disabled = true;
  avisoPago('Preparando checkout. No repitas la operación…');
  try {
    const data = await apiPago('/api/crear-suscripcion', 'POST', {});
    if (version !== versionPago) return;
    const url = new URL(data.init_point);
    if (url.protocol !== 'https:' || url.hostname !== 'www.mercadopago.com.ar' || url.pathname !== '/subscriptions/checkout') throw new Error('Mercado Pago no devolvió un checkout válido.');
    window.location.assign(url.href);
  } catch (error) { if (version === versionPago) avisoPago(error.message); }
  finally {
    operandoPago = false;
    document.getElementById('btn-suscribirme-mp').disabled = false;
  }
}
async function cancelarSuscripcion() {
  if (!cuenta?.user) { abrirCuenta(); avisoPago('Iniciá sesión para gestionar tu suscripción.'); return; }
  if (operandoPago || comprobandoPago) return;
  if (!window.confirm('¿Cancelar definitivamente la renovación? No habrá nuevos ciclos de cobro; un cobro en curso puede continuar. El período ya pagado se mantiene hasta vencer salvo reembolso o contracargo.')) return;
  const version = versionPago;
  operandoPago = true;
  try {
    const result = await apiPago('/api/cancelar-suscripcion', 'POST', { confirm: true });
    if (version === versionPago) avisoPago(result.message);
  } catch (error) { if (version === versionPago) avisoPago(error.message); }
  finally { operandoPago = false; }
}
window.addEventListener('focus', () => { if (cuenta?.user) actualizarSuscripcion(); });
mostrarAccesoPago(false);
