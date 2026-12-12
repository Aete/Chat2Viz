"""Build hourly / daily / monthly S-DoT tables for Supabase (FR-001).

REQ-DATA-06: the raw CSVs write 측정시간 in 12-hour form with no AM/PM
(e.g. 2023-08-01_01:07:00 appears twice a day). Within one sensor and one
date the rows are in time order: 12, 01 ... 11 (AM), then 12, 01 ... 11 (PM).
We walk that order and switch to PM when the clock goes back.

REQ-DATA-02/03: values outside the limits in src/config/sensorRanges.json are
dropped before averaging.

REQ-DATA-05 (B): daily and monthly tables are pre-aggregated so long ranges
do not time out. Each row keeps the sample count `n` so averages over
several rows can be weighted correctly.

Stdlib only. Usage (from the project root):
    python pipeline/build_environment_tables.py
Output: pipeline/output/environment_{hourly,daily,monthly}.csv.gz
"""

from __future__ import annotations

import csv
import gzip
import json
import os
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(ROOT, "pipeline", "raw_data", "s_dot_nature_2023")
OUT_DIR = os.path.join(ROOT, "pipeline", "output")
RANGES_FILE = os.path.join(ROOT, "src", "config", "sensorRanges.json")

# Column names in the raw CSV (cp949).
COL_SERIAL = "시리얼"
COL_TIME = "측정시간"
VALUE_COLS = {
    "temperature": "온도 평균(℃)",
    "humidity": "습도 평균(%)",
    "noise": "소음 평균(dB)",
}
METRICS = list(VALUE_COLS)


def load_ranges() -> dict[str, tuple[float, float]]:
    with open(RANGES_FILE, encoding="utf-8") as f:
        cfg = json.load(f)
    return {m: tuple(cfg[m]["valid"]) for m in METRICS}


def parse_value(raw: str, limits: tuple[float, float]) -> float | None:
    try:
        v = float(raw)
    except (TypeError, ValueError):
        return None  # empty or text codes
    lo, hi = limits
    return v if lo <= v <= hi else None


class Acc:
    """Sum and count per metric."""

    __slots__ = ("s", "n")

    def __init__(self) -> None:
        self.s = [0.0] * len(METRICS)
        self.n = [0] * len(METRICS)

    def add(self, values: list[float | None]) -> None:
        for i, v in enumerate(values):
            if v is not None:
                self.s[i] += v
                self.n[i] += 1

    def merge(self, other: "Acc") -> None:
        for i in range(len(METRICS)):
            self.s[i] += other.s[i]
            self.n[i] += other.n[i]

    def row(self) -> list[str]:
        out = []
        for s, n in zip(self.s, self.n):
            out += [f"{s / n:.3f}" if n else "", str(n)]
        return out


def read_file(path: str, ranges, stats) -> dict[tuple[str, str], Acc]:
    """Returns {(serial, 'YYYY-MM-DD HH:00'): Acc} for one raw file."""
    with open(path, encoding="cp949", errors="replace", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        idx_serial = header.index(COL_SERIAL)
        idx_time = header.index(COL_TIME)
        idx_vals = [header.index(VALUE_COLS[m]) for m in METRICS]

        # (serial, date) -> [prev_hour12, pm]
        clock: dict[tuple[str, str], list] = {}
        seen_rows: set[tuple] = set()
        hourly: dict[tuple[str, str], Acc] = defaultdict(Acc)

        for row in reader:
            if len(row) <= max(idx_vals):
                stats["short_rows"] += 1
                continue
            serial = row[idx_serial].strip()
            stamp = row[idx_time].strip()  # 2023-08-01_01:07:00
            try:
                date, hms = stamp.split("_")
                h12 = int(hms[:2]) % 12  # 12 -> 0
            except ValueError:
                stats["bad_time"] += 1
                continue

            raw_vals = tuple(row[i] for i in idx_vals)
            key = (serial, stamp, raw_vals)
            if key in seen_rows:  # exact duplicate row
                stats["dup_rows"] += 1
                continue
            seen_rows.add(key)

            state = clock.setdefault((serial, date), [-1, False])
            # Strictly lower only: some sensors log twice an hour (12 12 01 01 ...),
            # so a repeated hour is not the AM -> PM switch.
            if state[0] >= 0 and h12 < state[0]:
                if state[1]:
                    stats["third_cycle"] += 1  # clock went back twice: data out of order
                state[1] = True
            state[0] = h12
            hour = h12 + (12 if state[1] else 0)

            values = [parse_value(v, ranges[m]) for v, m in zip(raw_vals, METRICS)]
            stats["removed"] += sum(
                1 for v, raw in zip(values, raw_vals) if v is None and raw.strip()
            )
            hourly[(serial, f"{date} {hour:02d}:00")].add(values)
            stats["rows"] += 1
    return hourly


def main() -> int:
    ranges = load_ranges()
    os.makedirs(OUT_DIR, exist_ok=True)
    files = sorted(f for f in os.listdir(RAW_DIR) if f.endswith(".csv"))
    stats: dict[str, int] = defaultdict(int)
    daily: dict[tuple[str, str], Acc] = defaultdict(Acc)
    monthly: dict[tuple[str, str], Acc] = defaultdict(Acc)
    hour_hist = [0] * 24

    head = ["serial", "period"]
    for m in METRICS:
        head += [f"{m}_avg", f"{m}_n"]

    hourly_path = os.path.join(OUT_DIR, "environment_hourly.csv.gz")
    with gzip.open(hourly_path, "wt", encoding="utf-8", newline="") as gz:
        out = csv.writer(gz)
        out.writerow(head)
        for i, name in enumerate(files, 1):
            hourly = read_file(os.path.join(RAW_DIR, name), ranges, stats)
            for (serial, period), acc in sorted(hourly.items()):
                out.writerow([serial, period, *acc.row()])
                hour_hist[int(period[11:13])] += 1
                daily[(serial, period[:10])].merge(acc)
                monthly[(serial, period[:7] + "-01")].merge(acc)
            print(f"[{i}/{len(files)}] {name}: {len(hourly):,} hourly rows", flush=True)

    for label, table in (("daily", daily), ("monthly", monthly)):
        path = os.path.join(OUT_DIR, f"environment_{label}.csv.gz")
        with gzip.open(path, "wt", encoding="utf-8", newline="") as gz:
            out = csv.writer(gz)
            out.writerow(head)
            for (serial, period), acc in sorted(table.items()):
                out.writerow([serial, period, *acc.row()])
        print(f"{label}: {len(table):,} rows")

    print("stats:", dict(stats))
    print("hourly rows per hour of day:", hour_hist)
    return 0


if __name__ == "__main__":
    sys.exit(main())
