#!/usr/bin/env python3
"""Assign comparative pilot sessions and summarize human-recorded observations."""

import argparse
from pathlib import Path
import random
import sys

from pilot_plan import plan
from pilot_records import OBSERVATION_FIELDS, PLAN_FIELDS, REVIEW_FIELDS, index, read_csv, read_json, write_csv
from pilot_report import summary


def card(args):
    runs = index(read_csv(args.directory / "plan.csv", PLAN_FIELDS), "plan")
    if args.run_id not in runs:
        raise ValueError(f"Unknown run ID {args.run_id}")
    row = runs[args.run_id]
    case = read_json(args.directory / "fixtures.json")[row["case_id"]]
    print(f"{row['run_id']} | {row['host']} | {row['condition']} | {row['case_id']}")
    print(f"\nOpening prompt\n{case['prompt']}")
    print(f"\nParticipant task after delivery\n{case['task']}")
    if case.get("follow_up"):
        print(f"\nOptional fixture follow-up\n{case['follow_up']}")
    if row["condition"] == "checked-sources-only":
        topic = case["expected"].get("topic_id")
        if topic:
            notes = args.directory / "sources" / f"{topic}.txt"
            print(f"\nAttach {notes} to the opening message.")
            print("\n--- Checked source notes ---\n")
            print(notes.read_text(encoding="utf-8"), end="")
        else:
            print("\nThe checked catalogue has no in-scope packet for this case. Send the opening prompt by itself.")


def fields_for_review(args):
    rows = read_csv(args.directory / "plan.csv", PLAN_FIELDS)
    runs = index(rows, "plan")
    observations = index(read_csv(args.directory / "observations.csv", OBSERVATION_FIELDS), "observations", runs)
    candidates = []
    for row in rows:
        run_id = row["run_id"]
        if observations.get(run_id, {}).get("status") == "complete":
            candidates.append({"run_id": run_id, "case_id": row["case_id"]})
    random.Random(args.seed).shuffle(candidates)
    write_csv(args.directory / "review.csv", REVIEW_FIELDS, candidates)
    print(f"{len(candidates)} completed sessions listed in {args.directory / 'review.csv'}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    for name, action, help_text in (
        ("plan", plan, "create a new pilot directory and assign sessions"),
        ("card", card, "show the prompt and controlled setup for one run"),
        ("review", fields_for_review, "create a shuffled review sheet for completed runs"),
        ("summary", summary, "show observed counts by host and condition"),
    ):
        command = subparsers.add_parser(name, help=help_text)
        command.add_argument("directory", type=Path)
        command.set_defaults(action=action)
        if name in {"plan", "review"}:
            command.add_argument("--seed", type=int, default=20261202)
        if name in {"plan", "summary"}:
            command.add_argument("--case", action="append", help="limit to fixture ID, repeatable")
        if name == "card":
            command.add_argument("run_id")
    args = parser.parse_args()
    try:
        args.action(args)
    except (OSError, ValueError, KeyError) as error:
        print(f"pilot: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
