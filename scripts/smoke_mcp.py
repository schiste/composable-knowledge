"""Exercise the complete first release workflow over Streamable HTTP."""

import argparse
import copy
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import time


class Mcp:
    def __init__(self, endpoint):
        self.endpoint = endpoint
        self.request_id = 0
        self.session = None
        self.protocol = None

    def exchange(self, method, params=None, *, notification=False, headers=None):
        self.request_id += 1
        message = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            message["params"] = params
        if not notification:
            message["id"] = self.request_id
        request_headers = {
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        if self.session:
            request_headers["Mcp-Session-Id"] = self.session
        if self.protocol:
            request_headers["MCP-Protocol-Version"] = self.protocol
        request_headers.update(headers or {})
        request = Request(self.endpoint, json.dumps(message).encode(), request_headers)
        with urlopen(request, timeout=30) as response:
            if response.headers.get("Mcp-Session-Id"):
                self.session = response.headers["Mcp-Session-Id"]
            if notification:
                assert response.status == 202, response.status
                return None
            if response.headers.get_content_type() == "text/event-stream":
                for line in response:
                    if line.startswith(b"data:") and (payload := line[5:].strip()):
                        reply = json.loads(payload)
                        if reply.get("id") == self.request_id:
                            break
                else:
                    raise AssertionError(f"No response for {method}")
            else:
                reply = json.load(response)
        assert reply.get("id") == self.request_id, reply
        assert "error" not in reply, reply
        return reply["result"]

    def tool(self, name, args, *, error=False):
        result = self.exchange("tools/call", {"name": name, "arguments": args})
        assert result.get("isError", False) == error, result.get("structuredContent")
        return result


def start(endpoint):
    mcp = Mcp(endpoint)
    for _ in range(25):
        try:
            result = mcp.exchange("initialize", {
                "protocolVersion": "2025-11-25",
                "capabilities": {},
                "clientInfo": {"name": "ck-smoke", "version": "0.1"},
            })
            break
        except HTTPError:
            raise
        except URLError:
            time.sleep(0.2)
    else:
        raise RuntimeError(f"Could not connect to {endpoint}")
    mcp.protocol = result["protocolVersion"]
    assert {"tools", "resources"} <= result["capabilities"].keys()
    mcp.exchange("notifications/initialized", notification=True)
    return mcp


def structured(mcp, tool, args, *, error=False):
    return mcp.tool(tool, args, error=error)["structuredContent"]


def smoke(endpoint):
    mcp = start(endpoint)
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

    maps = structured(mcp, "search_catalogue", {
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
        plan = structured(mcp, "prepare_creation", {"goal": case["prompt"]})
        actual = {"status": plan["status"], "topic_id": plan.get("topic", {}).get("id"),
                  "target": plan.get("target")}
        assert all(actual[key] == expected for key, expected in case["expected"].items()), (case["id"], actual)

    goal = "I want to know more about the Paris flood of the early twentieth century."
    plan = structured(mcp, "prepare_creation", {"goal": goal})
    assert plan["topic"]["id"] == "paris1910" and "1910" in plan["assumption"]
    pack = structured(mcp, "get_resource", {"id": plan["topic"]["uri"]})["pack"]
    assert pack["id"] == "paris1910"
    assert plan["recipe_uri"] in resources and plan["package_schema_uri"] in resources
    assert plan["design_guide_uri"] in resources and plan["creation_example_uri"] in resources
    example = structured(mcp, "get_resource", {"id": plan["creation_example_uri"]})["example"]
    args_example = {"draft": example["draft"], "target": example["target"]}
    result_example = structured(mcp, "render_creation", args_example)
    assert result_example["validation"]["digest"] == example["validation_digest"]
    assert any(scene["event_id"] == "peak" for scene in result_example["view"]["scenes"])

    schema_resource = mcp.exchange("resources/read", {"uri": plan["package_schema_uri"]})["contents"][0]
    assert schema_resource["mimeType"] == "application/schema+json"
    assert {"intent", "narrative", "components"} <= set(json.loads(schema_resource["text"])["required"])
    args = {"draft": plan["draft"], "target": plan["target"]}
    valid = structured(mcp, "validate_creation", args)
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
    assert structured(mcp, "render_creation", args)["validation"]["digest"] == digest

    invalid = copy.deepcopy(args)
    invalid["draft"]["selection"]["media_ids"].append("november-port-de-la-gare")
    rejection = structured(mcp, "render_creation", invalid, error=True)
    assert any(issue["severity"] == "blocking" for issue in rejection["validation"]["issues"])

    revision = copy.deepcopy(args)
    revision["base"] = {**args, "digest": digest}
    revision["draft"]["intent"]["audience"] = "nine-year-old"
    quote = next(block for block in revision["draft"]["narrative"] if "gauge-peak" in block["claim_ids"])
    quote["text"] = "On 28 January, a gauge at Pont d’Austerlitz measured the Seine at 8.62 metres."
    changed = structured(mcp, "render_creation", revision)
    assert changed["base_digest"] == digest and changed["validation"]["digest"] != digest
    assert changed["draft"]["selection"] == args["draft"]["selection"]
    revision["base"]["digest"] = "sha256:stale"
    stale = structured(mcp, "render_creation", revision, error=True)
    assert stale["issues"][0]["code"] == "STALE_REVISION"

    text = structured(mcp, "prepare_creation", {"goal": goal, "host_capabilities": {"mcp_apps": False}})
    assert text["target"] == "text"
    short = structured(mcp, "prepare_creation", {"goal": "In one sentence, what did 8.62 metres mean at Austerlitz?"})
    assert short["target"] == "text"
    fallback = structured(mcp, "validate_creation", {"draft": short["draft"], "target": "text"})
    assert "8.62" in fallback["fallback"] and "Saint-Lazare" not in fallback["fallback"]
    gap = structured(mcp, "prepare_creation", {"goal": "What happened during the 2016 Paris flood?"})
    assert gap["status"] == "insufficient_evidence"

    apollo = structured(mcp, "prepare_creation", {"goal": "Tell me about the first Moon landing", "output_preference": "site_export"})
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
