# ChatGPT directory release

Use the deployed Rust service as a public, unauthenticated MCP connection for the curated catalogue. The user explores a sourced artifact inside ChatGPT. The app supplies the renderer and evidence, and ChatGPT composes the draft.

## Configure the deployed service

Set `CK_PUBLIC_ORIGIN` to the actual HTTPS origin of the tool, for example `https://TOOL_NAME.toolforge.org`. Keep `CK_ALLOWED_HOSTS` set to the hostname. The UI resource returned by `resources/read` then declares that origin in `_meta.ui.domain`. Its CSP has empty resource and connection allowlists because the app bundles its display assets. Readers open archival records through the host. [OpenAI Apps SDK reference](https://developers.openai.com/apps-sdk/reference)

When the developer portal issues a domain challenge for this hostname, put its exact value in `CK_OPENAI_APPS_CHALLENGE` through Toolforge envvars and restart the service. Compare the body at `/.well-known/openai-apps-challenge` with the portal token. The response is plain text. The route returns 404 until a token is configured. Only configure a challenge for a hostname the project's operator controls. [OpenAI submission procedure](https://developers.openai.com/apps-sdk/deploy/submission)

## Verify an actual release candidate

1. Build an identified Git revision on Toolforge. Check `/healthz`, run the HTTP smoke test against the public `/mcp` endpoint, and export the Beagle voyage with `scripts/rehearse_demo.py --endpoint`. Record the revision and endpoint. [Toolforge runbook](toolforge.md)
2. Connect a fresh ChatGPT conversation to that endpoint. Try the ordinary Paris question, an Apollo learning task, Darwin’s voyage, a concise gauge question and an audience revision. Try the three negative cases in the fixture. Record tool invocation, visible result, fallback, evidence links and any correction the reader had to request. [Evaluation prompts](../examples/evaluation/creation-prompts.json) · [Host acceptance](host-acceptance.md)
3. Check keyboard navigation, the narrow viewport, source opening and host download in ChatGPT. Record a reviewer-accessible walkthrough from the deployed build. Record Claude acceptance separately if claiming support. [Host pilot](pilot.md)

## Prepare the listing

The operator selects the verified developer identity, provides a support contact, publishes the website, support, privacy and terms URLs, and supplies listing artwork. Prepare a submission package in the directory's documented format using the real MCP URL, then enter or import five positive cases, three negative cases and the walkthrough URL. The source archive used for the offline demonstration contains the Rust project. A directory submission package has its own manifest and listing assets. Recheck the portal requirements when the release date is known. [Submission procedure](https://developers.openai.com/apps-sdk/deploy/submission) · [Submission guidelines](https://developers.openai.com/apps-sdk/app-submission-guidelines)

Base the privacy notice on the deployed data flow. The MCP service receives the learning goal, presentation preferences and submitted drafts. It validates them against bundled public records, returns results to the host and uses in-memory MCP sessions. The implementation has no creation database or publication tool. Confirm infrastructure logs, access and retention with the hosting operator and identify the user contact before publishing the notice. Source links take readers to the relevant third-party institution.
