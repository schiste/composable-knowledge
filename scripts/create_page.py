"""Turn a question into a standalone page through the public MCP tools."""

import argparse
from pathlib import Path

from mcp_session import open_session


def create(client, goal, output, audience=None):
    """Prepare, inspect, validate and render, in the order an assistant would."""
    request = {"goal": goal, "output_preference": "site_export"}
    if audience:
        request["audience"] = audience
    plan = client.structured("prepare_creation", request)
    if plan["status"] != "ready":
        raise SystemExit(f"No checked topic answers this question ({plan['status']}).")
    pack = client.structured("get_resource", {"id": plan["topic"]["uri"]})["pack"]
    package = {"draft": plan["draft"], "target": plan["target"]}
    checked = client.structured("validate_creation", package)["validation"]
    delivery = client.tool("render_creation", package)
    rendered = delivery["structuredContent"]["validation"]
    if rendered["digest"] != checked["digest"]:
        raise SystemExit("The rendered package differs from the validated one.")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(delivery["_meta"]["export_html"], encoding="utf-8")
    print(f"{pack['title']} ({pack['uri']})")
    print(f"{len(plan['draft']['scenes'])} scenes, {len(pack['sources'])} sources, digest {checked['digest']}")
    print(output.resolve())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    transport = parser.add_mutually_exclusive_group(required=True)
    transport.add_argument("--endpoint", help="Streamable HTTP MCP URL")
    transport.add_argument("--stdio", type=Path, help="local composable-knowledge executable")
    parser.add_argument("--audience")
    parser.add_argument("goal")
    parser.add_argument("output", type=Path)
    options = parser.parse_args()
    with open_session(options.endpoint, options.stdio) as session:
        create(session, options.goal, options.output, options.audience)
