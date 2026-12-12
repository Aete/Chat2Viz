r"""Load pipeline/output/environment_*.csv.gz into Supabase (FR-001 REQ-DATA-05/06).

The tables come from supabase/migrations/*.sql: run them in the SQL Editor or
pass --migrate (the SQL is safe to run again). The CSV files come from
pipeline/build_environment_tables.py.

Connection: reads SUPABASE_PASSWORD and VITE_SUPABASE_URL from .env (or the
environment). It connects through the Supabase session pooler, the same host
pipeline/process_sensor_metadata.ipynb uses. Override with SUPABASE_POOLER_HOST
and SUPABASE_POOLER_PORT if your project uses another region.

Each table is emptied and loaded in one transaction: if a load fails, the
table keeps its old rows.

Setup (from the project root):
    python -m venv .venv
    .venv\Scripts\python -m pip install -r pipeline/requirements.txt
Usage:
    .venv\Scripts\python pipeline/load_environment_tables.py --check          # connect, show sizes only
    .venv\Scripts\python pipeline/load_environment_tables.py --migrate        # SQL + all three tables
    .venv\Scripts\python pipeline/load_environment_tables.py monthly daily    # some tables only
"""

from __future__ import annotations

import argparse
import gzip
import os
import re
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIGRATIONS_DIR = os.path.join(ROOT, "supabase", "migrations")
OUT_DIR = os.path.join(ROOT, "pipeline", "output")
TABLES = ("monthly", "daily", "hourly")  # small first
DEFAULT_POOLER = "aws-1-ap-southeast-2.pooler.supabase.com"
CHUNK = 1 << 20


def read_env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    if not os.path.exists(path):
        return values
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def setting(env: dict[str, str], key: str, default: str | None = None) -> str | None:
    return os.environ.get(key) or env.get(key) or default


def connect():
    try:
        import psycopg
    except ImportError:
        sys.exit('psycopg is not installed. Run: pip install "psycopg[binary]"')

    env = read_env_file(os.path.join(ROOT, ".env"))
    password = setting(env, "SUPABASE_PASSWORD")
    url = setting(env, "VITE_SUPABASE_URL") or ""
    match = re.match(r"https://([a-z0-9]+)\.supabase\.co", url)
    if not password or not match:
        sys.exit("SUPABASE_PASSWORD and VITE_SUPABASE_URL must be set in .env")

    ref = match.group(1)
    host = setting(env, "SUPABASE_POOLER_HOST", DEFAULT_POOLER)
    port = int(setting(env, "SUPABASE_POOLER_PORT", "5432"))  # 5432 = session mode
    print(f"Connecting to {host}:{port} as postgres.{ref[:4]}... (session pooler)")
    return psycopg.connect(
        host=host,
        port=port,
        dbname="postgres",
        user=f"postgres.{ref}",
        password=password,
        sslmode="require",
        connect_timeout=20,
        autocommit=True,  # each load() opens its own transaction
    )


def show_sizes(conn) -> None:
    with conn.cursor() as cur:
        cur.execute("select pg_size_pretty(pg_database_size(current_database()))")
        print(f"Database size: {cur.fetchone()[0]}")
        cur.execute(
            """select c.relname, pg_size_pretty(pg_total_relation_size(c.oid)), c.reltuples::bigint
                 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'public' and c.relkind = 'r'
                order by pg_total_relation_size(c.oid) desc limit 8"""
        )
        for name, size, rows in cur.fetchall():
            print(f"  {name:<28} {size:>10}  ~{max(rows, 0):,} rows")


def table_exists(conn, table: str) -> bool:
    with conn.cursor() as cur:
        cur.execute("select to_regclass(%s)", (f"public.{table}",))
        return cur.fetchone()[0] is not None


def migrate(conn) -> None:
    files = sorted(f for f in os.listdir(MIGRATIONS_DIR) if f.endswith(".sql"))
    for name in files:
        with open(os.path.join(MIGRATIONS_DIR, name), encoding="utf-8") as f:
            sql = f.read()
        print(f"Running {name} ...", flush=True)
        with conn.transaction(), conn.cursor() as cur:
            cur.execute(sql)  # several statements, no parameters
    print("  migrations done")


def verify(conn) -> None:
    """Call the app's RPC the way the browser does, for 2023-08-01 14:00-15:00."""
    with conn.cursor() as cur:
        cur.execute("select serial from public.environment_monthly group by serial order by serial limit 5")
        serials = [r[0] for r in cur.fetchall()]
        if not serials:
            print("Check skipped: environment_hourly is empty.")
            return
        cur.execute(
            "select * from public.sensor_avg_by_period(%s, %s, %s, 'temperature')",
            (serials, "2023-08-01T14:00:00Z", "2023-08-01T15:00:00Z"),
        )
        rows = cur.fetchall()
    print(f"Check: sensor_avg_by_period at 2023-08-01 14:00 -> {len(rows)} of {len(serials)} sensors")
    for serial, value, source in rows:
        print(f"  {serial}  {value:.1f} °C  ({source})")


def load(conn, label: str) -> None:
    table = f"environment_{label}"
    path = os.path.join(OUT_DIR, f"{table}.csv.gz")
    if not os.path.exists(path):
        sys.exit(f"{path} not found. Run pipeline/build_environment_tables.py first.")
    if not table_exists(conn, table):
        sys.exit(f"public.{table} does not exist. Run the SQL migration first.")

    print(f"Loading {table} from {os.path.basename(path)} ...", flush=True)
    started = time.time()
    sent = 0
    with conn.transaction():
        with conn.cursor() as cur:
            cur.execute("set local statement_timeout = 0")
            cur.execute(f"truncate public.{table}")
            copy_sql = f"copy public.{table} from stdin with (format csv, header true)"
            with cur.copy(copy_sql) as copy, gzip.open(path, "rb") as gz:
                # A cut-off .gz raises EOFError here, so the transaction rolls back.
                while chunk := gz.read(CHUNK):
                    copy.write(chunk)
                    sent += len(chunk)
                    if sent % (64 * CHUNK) < CHUNK:
                        print(f"  {sent / 1e6:,.0f} MB sent", flush=True)
            cur.execute(f"select count(*) from public.{table}")
            rows = cur.fetchone()[0]
    print(f"  done: {rows:,} rows in {time.time() - started:,.0f} s")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("tables", nargs="*", help="monthly, daily, hourly (default: all)")
    parser.add_argument("--check", action="store_true", help="connect and show sizes only")
    parser.add_argument("--migrate", action="store_true", help="run supabase/migrations/*.sql first")
    args = parser.parse_args()
    unknown = set(args.tables) - set(TABLES)
    if unknown:
        parser.error(f"unknown table: {', '.join(sorted(unknown))}")

    with connect() as conn:
        show_sizes(conn)
        if args.check:
            return 0
        if args.migrate:
            migrate(conn)
        for label in [t for t in TABLES if t in (args.tables or TABLES)]:
            load(conn, label)
        with conn.cursor() as cur:
            cur.execute("analyze public.environment_monthly, public.environment_daily, public.environment_hourly")
        verify(conn)
        show_sizes(conn)
    return 0


if __name__ == "__main__":
    sys.exit(main())
