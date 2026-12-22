"""A small MCP client for the Streamable HTTP transport."""

import json
from urllib.request import Request, urlopen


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

    def structured(self, name, args, *, error=False):
        return self.tool(name, args, error=error)["structuredContent"]
