// POST /api/mcp (JSON-RPC 2.0)
// Delegates directly to the canonical /mcp handler so auth, OAuth scopes,
// execution routing, and MCP App decoration stay 100% consistent.

export { GET, POST, dynamic, runtime } from "@/app/mcp/route";
