const billing = require('../lib/billing');
module.exports = async function handler(req, res) {
  try {
    billing.guard(req, res, 'GET');
    // Identity and trial expiry come only from the Auth server, never query/browser data.
    const { access } = await billing.accountAccess(req);
    return res.status(200).json(access);
  } catch (error) { return billing.failure(res, error); }
};
