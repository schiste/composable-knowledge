"""Assign pilot sessions and write the checked source notes for each topic."""

import json
import random
import uuid

from pilot_records import CONDITIONS, HOSTS, OBSERVATION_FIELDS, PLAN_FIELDS, ROOT, read_json, write_csv


FIXTURE = ROOT / "examples/evaluation/creation-prompts.json"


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
