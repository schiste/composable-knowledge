#!/usr/bin/env python3
"""Assign comparative pilot sessions and summarize human-recorded observations."""

import argparse
import csv
import json
from pathlib import Path
import random
import sys
import uuid


ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "examples/evaluation/creation-prompts.json"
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
LABELS = {
    "status": {"complete", "blocked", "aborted"},
    "invocation": {"yes", "no", "unclear"},
    "useful_delivery": {"yes", "no", "unclear"},
    "delivery": {"interactive", "text", "both", "none", "other", "unclear"},
    "evidence_inspection": {"yes", "no", "unclear"},
    "follow_up_evidence": {"yes", "no", "unclear"},
    "comprehension": {"correct", "partial", "incorrect"},
}
COUNTS = ("corrective_prompts", "design_prompts", "factual_errors", "critical_factual_errors")
TIMES = ("seconds_to_useful_delivery", "seconds_to_finish")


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


def cases_for(case_ids):
    cases = {case["id"]: case for case in read_json(FIXTURE)["cases"]}
    if case_ids:
        unknown = set(case_ids) - cases.keys()
        if unknown:
            raise ValueError(f"Unknown fixtures: {', '.join(sorted(unknown))}")
        return {case_id: cases[case_id] for case_id in case_ids}
    return {case_id: case for case_id, case in cases.items() if case["kind"] != "direct"}


