import { useId, useState } from 'react'
import { dayLabel, getChartTicks, latency, percent } from './dashboard'
import type { ComparisonPoint } from './dashboard'

interface PeriodPoints {
  baseline: ComparisonPoint[]
  comparison: ComparisonPoint[]
}

interface ComparisonChartProps extends PeriodPoints {
  title: string
  format: (value: number | null) => string
  step: number
  activeDay: number
  onDayChange: (day: number) => void
}

function ComparisonChart({ title, baseline, comparison, format, step, activeDay, onDayChange }: ComparisonChartProps) {
  const series = [
    { label: 'Baseline', key: 'baseline', points: baseline },
    { label: 'Comparison', key: 'comparison', points: comparison },
  ]
  const count = Math.max(baseline.length, comparison.length)
  const values = series.flatMap(({ points }) => points.map(({ value }) => value))
  const ticks = getChartTicks(values, step)
  const hasData = values.some(value => value !== null)
  const hasEstimates = series.some(({ points }) => points.some(({ estimated }) => estimated))

  const x = (index: number) => count === 1 ? 50 : index / (count - 1) * 100
  const y = (value: number) => (1 - value / ticks[0]) * 100
  const selectDay = (index: number) => onDayChange(Math.max(0, Math.min(index, count - 1)))

  function inspectAt(clientX: number, track: HTMLDivElement) {
    const { left, width } = track.getBoundingClientRect()
    if (width > 0) selectDay(Math.round((clientX - left) / width * (count - 1)))
  }

  function line(points: ComparisonPoint[]) {
    return points.map(({ value }, index) => {
      if (value === null) return ''
      const command = points[index - 1]?.value != null ? 'L' : 'M'
      return `${command}${x(index)},${y(value)}`
    }).join(' ')
  }

  return <section className="chart comparison-chart" aria-label={`${title} comparison`}>
    <div className="chart-heading">
      <h4>{title}</h4>
      {hasData && <span className="chart-readout">Day {activeDay + 1} of {count}</span>}
    </div>
    {hasData ? <>
      <div className="comparison-readouts" aria-live="polite">
        {series.map(({ label, key, points }) => {
          const point = points[activeDay]
          return <div className={`comparison-series-${key}`} key={key}>
            <span className="comparison-series-key" aria-hidden="true" />
            <span>{label}</span>
            {point && <time dateTime={point.date}>{dayLabel(point.date)}</time>}
            <strong>{!point ? 'Outside range' : point.value === null ? 'No observation' : format(point.value)}</strong>
            {point?.estimated && <span className="comparison-estimate-badge">Estimated</span>}
          </div>
        })}
      </div>
      <div className="chart-body">
        <div className="chart-ticks" aria-hidden="true">{ticks.map(tick => <span key={tick}>{format(tick)}</span>)}</div>
        <div className="plot comparison-plot" tabIndex={0} role="group"
          aria-label={`${title} by day in each range. Use arrow keys to inspect values.`}
          onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            selectDay(activeDay + (event.key === 'ArrowRight' ? 1 : -1))
          }}>
          <div className="plot-grid" aria-hidden="true">{ticks.map(tick => <i key={tick} />)}</div>
          <div className="comparison-plot-track" aria-hidden="true"
            onPointerMove={event => {
              if (event.pointerType !== 'touch') inspectAt(event.clientX, event.currentTarget)
            }}
            onClick={event => inspectAt(event.clientX, event.currentTarget)}>
            <span className="comparison-cursor" style={{ left: `${x(activeDay)}%` }} />
            <svg className="comparison-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
              {[...series].reverse().map(({ key, points }) => <path key={key} className={`comparison-line comparison-series-${key}`}
                d={line(points)} vectorEffect="non-scaling-stroke" />)}
            </svg>
            {series.map(({ key, points }) => points.map(({ date, value, estimated }, index) => value !== null &&
              <span key={`${key}:${date}`} className={`comparison-point comparison-series-${key}${estimated ? ' is-estimated' : ''}${index === activeDay ? ' is-active' : ''}`}
                style={{ left: `${x(index)}%`, top: `${y(value)}%` }} />))}
          </div>
        </div>
      </div>
      <div className={`chart-dates${count === 1 ? ' single-day' : ''}`} aria-hidden="true">
        <span>Day 1</span>
        {count > 1 && <span>Day {count}</span>}
      </div>
      {hasEstimates && <p className="comparison-estimate-note">
        <span className="comparison-estimate-key" aria-hidden="true" />
        Diamonds show the average of available measurements from the previous 7 days. The summary uses observed values only.
      </p>}
    </> : <p className="chart-empty">No {title.toLowerCase()} observations in either range.</p>}
  </section>
}

export function ComparisonCharts({ errorRate, p95 }: { errorRate: PeriodPoints; p95: PeriodPoints }) {
  const [activeDay, setActiveDay] = useState(0)
  const dayPickerId = useId()
  const count = Math.max(errorRate.baseline.length, errorRate.comparison.length)

  return <div className="comparison-charts">
    <div className="comparison-day-picker">
      <label htmlFor={dayPickerId}>Inspect day</label>
      <select id={dayPickerId} value={activeDay} onChange={event => setActiveDay(Number(event.target.value))}>
        {Array.from({ length: count }, (_, index) => {
          const baseline = errorRate.baseline[index]
          const comparison = errorRate.comparison[index]
          const dates = [baseline && `Baseline ${dayLabel(baseline.date)}`, comparison && `Comparison ${dayLabel(comparison.date)}`]
            .filter(Boolean).join(' / ')
          return <option key={index} value={index}>Day {index + 1} · {dates}</option>
        })}
      </select>
    </div>
    <div className="chart-pair">
      <ComparisonChart title="Daily error rate" {...errorRate} format={percent} step={0.0025}
        activeDay={activeDay} onDayChange={setActiveDay} />
      <ComparisonChart title="Daily p95 latency" {...p95} format={latency} step={50}
        activeDay={activeDay} onDayChange={setActiveDay} />
    </div>
  </div>
}
