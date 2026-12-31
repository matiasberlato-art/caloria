import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOME_URL, navigationAction } from './navigation.ts';

test('CalorIA stays inside the app, including auth callbacks and hashes', () => {
  for (const url of [HOME_URL, 'https://caloria.com.ar/privacidad.html',
    'https://caloria.com.ar/?code=example#cuenta', 'https://www.caloria.com.ar/',
    'https://CALORIA.COM.AR:443/']) {
    assert.equal(navigationAction(url), 'internal', url);
  }
});

test('external HTTPS and email require a separate confirmation', () => {
  for (const url of ['https://example.org/', 'https://caloria.com.ar.example.org/',
    'https://caloria.com.ar:8443/', 'https://otro.caloria.com.ar/',
    'mailto:soporte@example.org?subject=Consulta']) {
    assert.equal(navigationAction(url), 'external', url);
  }
});

test('blocks executable, local, insecure, malformed and credential-bearing URLs', () => {
  for (const url of ['', '/', 'not a url', 'http://caloria.com.ar/',
    'https://user:pass@caloria.com.ar/', 'https://caloria.com.ar@evil.example/',
    'javascript:alert(1)', 'data:text/html,test', 'file:///etc/passwd',
    'content://photos/1', 'intent://open', 'blob:https://caloria.com.ar/example',
    'tel:123', 'about:blank', 'mailto:', 'https://']) {
    assert.equal(navigationAction(url), 'blocked', url);
  }
});
