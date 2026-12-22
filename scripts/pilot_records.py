"""Pilot files: their columns, and how to read and write them."""

import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HOSTS = ("ChatGPT", "Claude")
CONDITIONS = ("host-alone", "checked-sources-only", "integrated")
PLAN_FIELDS = ("run_id", "host", "block", "position", "case_id", "condition")
OBSERVATION_FIELDS = (
    "run_id", "date", "model", "status", "invocation", "useful_delivery",
    "delivery", "evidence_inspection", "follow_up_evidence", "corrective_prompts", "design_prompts",
    "seconds_to_useful_delivery", "seconds_to_finish", "notes",
)
REVIEW_FIELDS = (
    "run_id", "case_id", "comprehension", "factual_errors",
    "critical_factual_errors", "error_details",
)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_csv(path, fields):
    with path.open(encoding="utf-8", newline="") as stream:
        reader = csv.DictReader(stream)
        if tuple(reader.fieldnames or ()) != fields:
            raise ValueError(f"{path}: expected CSV columns {', '.join(fields)}")
        rows = list(reader)
    if any(None in row or None in row.values() for row in rows):
        raise ValueError(f"{path}: a row has a different number of values than the header")
    return [{field: value.strip() for field, value in row.items()} for row in rows]


def write_csv(path, fields, rows):
    with path.open("x", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def index(rows, name, runs=None):
    observed = {}
    for row in rows:
        run_id = row["run_id"]
        if not run_id or run_id in observed:
            raise ValueError(f"{name}: missing or duplicate run ID {run_id!r}")
        if runs is not None and run_id not in runs:
            raise ValueError(f"{name}: unknown run ID {run_id}")
        observed[run_id] = row
    return observed
