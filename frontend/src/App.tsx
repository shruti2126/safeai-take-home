import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  Activity, AlertCircle, ArrowDown, ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronDown,
  CircleDollarSign, Database, Layers3, ListFilter, TriangleAlert,
} from 'lucide-react'
import { TrendChart } from './TrendChart'
import {
  dayLabel, getDashboard, getTrendDays, initialFilters, latency, money, number, percent, rangeLabel,
} from './dashboard'
import type { Dashboard, Filters, Regression, Sort, UsageRow } from './dashboard'

function Select({ label, value, onChange, children }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode
}) {
  return <span className="select-wrap">
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
    <ChevronDown size={15} aria-hidden="true" />
  </span>
}

function DateFilter({ available, start, end, onApply }: {
  available: Dashboard['available_dates']; start: string; end: string; onApply: (start: string, end: string) => void
}) {
  const popover = useRef<HTMLDetailsElement>(null)
  const [draftStart, setStart] = useState(start)
  const [draftEnd, setEnd] = useState(end)
  const invalid = Boolean(draftStart && draftEnd && draftStart > draftEnd)

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (invalid) return
    onApply(draftStart, draftEnd)
    close()
  }

  function close() {
    if (popover.current) {
      popover.current.open = false
      popover.current.querySelector('summary')?.focus()
    }
  }

  return <details className="date-filter" ref={popover} onKeyDown={(event) => {
    if (event.key === 'Escape' && popover.current?.open) close()
  }}>
    <summary className="control" aria-label="Date range">
      <CalendarDays size={16} aria-hidden="true" /> {rangeLabel(start || available.start, end || available.end)}
      <ChevronDown size={15} aria-hidden="true" />
    </summary>
    <form className="date-panel" onSubmit={apply}>
      <div className="date-inputs">
        <label>Start date<input type="date" min={available.start ?? undefined} max={available.end ?? undefined}
          value={draftStart} onChange={(event) => setStart(event.target.value)} /></label>
        <label>End date<input type="date" min={available.start ?? undefined} max={available.end ?? undefined}
          value={draftEnd} onChange={(event) => setEnd(event.target.value)} /></label>
      </div>
      {invalid && <p className="form-error" role="alert">Start date must come before or equal the end date.</p>}
      <div className="date-actions">
        <button type="button" className="text-button" onClick={() => {
          setStart('')
          setEnd('')
          onApply('', '')
          close()
        }}>Full range</button>
        <button className="primary-button" disabled={invalid}>Apply</button>
      </div>
    </form>
  </details>
}

function Metric({ label, value, note, icon, tone }: {
  label: string; value: string; note: string; icon: ReactNode; tone: string
}) {
  return <article className="metric">
    <div className={`metric-icon ${tone}`} aria-hidden="true">{icon}</div>
    <h2>{label}</h2>
    <p className="metric-value">{value}</p>
    <p className="metric-note">{note}</p>
  </article>
}

function Attention({ insight, onView }: { insight: Regression; onView: () => void }) {
  const previousP95 = insight.previous_avg_daily_p95_ms
  const currentP95 = insight.recent_avg_daily_p95_ms
  return <article className="attention">
    <div className="attention-icon"><TriangleAlert size={20} aria-hidden="true" /></div>
    <div className="attention-copy">
      <p className="attention-label">Attention needed</p>
      <h2><span>{insight.service}</span> error rate increased</h2>
      <p>Error rate rose from <strong>{percent(insight.previous_error_rate)}</strong> to <strong>{percent(insight.recent_error_rate)}</strong>
        {previousP95 !== null && currentP95 !== null && <>, and average daily p95 went from <strong>{latency(previousP95)}</strong> to <strong>{latency(currentP95)}</strong></>}.
        {' '}Seven days ending {dayLabel(insight.recent_week_end)} vs. the prior seven days.</p>
    </div>
    <button className="attention-button" onClick={onView}>Inspect service <ArrowRight size={16} aria-hidden="true" /></button>
  </article>
}

const sortOptions = {
  error_rate: 'Highest error rate',
  p95_ms: 'Highest latest p95',
  cost_usd: 'Highest cost',
}

