import { expect, test } from '@playwright/test'
import { origin } from './support/origin.ts'

test('a note is added, shows in the list and is deleted', async ({ page }) => {
  await page.goto(origin())
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible()

  const title = `note ${Date.now()}`
  await page.getByLabel('Title').fill(title)
  await page.getByRole('button', { name: 'Add' }).click()

  const item = page.getByRole('listitem').filter({ hasText: title })
  await expect(item).toBeVisible()

  await page.getByRole('button', { name: `Delete ${title}` }).click()
  await expect(item).toHaveCount(0)
})

test('an empty title is not sent', async ({ page }) => {
  await page.goto(origin())
  await expect(page.getByRole('heading', { name: 'Notes' })).toBeVisible()
  const before = await page.getByRole('listitem').count()

  await page.getByRole('button', { name: 'Add' }).click()

  await expect(page.getByRole('listitem')).toHaveCount(before)
  await expect(page.getByRole('alert')).toHaveCount(0)
})
