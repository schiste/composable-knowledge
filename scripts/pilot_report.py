"""Check recorded observations and count them by host and condition."""

from pilot_records import CONDITIONS, HOSTS, OBSERVATION_FIELDS, PLAN_FIELDS, REVIEW_FIELDS, index, read_csv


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
