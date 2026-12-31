// All identity, price and entitlement decisions run here, never from browser claims.
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const AMOUNT = 12000;
const PERIOD = 30 * 86400000;
function authSettings() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !publicKey.startsWith('sb_publishable_')) {
    throw new HttpError(503, 'Falta completar la configuración de Supabase.');
  }
  return { url: url.replace(/\/$/, ''), publicKey };
}
function settings() {
  const auth = authSettings();
  const secret = process.env.SUPABASE_SECRET_KEY || '';
  const mp = process.env.MERCADOPAGO_ACCESS_TOKEN || '';
  const site = process.env.APP_URL || 'https://calorias-mu-three.vercel.app';
  if (!secret.startsWith('sb_secret_') || !mp || !/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?\/?$/.test(site)) {
    throw new HttpError(503, 'Falta completar la configuración de Supabase y Mercado Pago.');
  }
  return { ...auth, secret, mp, site: site.replace(/\/$/, '') };
}
function trialAccess(user, now = Date.now()) {
  // Auth server created_at is authoritative. Never use user_metadata or browser dates.
  const start = typeof user.created_at === 'string' ? Date.parse(user.created_at) : NaN;
  const end = start + 86400000;
  if (!Number.isFinite(start) || start > now || !user.email_confirmed_at || user.is_anonymous === true) return null;
  return now < end ? { active: true, status: 'trial', trial_until: new Date(end).toISOString(), can_cancel: false } : null;
}
async function accountAccess(req) {
  const user = await userFrom(req, authSettings());
  const trial = trialAccess(user);
  if (trial) return { user, access: trial };
  const config = settings();
  const row = await record(config, user.id);
  return { user, access: await entitlement(config, row) };
}

async function jsonFetch(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
  let data;
  try { data = await response.json(); } catch { data = null; }
  return { response, data };
}
async function userFrom(req, config = authSettings()) {
  const token = req.headers.authorization;
  if (typeof token !== 'string' || !/^Bearer [A-Za-z0-9._-]+$/.test(token) || token.length > 8192) throw new HttpError(401, 'Iniciá sesión con tu email y contraseña.');
  const { response, data } = await jsonFetch(config.url + '/auth/v1/user', { headers: { apikey: config.publicKey, Authorization: token } });
  if (!response.ok || !data?.id || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.id) || !data.email_confirmed_at || typeof data.email !== 'string') throw new HttpError(401, 'Iniciá sesión y confirmá tu email.');
  return data;
}
async function db(config, path = '', options = {}) {
  const { response, data } = await jsonFetch(config.url + '/rest/v1/caloria_subscriptions' + path, {
    ...options,
    headers: { apikey: config.secret, 'Content-Type': 'application/json', Prefer: 'return=representation', ...options.headers }
  });
  if (!response.ok) throw new HttpError(response.status === 409 ? 409 : 503, response.status === 409 ? 'Ya hay una solicitud de suscripción en curso. Actualizá antes de reintentar.' : 'No se pudo consultar el registro de suscripciones. Verificá el SQL y la conexión.');
  return data;
}
async function mpRequest(config, path, options = {}) {
  const { response, data } = await jsonFetch('https://api.mercadopago.com' + path, {
    ...options,
    headers: { Authorization: `Bearer ${config.mp}`, 'Content-Type': 'application/json' }
  });
  if (!response.ok) throw new HttpError(502, 'Mercado Pago no confirmó la operación. Revisá el estado antes de reintentar.');
  return data;
}
function ownedSubscription(sub, row, config) {
  const recurring = sub?.auto_recurring;
  return sub?.id === row.preapproval_id && sub.external_reference === row.reference &&
    sub.back_url === config.site + '/' && recurring?.currency_id === 'ARS' &&
    Number(recurring.transaction_amount) === AMOUNT && Number(recurring.frequency) === 30 && recurring.frequency_type === 'days';
}
function checkoutUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'www.mercadopago.com.ar' && url.pathname === '/subscriptions/checkout' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
async function record(config, userId) {
  const rows = await db(config, '?user_id=eq.' + encodeURIComponent(userId) + '&select=*');
  return rows?.[0] || null;
}
async function subscription(config, row) {
  const sub = await mpRequest(config, '/preapproval/' + encodeURIComponent(row.preapproval_id));
  if (!ownedSubscription(sub, row, config)) throw new HttpError(403, 'La suscripción no coincide con esta cuenta o con el precio configurado.');
  return sub;
}
async function entitlement(config, row) {
  if (!row) return { active: false, status: 'none' };
  if (!row.preapproval_id) return { active: false, status: 'review_required' };
  const sub = await subscription(config, row);
  if (!['authorized', 'cancelled', 'paused'].includes(sub.status)) return { active: false, status: sub.status || 'pending', init_point: checkoutUrl(sub.init_point) };
  if (sub.status === 'paused') return { active: false, status: 'paused' };
  // Authorization is NOT payment. Only a verified, unrefunded approved payment grants time.
  let offset = 0, charges = [], total = Infinity;
  while (offset < total && offset < 1500) {
    const page = await mpRequest(config, '/authorized_payments/search?preapproval_id=' + encodeURIComponent(sub.id) + '&limit=15&offset=' + offset);
    if (!Array.isArray(page.results) || !Number.isFinite(page.paging?.total)) throw new HttpError(502, 'No se pudieron verificar los cobros.');
    charges.push(...page.results);
    offset += page.results.length;
    total = page.paging.total;
    if (!page.results.length) break;
  }
  if (offset < total) throw new HttpError(503, 'Se requiere revisar el historial de cobros.');
  const now = Date.now();
  let until = 0;
  for (const charge of charges) {
    if (charge.preapproval_id !== sub.id || charge.payment?.status !== 'approved' || !charge.payment.id) continue;
    const debit = Date.parse(charge.debit_date);
    if (!Number.isFinite(debit) || debit > now || debit + PERIOD <= now) continue;
    const payment = await mpRequest(config, '/v1/payments/' + encodeURIComponent(String(charge.payment.id)));
    const approved = Date.parse(payment.date_approved);
    if (String(payment.id) !== String(charge.payment.id) || payment.status !== 'approved' || Number(payment.transaction_amount) !== AMOUNT || payment.currency_id !== 'ARS' || Number(payment.transaction_amount_refunded || 0) !== 0 || !Number.isFinite(approved) || approved > now) continue;
    until = Math.max(until, debit + PERIOD);
  }
  return { active: until > now, status: sub.status, paid_until: until ? new Date(until).toISOString() : null, can_cancel: sub.status !== 'cancelled' };
}
async function requirePaid(req) {
  const { user, access } = await accountAccess(req);
  if (!access.active) throw new HttpError(402, 'Tu prueba gratuita terminó. Necesitás un pago aprobado vigente para continuar.');
  return user;
}
function failure(res, error) {
  return res.status(error instanceof HttpError ? error.status : 503).json({ error: error instanceof HttpError ? error.message : 'No se pudo confirmar la operación. Actualizá el estado antes de reintentar.' });
}
function guard(req, res, method) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== method) { res.setHeader('Allow', method); throw new HttpError(405, 'Método no permitido.'); }
  if (req.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Solicitud de otro sitio no permitida.');
}
module.exports = { HttpError, AMOUNT, authSettings, trialAccess, accountAccess, settings, userFrom, db, mpRequest, checkoutUrl, record, subscription, entitlement, requirePaid, failure, guard };
