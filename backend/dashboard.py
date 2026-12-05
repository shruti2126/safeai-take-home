from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from math import fsum
from statistics import mean
from typing import Literal

from .usage_data import Dataset, UsageRow

Sort = Literal["error_rate", "p95_ms", "cost_usd"]


@dataclass
class Metrics:
    requests: int
    errors: int
    error_rate: float | None
    cost_usd: float | None
    cost_per_1000_requests: float | None


@dataclass
class ServiceSummary:
    service: str
    regions: list[str]
    observed_days: int
    requests: int
    errors: int
    error_rate: float | None
    latest_p95_ms: float | None
    latest_date: date
    cost_usd: float | None
    cost_per_1000_requests: float | None


@dataclass
class Regression:
    service: str
    previous_error_rate: float
    recent_error_rate: float
    previous_avg_daily_p95_ms: float | None
    recent_avg_daily_p95_ms: float | None
    recent_week_end: date


@dataclass
class DateRange:
    start: date | None
    end: date | None


@dataclass
class UsageAvailability:
    service: str
    date: date
    usage_data_missing: bool


@dataclass
class Dashboard:
    available_services: list[str]
    available_dates: DateRange
    kpis: Metrics
    services: list[ServiceSummary]
    daily_series: list[UsageRow]
    usage_availability: list[UsageAvailability]
    insights: list[Regression]
    data_quality_warnings: list[str]


def error_rate(rows: list[UsageRow]) -> float | None:
    requests = sum(row.requests for row in rows)
    return sum(row.errors for row in rows) / requests if requests else None


def summarize(rows: list[UsageRow]) -> Metrics:
    billed_rows = [row for row in rows if row.cost_usd is not None]
    cost = round(fsum(row.cost_usd for row in billed_rows), 2) if billed_rows else None
    billed_requests = sum(row.requests for row in billed_rows)
    cost_per_1000 = cost * 1000 / billed_requests if cost is not None and billed_requests else None
    return Metrics(
        requests=sum(row.requests for row in rows),
        errors=sum(row.errors for row in rows),
        error_rate=error_rate(rows),
        cost_usd=cost,
        cost_per_1000_requests=cost_per_1000,
    )


def summarize_service(service: str, rows: list[UsageRow]) -> ServiceSummary:
    metrics = summarize(rows)
    latest_date = rows[-1].date
    latest_rows = [row for row in rows if row.date == latest_date]
    # Separate regional p95s cannot be combined into a service-wide percentile.
    latest_p95 = latest_rows[0].p95_ms if len(latest_rows) == 1 else None
    return ServiceSummary(
        service=service,
        regions=sorted({row.region for row in rows}),
        observed_days=len({row.date for row in rows}),
        requests=metrics.requests,
        errors=metrics.errors,
        error_rate=metrics.error_rate,
        latest_p95_ms=latest_p95,
        latest_date=latest_date,
        cost_usd=metrics.cost_usd,
        cost_per_1000_requests=metrics.cost_per_1000_requests,
    )


def average_observed_p95(rows: list[UsageRow]) -> float | None:
    values = [row.p95_ms for row in rows if row.p95_ms is not None]
    return mean(values) if values else None


def detect_regression(service: str, rows: list[UsageRow], end: date) -> Regression | None:
    recent_start = end - timedelta(days=6)
    previous_start = end - timedelta(days=13)
    previous = [row for row in rows if previous_start <= row.date < recent_start]
    recent = [row for row in rows if recent_start <= row.date <= end]
    if len({row.date for row in previous}) != 7 or len({row.date for row in recent}) != 7:
        return None

    baseline, current = error_rate(previous), error_rate(recent)
    if baseline is None or current is None:
        return None
    if current < 2 * baseline or current - baseline < 0.005:
        return None
    return Regression(
        service, baseline, current,
        average_observed_p95(previous), average_observed_p95(recent), end,
    )


def get_usage_availability(
    rows: list[UsageRow], services: list[str], start: date, end: date,
) -> list[UsageAvailability]:
    observed = {(row.service, row.date) for row in rows}
    days = (start + timedelta(days=offset) for offset in range((end - start).days + 1))
    return [
        UsageAvailability(service=service, date=day, usage_data_missing=(service, day) not in observed)
        for day in days
        for service in services
    ]


def build_dashboard(
    dataset: Dataset,
    service: str | None,
    start: date | None,
    end: date | None,
    sort: Sort,
) -> Dashboard:
    rows = [
        row for row in dataset.rows
        if (service is None or row.service == service)
        and (start is None or row.date >= start)
        and (end is None or row.date <= end)
    ]
    grouped = defaultdict(list)
    for row in rows:
        grouped[row.service].append(row)

    summaries = [summarize_service(name, group) for name, group in grouped.items()]
    field = "latest_p95_ms" if sort == "p95_ms" else sort

    def sort_key(summary: ServiceSummary) -> tuple[float, str]:
        value = getattr(summary, field)
        return (-value if value is not None else float("inf"), summary.service)

    summaries.sort(key=sort_key)
    available_services = sorted({row.service for row in dataset.rows})
    availability = []
    insights = []
    if dataset.rows:
        earliest = dataset.rows[0].date
        latest = dataset.rows[-1].date
        date_range = DateRange(earliest, latest)
        availability = get_usage_availability(
            rows,
            [name for name in available_services if service is None or name == service],
            max(start or earliest, earliest),
            min(end or latest, latest),
        )
        if rows:
            insight_end = min(end, latest) if end is not None else latest
            for name, group in grouped.items():
                insight = detect_regression(name, group, insight_end)
                if insight:
                    insights.append(insight)
            insights.sort(key=lambda item: (-(item.recent_error_rate - item.previous_error_rate), item.service))
    else:
        date_range = DateRange(None, None)

    return Dashboard(
        available_services=available_services,
        available_dates=date_range,
        kpis=summarize(rows),
        services=summaries,
        daily_series=rows,
        usage_availability=availability,
        insights=insights,
        data_quality_warnings=dataset.warnings,
    )
