const billing = require('../lib/billing');
module.exports = async function handler(req, res) {
  try {
    billing.guard(req, res, 'GET');
    const config = billing.settings();
    const user = await billing.userFrom(req, config);
    // Ignore email, subscription IDs, return parameters and browser-local status claims.
    const row = await billing.record(config, user.id);
    return res.status(200).json(await billing.entitlement(config, row));
  } catch (error) { return billing.failure(res, error); }
};
