"""Exercise the complete first release workflow over Streamable HTTP."""

import argparse
import copy
import json
from pathlib import Path

from mcp_session import connect


def smoke(endpoint):
    mcp = connect(endpoint)
    tools = {item["name"]: item for item in mcp.exchange("tools/list")["tools"]}
    assert set(tools) == {
        "prepare_creation", "search_catalogue", "search_places", "get_resource", "validate_creation", "render_creation",
    }
    uri = tools["render_creation"]["_meta"]["ui"]["resourceUri"]
    assert uri.startswith("ui://")
    assert "_meta" not in tools["validate_creation"]
    resources = {item["uri"] for item in mcp.exchange("resources/list")["resources"]}
    assert uri in resources
    ui = mcp.exchange("resources/read", {"uri": uri})["contents"][0]
    assert ui["mimeType"] == "text/html;profile=mcp-app"
    assert "ui/initialize" in ui["text"] and "/*__VIEW_JS__*/" not in ui["text"]

    maps = mcp.structured("search_catalogue", {
        "query": "map generator", "input_format": "geojson", "offline": True,
    })
    assert maps["matched_capability"] == "map.generate"
    assert maps["entries"] and all(
        "map.generate" in entry["capabilities"] and entry["access"]["status"] == "example"
        for entry in maps["entries"]
    )
    for card in maps["entries"]:
        assert card["input"]["coordinate_reference"]["axis_order"] == ["longitude", "latitude"]
        assert card["examples"][0]["status"] == "illustrative_synthetic"

    prompt_set = Path(__file__).resolve().parents[1] / "examples/evaluation/creation-prompts.json"
    cases = json.loads(prompt_set.read_text())["cases"]
    for case in cases:
        plan = mcp.structured("prepare_creation", {"goal": case["prompt"]})
        actual = {"status": plan["status"], "topic_id": plan.get("topic", {}).get("id"),
                  "target": plan.get("target")}
        assert all(actual[key] == expected for key, expected in case["expected"].items()), (case["id"], actual)

    goal = "I want to know more about the Paris flood of the early twentieth century."
    plan = mcp.structured("prepare_creation", {"goal": goal})
    assert plan["topic"]["id"] == "paris1910" and "1910" in plan["assumption"]
    pack = mcp.structured("get_resource", {"id": plan["topic"]["uri"]})["pack"]
    assert pack["id"] == "paris1910"
    assert plan["recipe_uri"] in resources and plan["package_schema_uri"] in resources
    assert plan["design_guide_uri"] in resources and plan["creation_example_uri"] in resources
    example = mcp.structured("get_resource", {"id": plan["creation_example_uri"]})["example"]
    args_example = {"draft": example["draft"], "target": example["target"]}
    result_example = mcp.structured("render_creation", args_example)
    assert result_example["validation"]["digest"] == example["validation_digest"]
    assert any(scene["event_id"] == "peak" for scene in result_example["view"]["scenes"])

    schema_resource = mcp.exchange("resources/read", {"uri": plan["package_schema_uri"]})["contents"][0]
    assert schema_resource["mimeType"] == "application/schema+json"
    assert {"intent", "narrative", "components"} <= set(json.loads(schema_resource["text"])["required"])
    args = {"draft": plan["draft"], "target": plan["target"]}
    valid = mcp.structured("validate_creation", args)
    assert valid["validation"]["valid"] and "8.62" in valid["fallback"]
    rendered = mcp.tool("render_creation", args)
    result = rendered["structuredContent"]
    digest = result["validation"]["digest"]
    assert digest == valid["validation"]["digest"]
    assert "8.62" in rendered["content"][0]["text"]
    assert result["view"]["events"] and result["view"]["sources"]
    media = {item["id"]: item for item in result["view"]["media"]}
    assert media["quai-photo"]["date"]["from"] == "1910-01-28"
    assert media["quai-photo-carnavalet"]["date"]["from"] == "1910-01-29"
    assert "quai-photo-carnavalet" in ui["text"]
    assert mcp.structured("render_creation", args)["validation"]["digest"] == digest

    invalid = copy.deepcopy(args)
    invalid["draft"]["selection"]["media_ids"].append("november-port-de-la-gare")
    rejection = mcp.structured("render_creation", invalid, error=True)
    assert any(issue["severity"] == "blocking" for issue in rejection["validation"]["issues"])

    revision = copy.deepcopy(args)
    revision["base"] = {**args, "digest": digest}
    revision["draft"]["intent"]["audience"] = "nine-year-old"
    quote = next(block for block in revision["draft"]["narrative"] if "gauge-peak" in block["claim_ids"])
    quote["text"] = "On 28 January, a gauge at Pont d’Austerlitz measured the Seine at 8.62 metres."
    changed = mcp.structured("render_creation", revision)
    assert changed["base_digest"] == digest and changed["validation"]["digest"] != digest
    assert changed["draft"]["selection"] == args["draft"]["selection"]
    revision["base"]["digest"] = "sha256:stale"
    stale = mcp.structured("render_creation", revision, error=True)
    assert stale["issues"][0]["code"] == "STALE_REVISION"

    text = mcp.structured("prepare_creation", {"goal": goal, "host_capabilities": {"mcp_apps": False}})
    assert text["target"] == "text"
    short = mcp.structured("prepare_creation", {"goal": "In one sentence, what did 8.62 metres mean at Austerlitz?"})
    assert short["target"] == "text"
    fallback = mcp.structured("validate_creation", {"draft": short["draft"], "target": "text"})
    assert "8.62" in fallback["fallback"] and "Saint-Lazare" not in fallback["fallback"]
    gap = mcp.structured("prepare_creation", {"goal": "What happened during the 2016 Paris flood?"})
    assert gap["status"] == "insufficient_evidence"

    apollo = mcp.structured("prepare_creation", {"goal": "Tell me about the first Moon landing", "output_preference": "site_export"})
    assert apollo["topic"]["id"] == "apollo11"
    exported = mcp.tool("render_creation", {"draft": apollo["draft"], "target": apollo["target"]})
    export = exported["_meta"]["export_html"]
    assert exported["structuredContent"]["delivery"]["offline"]
    assert "data:image/jpeg;base64," in export and "Neil Armstrong / NASA" in export
    assert "www.nasa.gov/nasa-brand-center/images-and-media/" in export
    assert "__VIEW_DATA__" not in export

    print(f"MCP {mcp.protocol}: preparation, lookup, linked view, revision, fallbacks and export passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("endpoint")
    smoke(parser.parse_args().endpoint)
