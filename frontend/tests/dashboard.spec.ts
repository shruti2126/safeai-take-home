import { expect, test } from '@playwright/test'

test('compare service costs and select two custom periods for search', async ({ page }) => {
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

  await chartService.selectOption('search')
  const comparison = page.getByRole('region', { name: 'Compare date ranges' })
  const latencyRow = comparison.getByRole('row', { name: /Average daily p95/ })
  await expect(latencyRow.getByRole('cell').first()).toHaveText('331 ms')
  await comparison.getByLabel('Baseline start').fill('2026-10-01')
  await comparison.getByLabel('Baseline end').fill('2026-10-01')
  await comparison.getByLabel('Comparison start').fill('2026-10-30')
  await comparison.getByLabel('Comparison end').fill('2026-10-29')
  await expect(comparison.getByRole('table')).toHaveCount(0)
  await comparison.getByLabel('Comparison end').fill('2026-10-30')
  await expect(comparison.getByRole('row', { name: /Error rate/ }).getByRole('cell')).toHaveText([
    '0.77%', '3.59%', '+2.81 pp',
  ])
  await expect(latencyRow.getByRole('cell')).toHaveText(['225 ms', '1,389 ms', '+1,164 ms'])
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

  const comparison = page.getByRole('region', { name: 'Compare date ranges' })
  await comparison.getByLabel('Comparison start').fill('2026-10-15')
  await comparison.getByLabel('Comparison end').fill('2026-10-15')
  const comparisonLatency = comparison.getByRole('row', { name: /Average daily p95/ }).getByRole('cell')
  await expect(comparisonLatency.first()).toHaveText(/ms$/)
  await expect(comparisonLatency.nth(1)).toHaveText('—')
  await expect(comparisonLatency.last()).toHaveText('—')

  const breakdown = page.getByRole('region', { name: 'Service metrics' })
  await expect(breakdown.getByRole('rowheader')).toHaveCount(1)
  await expect(breakdown.getByRole('row', { name: /auth-api/ }).getByRole('cell')).toHaveText([
    '179,434', '0.24%', '—', '$42.26', '$0.24',
  ])
})
