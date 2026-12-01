# Host acceptance

| Client | Protocol and render fixture | Ordinary prompt and follow-up | Status |
| --- | --- | --- | --- |
| In-process MCP test | Streamable HTTP, published tool and resource metadata, validation, render and export | Deterministic requests and portable evidence-preserving revisions | Passed |
| Chrome offline exports | Actual Paris and Apollo HTML files opened with bundled media and attribution | Paris date selection and reset | Passed with zero external resource requests |
| Toolforge public HTTPS | Proxy delivery, MCP session headers and export | Run the same protocol smoke test against `/mcp` | Pending a service deployment |
| ChatGPT web | Connect the remote app, inspect sources and check fallback | Fresh chat and audience follow-up | Pending a signed-in client and pilot endpoint |
| Claude web | Connect the remote connector, inspect sources and check fallback | Fresh chat and audience follow-up | Pending a signed-in client and pilot endpoint |

Start with the exact same draft, pinned pack and target in each host. Check that the view opens, shows a sourced overview, filters the date, focuses an event or place, opens a source and resets. Test the keyboard paths. On 28 January 1910 the date view includes the Austerlitz reading and a photograph. Selecting the gauge event only shows records linked to that event. A date with no records should say that the collection has none. Test both a host download and the CLI export independently.

Repeat with ordinary prompts in fresh conversations. Record the client, account configuration, test date, model, observed tool invocation, completed delivery, source accuracy and useful interaction. Count design instructions and corrective follow-ups. Include text-only, out-of-scope and non-knowledge prompts, Apollo 11 and an audience revision. Use the same prompts with the service disabled and with the curated sources alone to assess what the framework contributes. Keep model-authored prose review distinct from deterministic checks. See the [evaluation plan](design/implementation-plan.md#verify-both-hosts-and-the-consistency-of-their-output).
