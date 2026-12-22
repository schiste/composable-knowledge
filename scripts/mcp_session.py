"""Open an MCP session over HTTP or with a local executable."""

from contextlib import contextmanager
import json
import subprocess
import time
from urllib.error import HTTPError, URLError

from mcp_client import Mcp


class StdioMcp(Mcp):
    def __init__(self, process):
        super().__init__(None)
        self.process = process

    def exchange(self, method, params=None, *, notification=False):
        self.request_id += 1
        request = {"jsonrpc": "2.0", "method": method, "params": params or {}}
        if not notification:
            request["id"] = self.request_id
        self.process.stdin.write(json.dumps(request) + "\n")
        self.process.stdin.flush()
        if notification:
            return None
        for line in self.process.stdout:
            response = json.loads(line)
            if response.get("id") == self.request_id:
                if "error" in response:
                    raise RuntimeError(response["error"])
                return response["result"]
        raise RuntimeError(f"MCP server closed before replying to {method}")


def connect(endpoint):
    mcp = Mcp(endpoint)
    for _ in range(25):
        try:
            result = mcp.exchange("initialize", {
                "protocolVersion": "2025-11-25",
                "capabilities": {},
                "clientInfo": {"name": "ck-scripts", "version": "0.1"},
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


@contextmanager
def open_session(endpoint=None, stdio=None):
    """Talk to a running endpoint, or start a local executable for the length of the block."""
    if endpoint:
        yield connect(endpoint)
        return
    with subprocess.Popen([str(stdio.resolve()), "stdio"], stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, text=True, encoding="utf-8") as process:
        try:
            local = StdioMcp(process)
            local.exchange("initialize", {"protocolVersion": "2025-11-25", "capabilities": {},
                                          "clientInfo": {"name": "ck-scripts", "version": "0.1"}})
            local.exchange("notifications/initialized", notification=True)
            yield local
        finally:
            process.stdin.close()
