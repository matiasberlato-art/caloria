const billing = require('../lib/billing');
module.exports = async function handler(req, res) {
  try {
    billing.guard(req, res, 'POST');
    if ((req.headers['content-type'] || '').split(';')[0] !== 'application/json' || req.body?.confirm !== true) throw new billing.HttpError(400, 'Confirmá la cancelación.');
    const config = billing.settings();
    const user = await billing.userFrom(req, config);
    const row = await billing.record(config, user.id);
    if (!row?.preapproval_id) throw new billing.HttpError(404, 'No hay una suscripción registrada.');
    const sub = await billing.subscription(config, row);
    if (sub.status !== 'cancelled') {
      const result = await billing.mpRequest(config, '/preapproval/' + encodeURIComponent(row.preapproval_id), { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) });
      if (result.status !== 'cancelled') throw new billing.HttpError(502, 'Mercado Pago no confirmó la cancelación. Actualizá antes de reintentar.');
    }
    return res.status(200).json({ status: 'cancelled', message: 'Renovación cancelada. El período ya pagado sigue vigente hasta su vencimiento, salvo reembolso o contracargo. Un cobro que ya esté en curso puede continuar.' });
  } catch (error) { return billing.failure(res, error); }
};
