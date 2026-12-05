import { useState } from 'react'
import { ArrowDown, ArrowUp, Info, TriangleAlert } from 'lucide-react'
import { ComparisonCharts } from './ComparisonChart'
import { getComparisonPoints, getTrendDays, latency, percent, rangeLabel } from './dashboard'
import type { UsageAvailability, UsageRow } from './dashboard'

type Period = { start: string; end: string }

function offsetDate(date: string, offset: number) {
  const value = new Date(date)
  value.setUTCDate(value.getUTCDate() + offset)
  return value.toISOString().slice(0, 10)
}

function summarize(rows: UsageRow[], period: Period) {
  const observed = rows.filter(row => row.date >= period.start && row.date <= period.end)
  const requests = observed.reduce((sum, row) => sum + row.requests, 0)
  const errors = observed.reduce((sum, row) => sum + row.errors, 0)
  const days = getTrendDays(observed, period)
  const latencies = days.flatMap(day => day.p95 === null ? [] : [day.p95])
  return {
    days,
    rate: requests ? errors / requests : null,
    p95: latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : null,
  }
}

const changePercent = new Intl.NumberFormat('en-US', {
  style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero',
})

function RelativeChange({ baseline, comparison }: { baseline: number | null; comparison: number | null }) {
  if (baseline === null || comparison === null) {
    return <span className="comparison-change comparison-change-neutral">—</span>
  }
  if (baseline === comparison) {
    return <span className="comparison-change comparison-change-neutral">{changePercent.format(0)}</span>
  }
  if (baseline === 0) {
    return <span className="comparison-change comparison-change-increase"
      title="Percentage change is unavailable when the baseline is zero.">
      <ArrowUp size={14} aria-hidden="true" /> From zero
    </span>
  }

  const change = (comparison - baseline) / baseline
  const direction = change > 0 ? 'increase' : 'decrease'
  const Arrow = change > 0 ? ArrowUp : ArrowDown
  const value = Math.abs(change) < 0.0005
    ? (change > 0 ? '+<0.1%' : '−<0.1%')
    : changePercent.format(change)

  return <span className={`comparison-change comparison-change-${direction}`}>
    <Arrow size={14} aria-hidden="true" />
    {value}
  </span>
}

function RangeFields({ name, period, bounds, onChange }: {
  name: string; period: Period; bounds: Period; onChange: (period: Period) => void
}) {
  return <fieldset className="comparison-range">
    <legend>{name}</legend>
    <div className="date-inputs">
      {(['start', 'end'] as const).map(field => <label key={field}>
        {field === 'start' ? 'From' : 'To'}
        <input type="date" aria-label={`${name} ${field}`} min={bounds.start} max={bounds.end}
          value={period[field]} onChange={event => onChange({ ...period, [field]: event.target.value })} />
      </label>)}
    </div>
  </fieldset>
}

function formatMissingDates(dates: string[]) {
  const ranges: Period[] = []
  for (const date of dates) {
    const previous = ranges.at(-1)
    if (previous && offsetDate(previous.end, 1) === date) previous.end = date
    else ranges.push({ start: date, end: date })
  }
  return ranges.map(({ start, end }) => rangeLabel(start, end)).join(' · ')
}

function MissingUsageNotice({ service, availability, baseline, comparison }: {
  service: string; availability: UsageAvailability[]; baseline: Period; comparison: Period
}) {
  const missingDates = availability.filter(day => day.usage_data_missing).map(day => day.date)
  const affected = [
    { label: 'Baseline', period: baseline },
    { label: 'Comparison', period: comparison },
  ].map(({ label, period }) => ({
    label, dates: missingDates.filter(date => period.start <= date && date <= period.end),
  })).filter(({ dates }) => dates.length > 0)

  if (!affected.length) return null

  return <div className="comparison-warning comparison-usage-warning" role="status">
    <TriangleAlert size={18} aria-hidden="true" />
    <div>
      <strong>Missing usage data for {service}. Investigation required.</strong>
      <p>Missing usage data may indicate service downtime or a telemetry gap. Check service health and data collection for the affected dates.</p>
      <dl>
        {affected.map(({ label, dates }) => <div key={label}>
          <dt>{label}</dt><dd>{formatMissingDates(dates)}</dd>
        </div>)}
      </dl>
    </div>
  </div>
}

