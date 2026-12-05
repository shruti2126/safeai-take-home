import { useState } from 'react'
import { ArrowDown, ArrowUp, Info, TriangleAlert } from 'lucide-react'
import { ComparisonChart } from './ComparisonChart'
import { getTrendDays, latency, percent } from './dashboard'
import type { UsageRow } from './dashboard'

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
    hasData: observed.length > 0,
  }
}

function RelativeChange({ baseline, comparison }: { baseline: number | null; comparison: number | null }) {
  if (baseline === null || comparison === null) {
    return <span className="comparison-change comparison-change-neutral">—</span>
  }
  if (baseline === 0) {
    return <span className="comparison-change comparison-change-neutral"
      title="Relative change is unavailable when the baseline value is zero.">
      {comparison === 0 ? '0.0%' : 'N/A'}
    </span>
  }
  const change = (comparison - baseline) / Math.abs(baseline) * 100
  const increase = change > 0
  const decrease = change < 0
  const formatted = `${change.toLocaleString('en-US', {
    minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero',
  })}%`
  const label = `${increase ? 'Increase' : decrease ? 'Decrease' : 'No change'} ${formatted}`

  return <span className={`comparison-change ${increase ? 'comparison-change-increase' : decrease ? 'comparison-change-decrease' : 'comparison-change-neutral'}`}
    aria-label={label}>
    {increase && <ArrowUp size={14} aria-hidden="true" />}
    {decrease && <ArrowDown size={14} aria-hidden="true" />}
    {formatted}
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

export function PeriodComparison({ rows, bounds }: { rows: UsageRow[]; bounds: Period }) {
  const clamp = (date: string) => date < bounds.start ? bounds.start : date
  const [baseline, setBaseline] = useState<Period>(() => ({
    start: clamp(offsetDate(bounds.end, -13)), end: clamp(offsetDate(bounds.end, -7)),
  }))
  const [comparison, setComparison] = useState<Period>(() => ({
    start: clamp(offsetDate(bounds.end, -6)), end: bounds.end,
  }))
  const valid = [baseline, comparison].every(({ start, end }) =>
    start && end && bounds.start <= start && start <= end && end <= bounds.end)
  const first = valid ? summarize(rows, baseline) : null
  const second = valid ? summarize(rows, comparison) : null
  const rangeKey = `${baseline.start}:${baseline.end}:${comparison.start}:${comparison.end}`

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
            Choose dates within the dataset. Changes show the relative percentage difference from baseline.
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
            {(!first.hasData || !second.hasData) && (
              <p className="comparison-note" role="status">
                <Info size={16} aria-hidden="true" />
                No observations for this service in the{" "}
                {!first.hasData && !second.hasData
                  ? "two selected ranges"
                  : !first.hasData
                    ? "baseline range"
                    : "comparison range"}
                .
              </p>
            )}
            <div className="chart-pair comparison-charts" key={rangeKey}>
              <ComparisonChart title="Daily error rate" format={percent} step={0.0025}
                baseline={first.days.map(({ date, errorRate }) => ({ date, value: errorRate }))}
                comparison={second.days.map(({ date, errorRate }) => ({ date, value: errorRate }))} />
              <ComparisonChart title="Daily p95 latency" format={latency} step={50}
                baseline={first.days.map(({ date, p95 }) => ({ date, value: p95 }))}
                comparison={second.days.map(({ date, p95 }) => ({ date, value: p95 }))} />
            </div>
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
