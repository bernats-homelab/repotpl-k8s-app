import { expect, test } from '@playwright/test'
import { origin } from './support/origin.ts'

test('the app is installable: a manifest with its name, and a service worker that activates', async ({ page }) => {
  await page.goto(origin())

  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)
  const manifest = await (await page.request.get(`${origin()}/manifest.webmanifest`)).json()
  expect(manifest.name).toBe('App template')
  expect(manifest.display).toBe('standalone')

  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? null), {
      timeout: 30_000,
    })
    .toBe('activated')
})

test('the API and the probes are never answered with the app shell', async ({ page }) => {
  await page.goto(origin())
  const api = await page.request.get(`${origin()}/api/notes`)
  expect(api.headers()['content-type']).toContain('application/json')
  const ready = await page.request.get(`${origin()}/readyz`)
  expect(ready.status()).toBe(200)
})
