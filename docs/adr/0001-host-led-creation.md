# ADR 0001 · Host-led creation over MCP

**Status** · Proposed

## Context

Users bring ordinary questions to assistants they already use. The framework needs to supply evidence and design guidance in time for the host to compose a response. Each host controls tool selection, conversation and interface capabilities.

## Decision

Start with a remote MCP service. The host infers the user's intent, chooses how to explain the subject and composes the draft. The service supplies bounded resources and recipes, validates the draft and delivers supported outputs. The core creation workflow uses four proposed tools. A focused catalogue lookup supports discovery across sources, tools, components and recipes.

| Tool | Responsibility |
| --- | --- |
| `prepare_creation` | Interpret the supplied goal against the catalogue and return a plan with scope, recipe, resource references, component guidance and evidence gaps. Accept optional audience, language, output preference and observed host capabilities. |
| `search_catalogue` | Find matching entries by task and capability. Report compatibility, availability and links to the full records. |
| `get_resource` | Resolve catalogue IDs or URIs with optional version and bounded selectors, or read an explicit retained package revision after authorization. |
| `validate_creation` | Check a draft against target capabilities. Return its digest, issue paths, repair guidance and assessment coverage. |
| `render_creation` | Validate or verify the exact input. Commit an accepted draft as a revision or deliver an existing revision. Return delivery status and fallback. |

Keep preparation, retrieval and rendering separately callable. Ordinary MCP tool results and resources carry the core workflow. Host-specific recipe packaging can supplement discovery.

## Consequences

The service handles deterministic work without a framework-owned generative model. The host may omit or misuse a tool, so ordinary-prompt invocation is a release test. Start with one remote tool, one structured result and one minimal MCP App view. Verify both intended host configurations before claiming support.

The [catalogue discovery design](../design/catalogue-discovery.md) documents search and capability matching.
