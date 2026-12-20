import { chromium, expect, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import type { AnalyticsResult } from '../../packages/contracts/src/index.js';

// Presentation fixtures only. Existing workspace smoke tests use real isolated services.
const vite = await createServer({ root: 'apps/web', server: { host: '127.0.0.1', port: 0, strictPort: false } });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
const results: object[] = [];
const directory = 'test-results/ui-review';
const user = { id: 'owner-ui-review', name: 'Alex Morgan', email: 'alex@example.com' };
const id = 'a'.repeat(24);
const title = 'Integration notes.txt';
const now = '2026-11-02T08:00:00.000Z';
const share = { id, title, sourceId: id, sourceType: 'snippet', status: 'active', expiresAt: '2026-11-03T08:00:00.000Z', createdAt: now, downloadCount: 0, maxDownloads: 1, notificationsEnabled: true, cleanupStatus: 'active', transfer: null };
function analytics(days: number): AnalyticsResult {
  return { sampledAt: now, days,
    totals: { uploads: 3, snippets: 2, shares: 4, claims: 2, activeShares: 2, expired: 0, revoked: 0, failedTransfers: 0, finishedTransfers: 2, cleanupPending: 1, cleanupComplete: 1, pendingScan: 1, cleanupFailures: 0 },
    storage: { reservedBytes: 5242880, storedBytes: 4194304, limitBytes: 1073741824, items: 5, limitItems: 100 },
    activity: Array.from({ length: days }, (_, index) => ({ date: new Date(Date.UTC(2026, 10, 2 - days + index + 1)).toISOString().slice(0, 10), uploads: index % 3, shares: index % 2, claims: index % 2, failedTransfers: 0 })),
  };
}
async function measure(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: page overflow`).toBe(true);
  const targets = await page.locator('.ui-button, .workspace-nav a, input:not([type="file"]), select').evaluateAll(nodes => nodes.filter(node => {
    const rect = node.getBoundingClientRect(); return rect.width && rect.height && (rect.height < 44 || rect.width < 44);
  }).map(node => ({ text: node.textContent, height: node.getBoundingClientRect().height })));
  expect(targets, `${label}: minimum targets`).toEqual([]);
  const inputs = await page.locator('input:not([type="file"]), select, textarea').evaluateAll(nodes => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)));
  expect(inputs.every(size => size >= 16), `${label}: readable controls`).toBe(true);
  results.push({ label, overflow: false, undersizedTargets: targets.length, inputsAtLeast16px: true });
}
try {
  await mkdir(directory, { recursive: true });
  await vite.listen();
  const address = vite.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('Vite did not bind');
  const origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ channel: process.env.CHROMIUM_CHANNEL || undefined });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('status of 4') && !message.text().includes('status of 5')) errors.push(message.text()); });
  let signedIn = false;
  let authFailure = false;
  let holdSession = false;
  let releaseSession: (() => void) | undefined;
  let empty = false;
  let failing = false;
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url());
    const fulfill = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path.pathname === '/api/auth/me') {
      if (holdSession) await new Promise<void>(resolve => { releaseSession = resolve; });
      if (authFailure) return fulfill({ error: 'Temporarily unavailable' }, 503);
      return fulfill(signedIn ? { user } : { error: 'Not signed in' }, signedIn ? 200 : 401);
    }
    if (path.pathname === '/api/auth/login') return fulfill({ error: 'Invalid email or password' }, 401);
    if (failing) return fulfill({ error: 'Temporarily unavailable. Please try again.' }, 503);
    if (path.pathname === '/api/uploads') return fulfill({ uploads: empty ? [] : [{ id, filename: 'Project-brief.pdf', mimeType: 'application/pdf', size: 4194304, fingerprint: 'a'.repeat(64), status: 'quarantined', scanStatus: 'pending', cleanupStatus: 'active', expiresAt: now, partSize: 8388608, parts: [] }] });
    if (path.pathname === '/api/snippets') return fulfill({ snippets: empty ? [] : [{ id, title: 'Integration notes', language: 'typescript', text: 'const share = { private: true };' }] });
    if (path.pathname === '/api/me/shares') return fulfill({ shares: empty || path.searchParams.has('state') ? [] : [share], nextCursor: null });
    if (path.pathname === `/api/me/shares/${id}`) return fulfill({ share });
    if (path.pathname === '/api/me/notifications') return fulfill({ notifications: empty ? [] : [{ id, message: 'Your share was claimed.', createdAt: now, readAt: null, emailStatus: 'disabled' }], unreadCount: empty ? 0 : 1, nextCursor: null });
    if (path.pathname === '/api/me/analytics') return fulfill(analytics(Number(path.searchParams.get('days') || 7)));
    if (path.pathname.startsWith('/api/shares/')) return fulfill({ status: 'password_required' });
    return fulfill({ error: 'Fixture route unavailable' }, 404);
  });
  for (const width of [360, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    signedIn = false;
    for (const route of ['signin', 'signup']) {
      await page.goto(`${origin}/${route}`);
      await expect(page.getByRole('heading', { name: route === 'signin' ? 'Welcome back.' : 'Make yourself at home.' })).toBeVisible();
      await measure(page, `${route}-${width}`);
      await page.screenshot({ path: `${directory}/${route}-${width}.png`, fullPage: true });
    }
    signedIn = true;
    await page.goto(`${origin}/dashboard`);
    await expect(page.getByRole('heading', { name: 'Hello, Alex.' })).toBeVisible();
    await expect(page.locator('.metric-card')).toHaveCount(6);
    await measure(page, `workspace-${width}`);
    await page.screenshot({ path: `${directory}/workspace-${width}.png`, fullPage: true });
    await page.getByRole('link', { name: 'Analytics', exact: true }).click();
    const navBottom = await page.locator('.workspace-nav').evaluate(node => node.getBoundingClientRect().bottom);
    const sectionTop = await page.locator('#analytics').evaluate(node => node.getBoundingClientRect().top);
    expect(sectionTop >= navBottom - 2, `anchor heading unobscured at ${width}`).toBe(true);
    await page.getByLabel('Activity period', { exact: true }).selectOption('30');
    await expect(page.locator('.activity-day')).toHaveCount(30);
    await page.getByText('Activity data table', { exact: true }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await measure(page, `analytics-table-${width}`);
    await page.locator('#analytics').evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.locator('#analytics').screenshot({ path: `${directory}/analytics-${width}.png` });
    await page.getByRole('button', { name: `Details ${title}` }).click();
    const detail = page.getByRole('region', { name: 'Share details', exact: true });
    await expect(detail).toBeFocused();
    await page.getByRole('button', { name: 'Close details' }).click();
    await expect(page.getByRole('button', { name: `Details ${title}` })).toBeFocused();
    await page.getByLabel('Filter shares').selectOption('expired');
    await expect(page.getByText('No expired shares.', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'show all shares' }).click();
    await expect(page.getByRole('button', { name: `Details ${title}` })).toBeVisible();
    await page.goto(`${origin}/s/${'b'.repeat(43)}`);
    await expect(page.getByRole('button', { name: 'Claim share', exact: true })).toBeVisible();
    await measure(page, `recipient-${width}`);
    await page.screenshot({ path: `${directory}/recipient-${width}.png`, fullPage: true });
    await page.goto(`${origin}/missing-page`);
    await expect(page.getByRole('heading', { name: 'This page slipped away.' })).toBeVisible();
    await measure(page, `404-${width}`);
  }
  // Session loading/error screens preserve a visible recovery path.
  holdSession = true;
  await page.goto(`${origin}/dashboard`);
  await expect(page.getByRole('status')).toContainText('Opening your workspace');
  await page.screenshot({ path: `${directory}/session-loading.png` });
  holdSession = false; releaseSession?.();
  await expect(page.getByRole('heading', { name: 'Hello, Alex.' })).toBeVisible();
  authFailure = true;
  await page.goto(`${origin}/dashboard`);
  await expect(page.getByRole('heading', { name: 'Let\u2019s reconnect.' })).toBeVisible();
  await page.screenshot({ path: `${directory}/session-error.png` });
  authFailure = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Alex.' })).toBeVisible();
  // Empty states, failure recovery, keyboard entry, form errors and motion preferences.
  empty = true;
  await page.goto(`${origin}/dashboard`);
  await expect(page.getByText('No shares yet.', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${directory}/workspace-empty.png`, fullPage: true });
  failing = true;
  await page.goto(`${origin}/dashboard`);
  await expect(page.locator('#analytics [role="alert"]')).toBeVisible();
  const retryFiles = page.locator('#files').getByRole('button', { name: 'Retry', exact: true });
  await expect(retryFiles).toBeVisible({ timeout: 15000 });
  failing = false;
  await retryFiles.click();
  await expect(page.locator('#files [role="alert"]')).toHaveCount(0);
  await page.goto(`${origin}/s/invalid`);
  await expect(page.getByRole('alert')).toHaveText('This link is invalid.');
  signedIn = false;
  await page.goto(`${origin}/signin`);
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  const email = page.getByLabel('Email address');
  await email.focus();
  expect(await email.evaluate(node => getComputedStyle(node).outlineStyle)).toBe('solid');
  await email.fill('alex@example.com');
  await page.getByLabel('Password', { exact: true }).fill('incorrect-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.locator('.ui-button').first().evaluate(node => getComputedStyle(node).transitionDuration)).toBe('0s');
  // Token contrast covers every shared text/surface combination, including control boundaries.
  const css = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return { ink: root.getPropertyValue('--ink').trim(), muted: root.getPropertyValue('--muted').trim(), canvas: root.getPropertyValue('--canvas').trim(), primary: root.getPropertyValue('--primary').trim(), border: root.getPropertyValue('--control-border').trim(), danger: root.getPropertyValue('--danger').trim(), warning: root.getPropertyValue('--warning').trim() };
  });
  const contrast = (() => {
    const color = (value: string) => {
      const channels = value.replace('#', '').match(/.{2}/g)!.map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
      return .2126 * channels[0]! + .7152 * channels[1]! + .0722 * channels[2]!;
    };
    const pairs = [['ink', css.ink, '#ffffff'], ['muted', css.muted, css.canvas], ['muted-sage', css.muted, '#e6ede3'], ['primary', '#ffffff', css.primary], ['disabled', '#58675c', '#e4e9e2'], ['warning', css.warning, '#fff7e8'], ['danger', css.danger, '#fff2ef'], ['placeholder', '#637468', '#ffffff'], ['control-boundary', css.border, '#ffffff']];
    return pairs.map(([name, foreground, background]) => { const a = color(foreground!); const b = color(background!); return { name, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) }; });
  })();
  for (const pair of contrast) expect(pair.ratio, `${pair.name} contrast`).toBeGreaterThanOrEqual(pair.name === 'control-boundary' ? 3 : 4.5);
  expect(errors).toEqual([]);
  await writeFile(`${directory}/results.json`, JSON.stringify({ results, contrast, pageErrors: errors, note: 'Frontend presentation fixtures; functional tests use real isolated services.' }, null, 2));
  process.stdout.write(`UI review passed: ${results.length} viewport checks, keyboard/focus, detail return focus, filter recovery, readable controls, reduced motion and contrast.\n`);
} finally {
  await browser?.close(); await vite.close();
}