function ServiceTable({ data, sort, onSort, selected, onSelect }: {
  data: Dashboard; sort: Sort; onSort: (sort: Sort) => void; selected: string; onSelect: (service: string) => void
}) {
  const flagged = new Set(data.insights.map(({ service }) => service))
  function sortedHeading(field: Sort, label: string) {
    return <th scope="col" aria-sort={sort === field ? 'descending' : undefined}>
      <button className={sort === field ? 'sort-active' : ''} onClick={() => onSort(field)}>{label}
        {sort === field && <ArrowDown size={13} aria-hidden="true" />}</button>
    </th>
  }
  return <section className="panel" aria-labelledby="services-title">
    <div className="panel-heading">
      <div><h2 id="services-title">Service breakdown</h2>
        <p>{data.services.length} {data.services.length === 1 ? 'service' : 'services'} in this view</p></div>
      <Select label="Sort services" value={sort} onChange={(value) => onSort(value as Sort)}>
        {Object.entries(sortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>
    </div>
    {data.services.length > 0 ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Service metrics">
      <table>
        <thead><tr><th scope="col">Service</th><th scope="col">Requests</th>
          {sortedHeading('error_rate', 'Error rate')}{sortedHeading('p95_ms', 'Latest p95')}
          {sortedHeading('cost_usd', 'Total cost')}<th scope="col">Cost / 1k req.</th></tr></thead>
        <tbody>{data.services.map((service) => <tr key={service.service} className={service.service === selected ? 'selected-row' : ''}>
          <th scope="row"><button className="service-button" onClick={() => onSelect(service.service)}>
            <span className="service-symbol" aria-hidden="true"><Layers3 size={16} /></span>
            <span>{service.service}<small>{service.regions.join(', ')}</small></span>
            {flagged.has(service.service) && <span className="flag" title="Regression detected" aria-label="Regression detected"><TriangleAlert size={14} /></span>}
          </button></th>
          <td>{number(service.requests)}</td><td className={flagged.has(service.service) ? 'flagged-value' : ''}>{percent(service.error_rate)}</td>
          <td title={`Observed ${dayLabel(service.latest_date)}`}>{latency(service.latest_p95_ms)}</td>
          <td>{money(service.cost_usd)}</td><td>{money(service.cost_per_1000_requests)}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="panel-empty">No service records match these filters.</p>}
  </section>
}

function DailyRecords({ rows }: { rows: UsageRow[] }) {
  return <details className="daily-records">
    <summary><Database size={16} aria-hidden="true" /> Daily records <span>{number(rows.length)}</span>
      <ChevronDown className="disclosure-arrow" size={16} aria-hidden="true" /></summary>
    <div className="table-scroll records-scroll" role="region" aria-label="Daily service records" tabIndex={0}>
      <table><thead><tr><th scope="col">Date</th><th scope="col">Region</th><th scope="col">Requests</th>
        <th scope="col">Errors</th><th scope="col">p95 latency</th><th scope="col">Cost</th></tr></thead>
        <tbody>{[...rows].reverse().map((row, index) => <tr key={`${row.date}-${row.region}-${index}`}>
          <th scope="row"><time dateTime={row.date}>{dayLabel(row.date)}</time></th><td>{row.region}</td>
          <td>{number(row.requests)}</td><td>{number(row.errors)}</td><td>{latency(row.p95_ms)}</td><td>{money(row.cost_usd)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>
}

export function App() {
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [result, setResult] = useState<{ data: Dashboard; filters: Filters } | null>(null)
  const [failure, setFailure] = useState<Filters | null>(null)
  const [trendService, setTrendService] = useState('')
  const trendHeading = useRef<HTMLHeadingElement>(null)
  const data = result?.data
  const isLoading = result?.filters !== filters && failure !== filters
  const hasError = failure === filters

  useEffect(() => {
    const controller = new AbortController()
    getDashboard(filters, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ data, filters })
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailure(filters)
      })
    return () => controller.abort()
  }, [filters])

  const selected = data?.services.some(({ service }) => service === trendService)
    ? trendService : data?.insights[0]?.service ?? data?.services[0]?.service ?? ''
  const rows = data?.daily_series.filter(({ service }) => service === selected) ?? []
  const days = getTrendDays(rows)

  function inspect(service: string) {
    setTrendService(service)
    trendHeading.current?.focus({ preventScroll: true })
    trendHeading.current?.scrollIntoView({ block: 'start' })
  }

  return <>
    <a className="skip-link" href="#main">Skip to dashboard</a>
    <header className="topbar">
      <div className="topbar-inner">
        <span className="brand"><span className="brand-icon"><Activity size={20} aria-hidden="true" /></span>Signal</span>
        <span className="brand-divider" aria-hidden="true" />
        <span className="workspace">Operations</span>
        {data?.available_dates.end && <span className="snapshot"><Database size={14} aria-hidden="true" />
          Dataset through <time dateTime={data.available_dates.end}>{dayLabel(data.available_dates.end)}</time></span>}
      </div>
    </header>
    <main id="main" className="dashboard">
      <div className="page-heading">
        <div><h1>Service usage</h1><p>Monitor traffic, errors, latency, and spend across your services.</p></div>
        {data && <div className="filters">
          <span className="service-filter"><ListFilter size={16} aria-hidden="true" />
            <Select label="Filter by service" value={filters.service} onChange={(service) => setFilters((current) => ({ ...current, service }))}>
              <option value="">All services</option>
              {data.available_services.map((service) => <option key={service}>{service}</option>)}
            </Select>
          </span>
          <DateFilter available={data.available_dates} start={filters.start} end={filters.end}
            onApply={(start, end) => setFilters((current) => ({ ...current, start, end }))} />
        </div>}
      </div>
      {isLoading && <p role="status" className={data ? 'sr-only' : 'panel panel-empty'}>{data ? 'Updating dashboard…' : 'Loading service usage…'}</p>}
      {hasError && <div className="error-panel" role="alert"><AlertCircle size={20} aria-hidden="true" />
        <div><strong>Could not load service usage</strong><p>{data ? 'The last successful results are shown below.' : 'Check that the FastAPI server is running.'}</p></div>
        <button className="primary-button" onClick={() => setFilters((current) => ({ ...current }))}>Retry</button>
      </div>}
      {data && <div className={`dashboard-content ${isLoading ? 'is-loading' : ''}`} aria-busy={isLoading}>
        <section className="metrics" aria-label="Key metrics">
          <Metric label="Total requests" value={number(data.kpis.requests)} icon={<Activity size={20} />} tone="violet"
            note={`Across ${data.services.length} ${data.services.length === 1 ? 'service' : 'services'}`} />
          <Metric label="Error rate" value={percent(data.kpis.error_rate)} icon={<AlertCircle size={20} />} tone="rose"
            note={`${number(data.kpis.errors)} failed requests`} />
          <Metric label="Total cost" value={money(data.kpis.cost_usd)} icon={<CircleDollarSign size={20} />} tone="teal"
            note={data.kpis.cost_per_1000_requests === null ? 'Cost per 1,000 requests unavailable'
              : `${money(data.kpis.cost_per_1000_requests)} per 1,000 requests with valid cost`} />
        </section>
        {data.insights.map((insight) => <Attention key={insight.service} insight={insight} onView={() => inspect(insight.service)} />)}
        <section className="panel trends" aria-labelledby="trends-title">
          <div className="panel-heading">
            <div><h2 id="trends-title" ref={trendHeading} tabIndex={-1}>Service trends</h2><p>Daily error rate and p95 latency</p></div>
            {selected && <Select label="Service to chart" value={selected} onChange={setTrendService}>
              {data.services.map(({ service }) => service).sort().map((service) => <option key={service}>{service}</option>)}
            </Select>}
          </div>
          {rows.length ? <>
            <div className="chart-pair" key={`${selected}:${days[0].date}:${days.at(-1)?.date}`}>
              <TrendChart title="Error rate" tone="violet" points={days.map(({ date, errorRate }) => ({ date, value: errorRate }))} format={percent} step={0.0025} />
              <TrendChart title="p95 latency" tone="teal" points={days.map(({ date, p95 }) => ({ date, value: p95 }))} format={latency} step={50} />
            </div>
            <DailyRecords key={selected} rows={rows} />
          </> : <div className="panel-empty"><ChartNoAxesCombined size={22} aria-hidden="true" /><p>No daily observations match these filters.</p></div>}
        </section>
        <ServiceTable data={data} sort={result.filters.sort} selected={selected} onSelect={inspect}
          onSort={(sort) => setFilters((current) => current.sort === sort ? current : { ...current, sort })} />
        {data.data_quality_warnings.length > 0 && <details className="quality">
          <summary><Database size={16} aria-hidden="true" /> Dataset quality <span>{data.data_quality_warnings.length} notes</span>
            <ChevronDown className="disclosure-arrow" size={16} aria-hidden="true" /></summary>
          <ul>{data.data_quality_warnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul>
        </details>}
      </div>}
    </main>
  </>
}
