// Only the browser-safe Supabase publishable key is exposed, never service keys.
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Usá GET.' });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  // Fail closed if someone accidentally sets a privileged/legacy key here.
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    return res.status(503).json({ error: 'Sincronización pendiente: configurá la URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en Vercel.' });
  }
  return res.status(200).json({ url, publishableKey });
};
