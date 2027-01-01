const { randomUUID } = require('node:crypto');
const billing = require('../lib/billing');
module.exports = async function handler(req, res) {
  try {
    billing.guard(req, res, 'POST');
    if ((req.headers['content-type'] || '').split(';')[0] !== 'application/json') throw new billing.HttpError(415, 'Usá application/json.');
    const config = billing.settings();
    const user = await billing.userFrom(req, config);
    // A preview must never initiate an actual charge. Enable deliberately after test setup.
    if (process.env.BILLING_ENABLED !== 'true' || process.env.VERCEL_ENV !== 'production') throw new billing.HttpError(503, 'Los cobros todavía no están habilitados en este entorno.');
    const existing = await billing.record(config, user.id);
    if (existing) {
      if (!existing.preapproval_id) throw new billing.HttpError(409, 'Hay una solicitud pendiente de revisión. No crees otra: contactá al administrador para evitar cobros duplicados.');
      const sub = await billing.subscription(config, existing);
      if (sub.status === 'pending') {
        const url = billing.checkoutUrl(sub.init_point);
        if (!url) throw new billing.HttpError(502, 'Checkout no válido. Contactá al administrador.');
        return res.status(200).json({ init_point: url });
      }
      if (sub.status !== 'cancelled') throw new billing.HttpError(409, 'Ya tenés una suscripción. Consultá el estado o cancelala antes de crear otra.');
      const access = await billing.entitlement(config, existing);
      if (access.active) throw new billing.HttpError(409, 'Tu período pagado sigue vigente. Esperá al vencimiento para volver a suscribirte.');
    }
    const reference = randomUUID();
    // Reserve BEFORE calling Mercado Pago. Unknown outcomes remain locked for manual reconciliation.
    const reservation = existing
      ? await billing.db(config, '?user_id=eq.' + user.id + '&preapproval_id=eq.' + encodeURIComponent(existing.preapproval_id), { method: 'PATCH', body: JSON.stringify({ reference, preapproval_id: null }) })
      : await billing.db(config, '', { method: 'POST', body: JSON.stringify({ user_id: user.id, reference }) });
    if (!Array.isArray(reservation) || reservation.length !== 1) throw new billing.HttpError(409, 'Otra solicitud está en curso. Actualizá antes de reintentar.');
    const created = await billing.mpRequest(config, '/preapproval', {
      method: 'POST',
      body: JSON.stringify({
        reason: 'CalorIA Pro - 30 días', external_reference: reference, payer_email: user.email,
        auto_recurring: { frequency: 30, frequency_type: 'days', transaction_amount: billing.AMOUNT, currency_id: 'ARS' },
        back_url: config.site + '/', status: 'pending'
      })
    });
    const url = billing.checkoutUrl(created.init_point);
    if (typeof created.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(created.id) || created.external_reference !== reference || !url) throw new billing.HttpError(502, 'Mercado Pago no devolvió un checkout válido. Requiere revisión antes de reintentar.');
    const saved = await billing.db(config, '?user_id=eq.' + user.id + '&reference=eq.' + reference + '&preapproval_id=is.null', { method: 'PATCH', body: JSON.stringify({ preapproval_id: created.id }) });
    if (saved?.length !== 1) throw new billing.HttpError(503, 'No se pudo registrar la suscripción. Contactá al administrador antes de reintentar.');
    return res.status(200).json({ init_point: url });
  } catch (error) { return billing.failure(res, error); }
};
