"""Rehearse the public MCP workflow and save a standalone, cited journey."""
import argparse
import copy
from pathlib import Path

from mcp_session import open_session


def rehearse(client, output, revision_output=None):
    goal = "What did Darwin see on his Beagle voyage, especially in the Galápagos?"
    plan = client.structured("prepare_creation", {"goal": goal, "output_preference": "site_export"})
    assert plan["status"] == "ready" and plan["topic"]["id"] == "darwin-beagle", plan
    pack = client.structured("get_resource", {"id": plan["topic"]["uri"]})["pack"]
    lookup = client.structured("search_catalogue", {
        "capabilities": ["city.search"], "access_status": "available", "access_mode": "registered_tool"
    })["entries"][0]["invocation"]["tool"]
    city = client.structured(lookup, {"query": "Sydney", "country_code": "AU"})
    draft = plan["draft"]
    draft["orientation_places"] = [city["features"][0]["properties"]["orientation_ref"]]
    args = {"draft": draft, "target": "site_export"}
    checked = client.structured("validate_creation", args)
    delivery = client.tool("render_creation", args)
    result = delivery["structuredContent"]
    assert checked["validation"]["digest"] == result["validation"]["digest"]
    assert result["delivery"]["html_result_path"] == "/_meta/export_html"
    assert result["view"]["presentation"] == "checkpoint-journey@0.1"
    assert result["view"]["orientation_places"][0]["coordinates"]["role"] == "city_reference_point"
    assert len(result["view"]["scenes"]) == len(pack["events"]) == 5
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(delivery["_meta"]["export_html"], encoding="utf-8")
    print(f"Validated and exported {pack['title']} from {pack['uri']} to {output.resolve()}")

    revision = copy.deepcopy(args)
    revision["base"] = {**args, "digest": checked["validation"]["digest"]}
    revision["draft"]["intent"]["audience"] = "nine-year-old"
    scene = next(s for s in revision["draft"]["scenes"] if s["event_id"] == "sydney")
    scene["answer"]["text"] = "Darwin saw big ships in Sydney Cove. He went for a walk in the city that evening."
    revision["draft"]["interaction"]["initial_state"]["event_id"] = "sydney"
    reply = client.tool("render_creation", revision)
    changed = reply["structuredContent"]
    assert changed["base_digest"] == revision["base"]["digest"]
    assert changed["validation"]["digest"] != changed["base_digest"]
    assert changed["view"]["initial_state"]["event_id"] == "sydney"
    if revision_output:
        revision_output.parent.mkdir(parents=True, exist_ok=True)
        revision_output.write_text(reply["_meta"]["export_html"], encoding="utf-8")
    print("Revised the Sydney explanation and focus while preserving the original evidence.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    transport = parser.add_mutually_exclusive_group(required=True)
    transport.add_argument("--endpoint", help="Remote or local Streamable HTTP MCP URL")
    transport.add_argument("--stdio", type=Path, help="Local composable-knowledge executable")
    parser.add_argument("output", type=Path)
    parser.add_argument("--revision-output", type=Path, help="Save the Sydney-focused audience revision separately")
    options = parser.parse_args()
    with open_session(options.endpoint, options.stdio) as session:
        rehearse(session, options.output, options.revision_output)
