import json
from dataclasses import dataclass, replace
from datetime import date
from pathlib import Path


@dataclass(frozen=True)
class UsageRow:
    date: date
    service: str
    region: str
    requests: int
    errors: int
    p95_ms: float | None
    cost_usd: float | None


@dataclass(frozen=True)
class Dataset:
    rows: list[UsageRow]
    warnings: list[str]


def load_usage(path: Path) -> Dataset:
    with path.open(encoding="utf-8") as file:
        records = json.load(file)
    rows = [
        UsageRow(**{**record, "date": date.fromisoformat(record["date"])})
        for record in records
    ]
    return clean_usage(rows)


def clean_usage(rows: list[UsageRow]) -> Dataset:
    unique_rows = dict.fromkeys(rows)
    keys = {(row.date, row.service, row.region) for row in unique_rows}
    cleaned = []
    warnings = []

    duplicate_count = len(rows) - len(unique_rows)
    if duplicate_count:
        warnings.append(f"Removed {duplicate_count} exact duplicate record(s).")

    for row in sorted(unique_rows, key=lambda row: (row.date, row.service, row.region)):
        label = f"{row.service} on {row.date}"
        lowercase = row.service.lower()
        if lowercase != row.service and (row.date, lowercase, row.region) in keys:
            warnings.append(f"Excluded {label} because it conflicts with {lowercase}.")
            continue
        if row.p95_ms is None:
            warnings.append(f"Missing p95 latency for {label}.")
        if row.cost_usd is not None and row.cost_usd < 0:
            warnings.append(f"Excluded negative cost for {label}.")
            row = replace(row, cost_usd=None)
        cleaned.append(row)

    return Dataset(cleaned, warnings)
