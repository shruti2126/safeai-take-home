export type Sort = 'error_rate' | 'p95_ms' | 'cost_usd'

export interface Filters {
  service: string
  start: string
  end: string
  sort: Sort
}

interface Metrics {
  requests: number
  errors: number
  error_rate: number | null
  cost_usd: number | null
  cost_per_1000_requests: number | null
}

interface ServiceSummary extends Metrics {
  service: string
  regions: string[]
  observed_days: number
  latest_p95_ms: number | null
  latest_date: string
}

export interface UsageRow {
  date: string
  service: string
  region: string
  requests: number
  errors: number
  p95_ms: number | null
  cost_usd: number | null
}

export interface UsageAvailability {
  service: string
  date: string
  usage_data_missing: boolean
}

export interface Regression {
  service: string
  previous_error_rate: number
  recent_error_rate: number
  previous_avg_daily_p95_ms: number | null
  recent_avg_daily_p95_ms: number | null
  recent_week_end: string
}

export interface Dashboard {
  available_services: string[]
  available_dates: { start: string | null; end: string | null }
  kpis: Metrics
  services: ServiceSummary[]
  daily_series: UsageRow[]
  usage_availability: UsageAvailability[]
  insights: Regression[]
  data_quality_warnings: string[]
}

export const initialFilters: Filters = { service: '', start: '', end: '', sort: 'error_rate' }

export async function getDashboard(filters: Filters, signal: AbortSignal): Promise<Dashboard> {
  const query = new URLSearchParams({ sort: filters.sort })
  if (filters.service) query.set('service', filters.service)
  if (filters.start) query.set('start', filters.start)
  if (filters.end) query.set('end', filters.end)
  const response = await fetch(`/api/dashboard?${query}`, { signal })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Could not load the dashboard.')
  }
  return response.json()
}

const integers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const percentages = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const dateRange = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export const number = (value: number) => integers.format(value)
export const money = (value: number | null) => value === null ? '—' : currency.format(value)
export const percent = (value: number | null) => value === null ? '—' : percentages.format(value)
export const latency = (value: number | null) => value === null ? '—' : `${number(value)} ms`
export const dayLabel = (value: string) => shortDate.format(new Date(value))

export function rangeLabel(start: string | null, end: string | null) {
  if (!start || !end) return 'No dates available'
  return dateRange.formatRange(new Date(start), new Date(end))
}

interface TrendDay {
  date: string
  errorRate: number | null
  p95: number | null
}

export interface ComparisonPoint {
  date: string
  value: number | null
  estimated?: true
}

export function getTrendDays(rows: UsageRow[], range?: { start: string; end: string }): TrendDay[] {
  const byDate = new Map<string, UsageRow[]>()
  for (const row of rows) {
    const sameDay = byDate.get(row.date) ?? []
    sameDay.push(row)
    byDate.set(row.date, sameDay)
  }
  const dates = [...byDate.keys()].sort()
  if (!range && !dates.length) return []

  const days = []
  const current = new Date(range?.start ?? dates[0])
  const last = new Date(range?.end ?? dates[dates.length - 1])
  while (current <= last) {
    const date = current.toISOString().slice(0, 10)
    const observations = byDate.get(date) ?? []
    const requests = observations.reduce((sum, row) => sum + row.requests, 0)
    const errors = observations.reduce((sum, row) => sum + row.errors, 0)
    days.push({
      date,
      errorRate: requests ? errors / requests : null,
      p95: observations.length === 1 ? observations[0].p95_ms : null,
    })
    current.setUTCDate(current.getUTCDate() + 1)
  }
  return days
}

export function getComparisonPoints(
  days: TrendDay[], history: ReadonlyMap<string, TrendDay>, metric: 'errorRate' | 'p95',
): ComparisonPoint[] {
  return days.map(day => {
    const { date } = day
    const value = day[metric]
    if (value !== null) return { date, value }

    let sum = 0
    let count = 0
    const previous = new Date(date)
    for (let offset = 0; offset < 7; offset++) {
      previous.setUTCDate(previous.getUTCDate() - 1)
      const observed = history.get(previous.toISOString().slice(0, 10))?.[metric]
      if (observed == null) continue
      sum += observed
      count++
    }

    return count ? { date, value: sum / count, estimated: true } : { date, value: null }
  })
}

export function getChartTicks(values: (number | null)[], step: number) {
  const highest = values.reduce<number>((max, value) => Math.max(max, value ?? 0), 0)
  const interval = Math.max(step, Math.ceil(highest / (step * 3)) * step)
  return [3, 2, 1, 0].map(index => index * interval)
}
