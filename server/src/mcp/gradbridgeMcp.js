// MCP: GradBridge as a Model Context Protocol server.
//
// Exposes the same tool layer the Decision Report agent uses
// (services/agentTools.js), so any MCP client — Claude Desktop, Claude Code,
// or another agent — can query GradBridge's verified data instead of guessing:
// rule-based eligibility, cost estimates, de-duplicated scholarships, live
// jobs, PR points, the destination corpus (RAG), the Bangladeshi network and
// alumni outcomes.
//
// Read-only by design: no tool writes, no user account is involved, and
// network results are aggregated / anonymised.
//
// Transports:
//   stdio            → server/mcp-stdio.js   (npm run mcp)
//   Streamable HTTP  → POST /mcp on the API  (see app.js)
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { tools, runTool } from "../services/agentTools.js";

export const MCP_SERVER_INFO = { name: "gradbridge", version: "1.0.0" };

export function createMcpServer() {
  const server = new Server(MCP_SERVER_INFO, {
    capabilities: { tools: {} },
    instructions:
      "GradBridge helps Bangladeshi students decide where to study abroad. Eligibility and PR points are rule-based; " +
      "cost line items are AI estimates (labelled); scholarships come from a de-duplicated, human-reviewed database. " +
      "Profile fields (cgpa, englishTest, englishScore…) must be passed as arguments.",
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.parameters,
      annotations: { readOnlyHint: true, openWorldHint: t.name === "job_market" || t.name === "estimate_cost" },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    // No signed-in user here: ctx.profile is empty, callers pass profile fields.
    const result = await runTool(name, args ?? {}, { profile: {} });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      structuredContent: result,
      isError: Boolean(result?.error),
    };
  });

  return server;
}
