// Entry point: GradBridge MCP server over stdio.
//   npm run mcp
// Claude Desktop / Claude Code config:
//   { "command": "node", "args": ["<repo>/server/mcp-stdio.js"] }
//
// stdout carries the MCP protocol, so every log line must go to stderr.
console.log = (...args) => console.error(...args);

const { default: dotenv } = await import("dotenv");
const { fileURLToPath } = await import("node:url");
dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)), quiet: true });
const { default: connectDB } = await import("./src/config/db.js");
const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
const { createMcpServer } = await import("./src/mcp/gradbridgeMcp.js");

await connectDB();
const server = createMcpServer();
await server.connect(new StdioServerTransport());
console.error("GradBridge MCP server ready on stdio");