def plan(args):
    cases = cases_for(args.case)
    rng = random.Random(args.seed)
    order = list(cases)
    sequence = list(CONDITIONS)
    rng.shuffle(order)
    rng.shuffle(sequence)
    base_position = {case_id: offset for offset, case_id in enumerate(order)}
    rows = []
    for host_index, host in enumerate(HOSTS):
        for block_index in range(len(CONDITIONS)):
            block = order.copy()
            rng.shuffle(block)
            for position, case_id in enumerate(block, start=1):
                condition = sequence[(base_position[case_id] + host_index + block_index) % len(CONDITIONS)]
                rows.append(dict(run_id=uuid.uuid4().hex[:12], host=host, block=block_index + 1,
                                 position=position, case_id=case_id, condition=condition))
    catalogue = read_json(ROOT / "data/catalogue.json")
    topics = {case["expected"]["topic_id"] for case in cases.values() if "topic_id" in case["expected"]}
    packets = {topic: checked_packet(catalogue, topic) for topic in sorted(topics)}
    args.directory.mkdir(parents=True, exist_ok=False)
    (args.directory / "responses").mkdir()
    (args.directory / "sources").mkdir()
    for topic, packet in packets.items():
        (args.directory / "sources" / f"{topic}.txt").write_text(packet, encoding="utf-8")
    (args.directory / "fixtures.json").write_text(json.dumps(cases, ensure_ascii=False, indent=2) + "\n",
                                                 encoding="utf-8")
    (args.directory / "design.json").write_text(json.dumps(
        {"seed": args.seed, "cases": list(cases), "hosts": HOSTS, "conditions": CONDITIONS,
         "catalogue_version": catalogue["version"]},
        ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_csv(args.directory / "plan.csv", PLAN_FIELDS, rows)
    write_csv(args.directory / "observations.csv", OBSERVATION_FIELDS,
              (dict(run_id=row["run_id"]) for row in rows))
    print(f"{len(rows)} planned sessions in {args.directory / 'plan.csv'}")


def format_citations(evidence, sources):
    for citation in evidence:
        source = sources[citation["source_id"]]
        version = f", {source['version']}" if source.get("version") else ""
        yield f"  {source['title']}{version} | {citation['locator']} | {source['url']}"


def checked_packet(catalogue, topic):
    entry = next((entry for entry in catalogue["entries"]
                  if entry["kind"] == "topic_pack" and entry["id"] == topic), None)
    if entry is None:
        raise ValueError(f"Missing checked pack for {topic}")
    pack = read_json(ROOT / "data/packs" / topic / f"{entry['version']}.json")
    if pack["uri"] != entry["uri"] or pack["publication"]["status"] != "curated":
        raise ValueError(f"The pack for {topic} is outside the checked catalogue")
    sources = {source["id"]: source for source in pack["sources"]
               if source.get("review", {}).get("status") == "reviewed" and source["rights"]["link"]}
    if not sources:
        raise ValueError(f"No linkable checked sources for {topic}")
    scope = pack["scope"]
    lines = [
        f"Checked source notes for {pack['title']} ({scope['from']} through {scope['through']}).",
        f"Pack version: {pack['uri']}",
        "Use these notes within their documented scope. Each claim lists the reviewed source and locator.",
    ]
    checked_claims = set()
    for claim in pack["claims"]:
        evidence = claim["evidence"]
        if claim["review"]["status"] == "reviewed" and evidence and all(
            citation["source_id"] in sources for citation in evidence
        ):
            checked_claims.add(claim["id"])
            lines.extend(("", f"- {claim['statement']}", *format_citations(evidence, sources)))
    lines.extend(("", "Checked event dates"))
    for event in pack["events"]:
        date = event.get("date")
        if date and checked_claims.intersection(event["claim_ids"]):
            first, last = date["from"], date["through"]
            when = first if first == last else f"{first} through {last}"
            lines.append(f"- {event['title']} | {when} | {date['precision']}")
    lines.extend(("", "Checked places"))
    for place in pack["places"]:
        evidence = place["evidence"]
        if evidence and all(citation["source_id"] in sources for citation in evidence):
            lines.append(f"- {place['title']} ({place['role']})")
            geometry = place.get("geometry")
            if geometry and any(citation["source_id"] == geometry["source_id"] for citation in evidence):
                lon, lat = geometry["coordinates"]
                lines.append(f"  Longitude {lon}, latitude {lat} | {geometry['role']} | {geometry['precision']}")
            if place.get("geometry_note"):
                lines.append(f"  {place['geometry_note']}")
            lines.extend(format_citations(evidence, sources))
    if pack["media"]:
        lines.extend(("", "Checked media records"))
    for medium in pack["media"]:
        source = sources.get(medium["source_id"])
        if source and medium["rights"]["link"]:
            lines.append(f"- {medium['title']} | {medium['attribution']} | {source['url']}")
    return "\n".join(lines) + "\n"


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


def validate(row):
    for field, permitted in LABELS.items():
        value = row.get(field, "")
        if value and value not in permitted:
            raise ValueError(f"{row['run_id']}: {field} must be one of {', '.join(sorted(permitted))}")
    for field in (*COUNTS, *TIMES):
        value = row.get(field, "")
        if value and (not value.isascii() or not value.isdecimal()):
            raise ValueError(f"{row['run_id']}: {field} must be a nonnegative integer")
    for first, last in (("critical_factual_errors", "factual_errors"),
                        ("seconds_to_useful_delivery", "seconds_to_finish")):
        if row.get(first) and row.get(last) and int(row[first]) > int(row[last]):
            raise ValueError(f"{row['run_id']}: {first} exceeds {last}")


def distribution(rows, field):
    values = [row[field] for row in rows if row.get(field)]
    if not values:
        return None
    frequencies = {value: values.count(value) for value in sorted(set(values))}
    return f"{', '.join(f'{value} {count}' for value, count in frequencies.items())} (n={len(values)})"


def average(rows, field):
    values = [int(row[field]) for row in rows if row.get(field)]
    if not values:
        return None
    return f"mean {sum(values) / len(values):.1f}, total {sum(values)} (n={len(values)})"


def summary(args):
    rows = read_csv(args.directory / "plan.csv", PLAN_FIELDS)
    runs = index(rows, "plan")
    observations = index(read_csv(args.directory / "observations.csv", OBSERVATION_FIELDS), "observations", runs)
    review_path = args.directory / "review.csv"
    reviews = index(read_csv(review_path, REVIEW_FIELDS), "review", runs) if review_path.exists() else {}
    for row in (*observations.values(), *reviews.values()):
        validate(row)
    for run_id, review in reviews.items():
        if review["case_id"] != runs[run_id]["case_id"]:
            raise ValueError(f"{run_id}: review case does not match the plan")
    for host in HOSTS:
        for condition in CONDITIONS:
            group = [row for row in rows if row["host"] == host and row["condition"] == condition
                     and (not args.case or row["case_id"] in args.case)]
            seen = [observations[row["run_id"]] for row in group if row["run_id"] in observations]
            judged = [reviews[row["run_id"]] for row in group if row["run_id"] in reviews]
            print(f"\n{host} | {condition} | planned {len(group)}")
            for field in ("status", "invocation", "useful_delivery", "delivery", "evidence_inspection", "follow_up_evidence"):
                result = distribution(seen, field)
                if result:
                    print(f"  {field}: {result}")
            result = distribution(judged, "comprehension")
            if result:
                print(f"  comprehension: {result}")
            for field in (*COUNTS, *TIMES):
                result = average(judged if field in COUNTS[2:] else seen, field)
                if result:
                    print(f"  {field}: {result}")
            if not any(row.get("status") for row in seen):
                print("  no session statuses recorded")
    print("\nEach metric uses its recorded responses. An omitted metric has no recorded values.")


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
