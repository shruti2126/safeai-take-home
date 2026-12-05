import { useState } from 'react'
import { Info, TriangleAlert } from "lucide-react";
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
  const latencies = getTrendDays(observed).flatMap(day => day.p95 === null ? [] : [day.p95])
  return {
    rate: requests ? errors / requests : null,
    p95: latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : null,
    hasData: observed.length > 0,
  }
}

function difference(
  first: number | null,
  second: number | null,
  unit: "pp" | "ms",
) {
  if (first === null || second === null) return "—";
  const delta = unit === "pp" ? (second - first) * 100 : second - first;
  const digits = unit === "pp" ? 2 : 0;
  return `${delta.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: "exceptZero" })} ${unit}`;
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
  const first = summarize(rows, baseline)
  const second = summarize(rows, comparison)

  return (
    <section className="period-comparison" aria-label="Compare date ranges">
      <div className="comparison-heading">
        <div>
          <h3>Compare date ranges</h3>
          <p>
            Compare a baseline period with a recent period to spot changes in
            service health.
          </p>
        </div>
        <aside className="comparison-callout">
          <Info size={17} aria-hidden="true" />
          <span>
            Choose dates within the available dataset. The baseline and
            comparison periods can be adjusted independently.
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
      <div aria-live="polite">
        {!valid ? (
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
            <div className="table-scroll">
              <table aria-label="Period comparison results">
                <thead>
                  <tr>
                    <th scope="col">Metric</th>
                    <th scope="col">Baseline</th>
                    <th scope="col">Comparison</th>
                    <th scope="col">Change</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Error rate</th>
                    <td>{percent(first.rate)}</td>
                    <td>{percent(second.rate)}</td>
                    <td title="Percentage points">
                      {difference(first.rate, second.rate, "pp")}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Average daily p95</th>
                    <td>{latency(first.p95)}</td>
                    <td>{latency(second.p95)}</td>
                    <td>{difference(first.p95, second.p95, "ms")}</td>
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
