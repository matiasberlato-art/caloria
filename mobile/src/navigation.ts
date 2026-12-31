export const HOME_URL = 'https://caloria.com.ar/';

const INTERNAL_ORIGINS = new Set([
  'https://caloria.com.ar',
  'https://www.caloria.com.ar',
]);

// Applied to main-frame navigation and new windows, not API/CDN requests.
// No JavaScript bridge is exposed to the remote page.
export function navigationAction(rawUrl: string): 'internal' | 'external' | 'blocked' {
  try {
    const url = new URL(rawUrl);
    if (url.username || url.password) return 'blocked';
    if (url.protocol === 'https:') {
      return INTERNAL_ORIGINS.has(url.origin) ? 'internal' : 'external';
    }
    if (url.protocol === 'mailto:' && url.pathname) return 'external';
  } catch {
    // Malformed URLs must never reach Linking.openURL.
  }
  return 'blocked';
}