export function PeriodComparison({ service, rows, availability, bounds, initialRange }: {
  service: string; rows: UsageRow[]; availability: UsageAvailability[]; bounds: Period; initialRange: Period
}) {
  const daySpan = (Date.parse(initialRange.end) - Date.parse(initialRange.start)) / 86_400_000
  const midpoint = offsetDate(initialRange.start, Math.floor(daySpan / 2))
  const [baseline, setBaseline] = useState<Period>(() => ({
    start: initialRange.start, end: midpoint,
  }))
  const [comparison, setComparison] = useState<Period>(() => ({
    start: daySpan ? offsetDate(midpoint, 1) : midpoint, end: initialRange.end,
  }))
  const valid = [baseline, comparison].every(({ start, end }) =>
    start && end && bounds.start <= start && start <= end && end <= bounds.end)
  const first = valid ? summarize(rows, baseline) : null
  const second = valid ? summarize(rows, comparison) : null
  const history = new Map(getTrendDays(rows).map(day => [day.date, day]))
  const rangeKey = `${service}:${baseline.start}:${baseline.end}:${comparison.start}:${comparison.end}`

  return (
    <section className="period-comparison" aria-label="Compare date ranges">
      <div className="comparison-heading">
        <div>
          <h3>Compare date ranges</h3>
          <p>
            Day 1 is the first date in each selected range.
          </p>
        </div>
        <aside className="comparison-callout">
          <Info size={17} aria-hidden="true" />
          <span>
            Percentage changes use unrounded values and are relative to the baseline.
          </span>
        </aside>
      </div>
      <div className="comparison-fields">
        <RangeFields
          name="Baseline"
          period={baseline}
          bounds={bounds}
          onChange={setBaseline}
        />
        <RangeFields
          name="Comparison"
          period={comparison}
          bounds={bounds}
          onChange={setComparison}
        />
      </div>
      <div>
        {!first || !second ? (
          <div className="comparison-warning" role="alert">
            <TriangleAlert size={18} aria-hidden="true" />
            <div>
              <strong>Check the selected date ranges</strong>
              <p>
                Choose a start and end within the dataset for each range. The
                end must be on or after the start.
              </p>
            </div>
          </div>
        ) : (
          <>
            <MissingUsageNotice service={service} availability={availability} baseline={baseline} comparison={comparison} />
            <ComparisonCharts key={rangeKey}
              errorRate={{ baseline: getComparisonPoints(first.days, history, 'errorRate'),
                comparison: getComparisonPoints(second.days, history, 'errorRate') }}
              p95={{ baseline: getComparisonPoints(first.days, history, 'p95'),
                comparison: getComparisonPoints(second.days, history, 'p95') }} />
            <div className="table-scroll" aria-live="polite">
              <table aria-label="Period comparison results">
                <thead>
                  <tr>
                    <th scope="col">Metric</th>
                    <th scope="col">Baseline</th>
                    <th scope="col">Comparison</th>
                    <th scope="col">Change (%)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Error rate</th>
                    <td>{percent(first.rate)}</td>
                    <td>{percent(second.rate)}</td>
                    <td><RelativeChange baseline={first.rate} comparison={second.rate} /></td>
                  </tr>
                  <tr>
                    <th scope="row">Average daily p95</th>
                    <td>{latency(first.p95)}</td>
                    <td>{latency(second.p95)}</td>
                    <td><RelativeChange baseline={first.p95} comparison={second.p95} /></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
