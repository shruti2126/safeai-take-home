import { useState } from 'react'
import { dayLabel, getChartTicks } from './dashboard'

type Point = { date: string; value: number | null }

interface ComparisonChartProps {
  title: string
  baseline: Point[]
  comparison: Point[]
  format: (value: number | null) => string
  step: number
}

export function ComparisonChart({ title, baseline, comparison, format, step }: ComparisonChartProps) {
  const [selectedDay, setSelectedDay] = useState(0)
  const series = [
    { label: 'Baseline', key: 'baseline', points: baseline },
    { label: 'Comparison', key: 'comparison', points: comparison },
  ]
  const count = Math.max(baseline.length, comparison.length)
  const values = series.flatMap(({ points }) => points.map(({ value }) => value))
  const ticks = getChartTicks(values, step)
  const hasData = values.some(value => value !== null)
  const activeDay = Math.min(selectedDay, count - 1)

  const x = (index: number) => count === 1 ? 50 : index / (count - 1) * 100
  const y = (value: number) => (1 - value / ticks[0]) * 100
  const selectDay = (index: number) => setSelectedDay(Math.max(0, Math.min(index, count - 1)))

  function inspectAt(clientX: number, track: HTMLDivElement) {
    const { left, width } = track.getBoundingClientRect()
    if (width > 0) selectDay(Math.round((clientX - left) / width * (count - 1)))
  }

  function line(points: Point[]) {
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
            {series.map(({ key, points }) => points.map(({ date, value }, index) => value !== null &&
              <span key={`${key}:${date}`} className={`comparison-point comparison-series-${key}${index === activeDay ? ' is-active' : ''}`}
                style={{ left: `${x(index)}%`, top: `${y(value)}%` }} />))}
          </div>
        </div>
      </div>
      <div className={`chart-dates${count === 1 ? ' single-day' : ''}`} aria-hidden="true">
        <span>Day 1</span>
        {count > 1 && <span>Day {count}</span>}
      </div>
    </> : <p className="chart-empty">No {title.toLowerCase()} observations in either range.</p>}
  </section>
}
