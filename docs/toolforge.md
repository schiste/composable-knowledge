# Deploy on Wikimedia Toolforge

Toolforge is the deployment target. The Build Service compiles the Rust service from the public GitHub repository. The webservice runs the `web` process in [Procfile](../Procfile), listens on Toolforge's `PORT` and exposes the MCP endpoint over HTTPS. The pilot needs no database, NFS mount, model key or runtime access to media providers. Its homepage links to the Cloud Services End User Terms of Use. [Toolforge Rust buildpack guide](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Building_container_images/My_first_Buildpack_Rust_tool)

## Build and start

Arrange a Toolforge tool account and add the responsible maintainers. Replace `TOOL_NAME` with that account. The linked builder must be able to read the public release branch or tag. [Toolforge account setup](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Quickstart), [Toolforge Build Service](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Building_container_images)

```sh
ssh login.toolforge.org
become TOOL_NAME
toolforge envvars create CK_ALLOWED_HOSTS
```

Enter `TOOL_NAME.toolforge.org` when prompted. Keep the host allowlist enabled. The `/mcp` endpoint accepts server-to-server requests without an `Origin` header. If a browser-based test client sends `Origin`, add its exact origin through `CK_ALLOWED_ORIGINS` and restart the webservice. [Toolforge environment variables](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Envvars_Service)

```sh
toolforge build start https://github.com/schiste/composable-knowledge.git --ref RELEASE_REF
toolforge build show
toolforge webservice buildservice start --mount=none
toolforge webservice status
```

Use a published branch or tag for `RELEASE_REF`. Wait for the build to succeed before you start the service. When updating a running service, build the chosen release and run `toolforge webservice restart`. Use `toolforge webservice logs` for startup errors. Keep a single replica during the pilot so that legacy MCP session IDs stay with the process that issued them. A service restart discards transient sessions. The host can reconnect and submit a portable draft again. [Toolforge webservices](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Web)

For ChatGPT directory preparation, set `CK_PUBLIC_ORIGIN` to the tool’s HTTPS origin. Set `CK_OPENAI_APPS_CHALLENGE` when the portal issues a token for the hostname. See the [ChatGPT release procedure](chatgpt-release.md).

## Verify the public endpoint

Run the smoke test from outside Toolforge after each deployment. It exercises HTTPS and the Toolforge proxy with the same MCP session initialization, metadata, structured results and export calls used locally.

```sh
curl --fail https://TOOL_NAME.toolforge.org/healthz
python3 scripts/smoke_mcp.py https://TOOL_NAME.toolforge.org/mcp
```

Enter that `/mcp` URL in [ChatGPT and Claude](getting-started.md#connect-chatgpt-and-claude) and record actual results in the [host acceptance matrix](host-acceptance.md). The Toolforge proxy applies a per-source-IP limit across tools. Record any `429` responses from the assistants during the pilot. Keep the tool's public description, source repository and maintainers current. [Toolforge proxy limits](https://wikitech.wikimedia.org/wiki/Help:Toolforge/Web), [Wikimedia Cloud Services terms of use](https://wikitech.wikimedia.org/wiki/Cloud_Services_Terms_of_use)
