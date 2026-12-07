# /// script
# requires-python = ">=3.12"
# dependencies = ["openpyxl==3.1.5"]
# ///
"""Export PaisaRoll_V1_Master_and_Tests.xlsx to data/benchmarks/<version>/*.json.

Reproducible: no timestamps, stable key order, and the same workbook always gives byte-identical
output. Every file records the workbook's sha256 and the benchmark_version.

The workbook stores Excel's cached formula results. The exporter reads those cached values and
cross-checks the formulas it can recompute (city benchmarks, profile mapping, scenario
allocations). It fails loudly on any header change, missing cached value or mismatch.

Usage (from the repo root):
    uv run scripts/xlsx-export/export.py            # write data/benchmarks/v1/*.json
    uv run scripts/xlsx-export/export.py --check    # exit 1 if the committed JSON is stale

The workbook is in the private paisaroll-business repo. Without it, --check reports "skipped" and
exits 0, so public CI passes; run it locally with the business repo checked out.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import openpyxl

BENCHMARK_VERSION = "v1"
REPO = Path(__file__).resolve().parents[2]
# The workbook lives in the private paisaroll-business repo, at the same path it had here
# (owner decision, 2026-12-07). Point PAISAROLL_BUSINESS_REPO at a checkout of it; by default a
# sibling folder named paisaroll-business is used.
SOURCE_PATH = "docs/business/source/PaisaRoll_V1_Master_and_Tests.xlsx"
BUSINESS_REPO = Path(os.environ.get("PAISAROLL_BUSINESS_REPO", REPO.parent / "paisaroll-business"))
WORKBOOK = BUSINESS_REPO / SOURCE_PATH
OUT_DIR = REPO / "data/benchmarks" / BENCHMARK_VERSION
GENERATOR = "scripts/xlsx-export/export.py"

# Computed (formula) cells carry float noise such as 0.15000000000000002; round them for output.
COMPUTED_DP = 10

RULE_KEYS = {
    "Emergency target multiple": "emergency_target_multiple",
    "Emergency rate": "emergency_rate",
    "Lifestyle rate": "lifestyle_rate",
    "Roll before": "roll_rate_before_emergency_complete",
    "Roll after": "roll_rate_after_emergency_complete",
    "Roll cap multiple": "roll_cap_multiple",
    "Salary rounding": "salary_rounding_inr",
}

HEADERS = {
    "Rules": ["Parameter", "Value", "Status"],
    "City factors": ["City", "Salary factor", "Status"],
    "Mumbai profiles": [
        "Age min", "Age max", "Bracket", "Salary INR", "Home bills", "Daily needs", "Family", "EMIs",
        "Health", "Term", "Essentials", "Emergency", "Lifestyle", "Roll", "Investment before",
        "Investment after", "Total before", "Total after",
    ],
    "City salary master": [
        "City", "Age min", "Age max", "Bracket", "Mumbai INR", "City factor", "City benchmark INR",
        "Status",
    ],
    "Scenario tests": [
        "Scenario", "Salary INR", "Mandatory INR", "Emergency opening", "Roll opening", "Roll spend",
        "EF target", "EF complete", "EF contribution", "Lifestyle", "Roll contribution", "Investment",
        "Roll closing", "Deficit", "Unfunded Roll spend", "Allocation check", "Expected EF",
        "Expected lifestyle", "Expected Roll", "Expected investment", "Expected closing",
        "Test result",
    ],
}

BRACKETS = ("Affordable", "Comfortable", "Premium")

# Rows where the workbook's cached benchmark is off by one rounding step (see build()).
EXPECTED_CACHED_DIFFS = 20


class ExportError(Exception):
    pass


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(ws, expected_header: list[str]) -> list[list]:
    data = [[c.value for c in r] for r in ws.iter_rows()]
    data = [r for r in data if any(v is not None for v in r)]
    header = [str(v).strip() if v is not None else "" for v in data[0]]
    if header != expected_header:
        raise ExportError(f"{ws.title}: header changed.\n  expected {expected_header}\n  found    {header}")
    body = data[1:]
    for i, r in enumerate(body, start=2):
        for j, v in enumerate(r):
            if v is None:
                raise ExportError(f"{ws.title}!{openpyxl.utils.get_column_letter(j + 1)}{i}: empty or no cached value")
    return body


def computed(v: float) -> float | int:
    """Round a formula result; whole numbers stay ints so the JSON has no '.0' noise."""
    r = round(float(v), COMPUTED_DP)
    return int(r) if r == int(r) else r


def excel_round(x: Decimal) -> Decimal:
    """Excel ROUND(x, 0): half away from zero (money here is never negative)."""
    return x.quantize(Decimal(1), rounding=ROUND_HALF_UP)


def header(sheet: str, sha: str) -> dict:
    return {
        "benchmark_version": BENCHMARK_VERSION,
        "source": {
            "file": SOURCE_PATH,
            "sha256": sha,
            "sheet": sheet,
        },
        "generated_by": GENERATOR,
    }


def build(workbook: Path) -> dict[str, dict]:
    sha = sha256(workbook)
    wb_f = openpyxl.load_workbook(workbook, data_only=False)
    wb_v = openpyxl.load_workbook(workbook, data_only=True)

    # Rules
    rules = {}
    for label, value, status in rows(wb_v["Rules"], HEADERS["Rules"]):
        key = RULE_KEYS.get(str(label).strip())
        if key is None:
            raise ExportError(f"Rules: unknown parameter {label!r}")
        rules[key] = {"label": label, "value": value, "status": status}
    if set(rules) != set(RULE_KEYS.values()):
        raise ExportError(f"Rules: missing {sorted(set(RULE_KEYS.values()) - set(rules))}")
    rounding = Decimal(str(rules["salary_rounding_inr"]["value"]))

    # City factors
    cities = []
    factor_by_city = {}
    for city, factor, status in rows(wb_v["City factors"], HEADERS["City factors"]):
        cities.append({"city": city, "salary_factor": factor, "status": status})
        factor_by_city[city] = Decimal(str(factor))

    # Mumbai profiles (inputs as stored; computed columns rounded)
    profiles = []
    salary_by_band = {}
    for r in rows(wb_v["Mumbai profiles"], HEADERS["Mumbai profiles"]):
        if r[2] not in BRACKETS:
            raise ExportError(f"Mumbai profiles: unknown bracket {r[2]!r}")
        profiles.append(
            {
                "age_min": r[0],
                "age_max": r[1],
                "bracket": r[2],
                "salary_inr": r[3],
                "shares": {
                    "home_bills": r[4],
                    "daily_needs": r[5],
                    "family": r[6],
                    "emis": r[7],
                    "health": r[8],
                    "term": r[9],
                },
                "workbook_computed": {
                    "essentials": computed(r[10]),
                    "emergency": computed(r[11]),
                    "lifestyle": computed(r[12]),
                    "roll": computed(r[13]),
                    "investment_before": computed(r[14]),
                    "investment_after": computed(r[15]),
                    "total_before": computed(r[16]),
                    "total_after": computed(r[17]),
                },
            }
        )
        salary_by_band[(r[0], r[1], r[2])] = r[3]
    if len(profiles) != 27:
        raise ExportError(f"Mumbai profiles: expected 27 rows, found {len(profiles)}")

    # City salary master, cross-checked against ROUND(Mumbai x factor / rounding) x rounding
    master = []
    cached_differs = 0
    for r in rows(wb_v["City salary master"], HEADERS["City salary master"]):
        city, amin, amax, bracket, mumbai, factor, bench, status = r
        if salary_by_band.get((amin, amax, bracket)) != mumbai:
            raise ExportError(f"City salary master: {city} {amin}-{amax} {bracket} Mumbai INR {mumbai} != profile")
        if factor_by_city.get(city) != Decimal(str(factor)):
            raise ExportError(f"City salary master: {city} factor {factor} != City factors sheet")
        # Owner decision 2026-12-05: the exact formula is the truth. The workbook's cached value was
        # calculated in floating point, so exact halves (31.5) became 31.4999... and rounded down on
        # 20 rows. Keep the cached value alongside wherever it differs.
        exact = excel_round(Decimal(mumbai) * Decimal(str(factor)) / rounding) * rounding
        row = {
            "city": city,
            "age_min": amin,
            "age_max": amax,
            "bracket": bracket,
            "mumbai_inr": mumbai,
            "city_factor": factor,
            "city_benchmark_inr": int(exact),
            "status": status,
        }
        if Decimal(str(bench)) != exact:
            if abs(Decimal(str(bench)) - exact) != rounding:
                raise ExportError(f"City salary master: {city} {amin}-{amax} {bracket} cached {bench} vs exact {exact}")
            row["workbook_cached_inr"] = int(bench)
            cached_differs += 1
        master.append(row)
    if len(master) != 405:
        raise ExportError(f"City salary master: expected 405 rows, found {len(master)}")
    if cached_differs != EXPECTED_CACHED_DIFFS:
        raise ExportError(f"City salary master: {cached_differs} cached values differ, expected {EXPECTED_CACHED_DIFFS}")

    # Scenario tests: inputs, the workbook's expected values, and its computed columns
    formulas = {r[0].value: r for r in wb_f["Scenario tests"].iter_rows(min_row=2) if r[0].value}
    scenarios = []
    for r in rows(wb_v["Scenario tests"], HEADERS["Scenario tests"]):
        if r[21] != "PASS":
            raise ExportError(f"Scenario tests: {r[0]!r} is {r[21]!r} in the workbook")
        if r[0] not in formulas:
            raise ExportError(f"Scenario tests: {r[0]!r} has no formula row")
        scenarios.append(
            {
                "scenario": r[0],
                "inputs": {
                    "salary_inr": r[1],
                    "mandatory_inr": r[2],
                    "emergency_opening_inr": r[3],
                    "roll_opening_inr": r[4],
                    "roll_spend_inr": r[5],
                },
                "expected": {
                    "emergency_contribution_inr": r[16],
                    "lifestyle_inr": r[17],
                    "roll_contribution_inr": r[18],
                    "investment_inr": r[19],
                    "roll_closing_inr": r[20],
                },
                "workbook_computed": {
                    "emergency_target_inr": computed(r[6]),
                    "emergency_complete": bool(r[7]),
                    "emergency_contribution_inr": computed(r[8]),
                    "lifestyle_inr": computed(r[9]),
                    "roll_contribution_inr": computed(r[10]),
                    "investment_inr": computed(r[11]),
                    "roll_closing_inr": computed(r[12]),
                    "deficit_inr": computed(r[13]),
                    "unfunded_roll_spend_inr": computed(r[14]),
                    "allocation_check_inr": computed(r[15]),
                    "test_result": r[21],
                },
            }
        )
    if len(scenarios) != 16:
        raise ExportError(f"Scenario tests: expected 16 rows, found {len(scenarios)}")

    return {
        "rules.json": {**header("Rules", sha), "rules": rules},
        "city-factors.json": {**header("City factors", sha), "cities": cities},
        "mumbai-profiles.json": {**header("Mumbai profiles", sha), "profiles": profiles},
        "city-salary-master.json": {**header("City salary master", sha), "rows": master},
        "scenario-tests.json": {**header("Scenario tests", sha), "scenarios": scenarios},
    }


def render(doc: dict) -> str:
    return json.dumps(doc, indent=2, ensure_ascii=False) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="fail if the committed JSON differs")
    args = ap.parse_args()
    if not WORKBOOK.exists():
        where = f"{WORKBOOK} (set PAISAROLL_BUSINESS_REPO to a checkout of the private paisaroll-business repo)"
        if args.check:
            print(f"skipped: workbook not found at {where}")
            return 0
        print(f"export failed: workbook not found at {where}", file=sys.stderr)
        return 2
    try:
        files = build(WORKBOOK)
    except ExportError as e:
        print(f"export failed: {e}", file=sys.stderr)
        return 2
    stale = []
    for name, doc in files.items():
        path = OUT_DIR / name
        text = render(doc)
        if args.check:
            if not path.exists() or path.read_text(encoding="utf-8") != text:
                stale.append(name)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
            print(f"wrote {path.relative_to(REPO)}")
    if stale:
        print(f"stale: {', '.join(stale)}. Run: uv run {GENERATOR}", file=sys.stderr)
        return 1
    if args.check:
        print("data/benchmarks up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
