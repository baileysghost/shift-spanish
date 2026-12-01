import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

// Run against a running production build. Set CHROMIUM_PATH for a system browser.
const url = process.env.TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.offlineShell === 'ready' && !!navigator.serviceWorker.controller, { timeout: 60000 });
  const keys = await page.evaluate(async () => {
    const out = [];
    for (const name of await caches.keys()) {
      if (name.startsWith('shift-spanish-shell-v1-')) {
        for (const request of await (await caches.open(name)).keys()) out.push(new URL(request.url).pathname);
      }
    }
    return out;
  });
  assert.ok(keys.includes('/') && keys.includes('/manifest.webmanifest'));
  assert.ok(keys.some(key => key.endsWith('.js')) && keys.some(key => key.endsWith('.css')));
  assert.ok(keys.every(key => !key.startsWith('/api/') && !key.startsWith('/auth/')));
  await context.setOffline(true);
  const response = await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  assert.ok(await page.locator('body').innerText());
  await page.waitForFunction(() => document.documentElement.dataset.offlineShell === 'ready');
  const apiUnavailable = await page.evaluate(async () => {
    try { await fetch('/api/ai', { method: 'POST', body: '{}' }); return false; } catch { return true; }
  });
  assert.equal(apiUnavailable, true);
  assert.deepEqual(pageErrors, []);
  console.log('PASS mobile offline first visit, cached app assets, network-disconnected hydration, API exclusion.');
} finally { await browser.close(); }
