import { expect, test } from '@playwright/test'

test('compare service costs and investigate the search regression', async ({ page }) => {
  await page.goto('/')
  const metrics = page.getByRole('region', { name: 'Key metrics' })
  await expect(metrics.getByText('44,229,319', { exact: true })).toBeVisible()
  await expect(metrics.getByText('0.38%', { exact: true })).toBeVisible()
  await expect(metrics.getByText('$16,713.25', { exact: true })).toBeVisible()

  const services = page.getByRole('region', { name: 'Service metrics' })
  await page.getByLabel('Sort services').selectOption('cost_usd')
  const highestCost = services.getByRole('rowheader').first()
  await expect(highestCost).toContainText('web-gateway')
  await highestCost.getByRole('button').click()
  const chartService = page.getByLabel('Service to chart')
  await expect(chartService).toHaveValue('web-gateway')

  await expect(page.getByRole('heading', { name: 'search error rate increased' })).toBeVisible()
  await page.getByRole('button', { name: 'Inspect service' }).click()
  await expect(chartService).toHaveValue('search')
  const latency = page.getByRole('region', { name: 'p95 latency', exact: true })
  await expect(latency.getByText('1,389 ms', { exact: true })).toBeVisible()
})

test('filter to one service and day with a missing latency observation', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Filter by service').selectOption('auth-api')
  await page.getByLabel('Date range', { exact: true }).click()
  await page.getByLabel('Start date').fill('2026-10-15')
  await page.getByLabel('End date').fill('2026-10-15')
  await page.getByRole('button', { name: 'Apply', exact: true }).click()

  const metrics = page.getByRole('region', { name: 'Key metrics' })
  await expect(metrics.getByText('179,434', { exact: true })).toBeVisible()
  await expect(metrics.getByText('0.24%', { exact: true })).toBeVisible()
  await expect(metrics.getByText('$42.26', { exact: true })).toBeVisible()
  await expect(page.getByText('No p95 latency observations in this range.')).toBeVisible()

  await page.getByText('Daily records', { exact: false }).click()
  const records = page.getByRole('region', { name: 'Daily service records' })
  await expect(records.getByRole('rowheader')).toHaveCount(1)
  await expect(records.getByRole('row', { name: /Oct 15/ }).getByRole('cell')).toHaveText([
    'ap-south-1', '179,434', '425', '—', '$42.26',
  ])
})
