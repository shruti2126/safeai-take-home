import { useState } from 'react'
import { dayLabel } from './dashboard'

interface ChartProps {
  title: string
  tone: 'violet' | 'teal'
  points: { date: string; value: number | null }[]
  format: (value: number | null) => string
  step: number
}

export function TrendChart({ title, tone, points, format, step }: ChartProps) {
  const [active, setActive] = useState<number | null>(null)
  const highest = Math.max(0, ...points.map(({ value }) => value ?? 0))
  const interval = Math.max(step, Math.ceil(highest / (step * 3)) * step)
  const ticks = [3, 2, 1, 0].map((i) => i * interval)
  const latest = points.at(-1)
  const selected = active === null ? latest : points[active]
  const hasData = points.some(({ value }) => value !== null)

  return (
    <section className={`chart chart-${tone}`} aria-label={title}>
      <div className="chart-heading">
        <h3><span className="chart-key" />{title}</h3>
        {selected && <span className="chart-readout" aria-live="polite">
          {dayLabel(selected.date)} <strong>{format(selected.value)}</strong>
        </span>}
      </div>
      {hasData ? <>
        <div className="chart-body">
          <div className="chart-ticks" aria-hidden="true">{ticks.map((tick) => <span key={tick}>{format(tick)}</span>)}</div>
          <div className="plot" tabIndex={0} role="group" aria-label={`${title} by day. Use arrow keys to inspect values.`}
            onBlur={() => setActive(null)} onMouseLeave={() => setActive(null)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              const delta = event.key === 'ArrowLeft' ? -1 : 1
              setActive((index) => Math.max(0, Math.min(points.length - 1, (index ?? points.length - 1) + delta)))
            }}>
            <div className="plot-grid" aria-hidden="true">{ticks.map((tick) => <i key={tick} />)}</div>
            <div className="plot-bars" aria-hidden="true">
              {points.map(({ date, value }, index) => <div className="plot-slot" key={date} onMouseEnter={() => setActive(index)}>
                {value !== null && <div className={`plot-bar ${active === index ? 'plot-bar-active' : ''}`}
                  style={{ height: `${value / ticks[0] * 100}%` }} />}
              </div>)}
            </div>
          </div>
        </div>
        <div className="chart-dates" aria-hidden="true">
          {points.length === 1 ? <span>{dayLabel(points[0].date)}</span> : <>
            <span>{dayLabel(points[0].date)}</span>
            {points.length > 4 && <span>{dayLabel(points[Math.floor((points.length - 1) / 2)].date)}</span>}
            <span>{dayLabel(points[points.length - 1].date)}</span>
          </>}
        </div>
      </> : <div className="chart-empty">No {title.toLowerCase()} observations in this range.</div>}
    </section>
  )
}
