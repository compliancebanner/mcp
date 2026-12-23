# @compliancebanner/mcp

Stdio MCP server for ComplianceBanner scans and project automation.

**Public tools** run free unified cookie + WCAG scans (preview-limited results). **Authenticated tools** use your per-project API token for full cookie or accessibility scans, cookie classification, and DSAR inbox management.

Details: [MCP setup guide](https://compliancebanner.com/help/integrations/mcp) · [API & Webhooks](https://compliancebanner.com/help/integrations/api)

**Distribution:** Published to npm as `@compliancebanner/mcp`. Source repository: [github.com/compliancebanner/mcp](https://github.com/compliancebanner/mcp).

## Install

```bash
npm install @compliancebanner/mcp
```

## MCP client config

Public scans only:

```json
{
  "mcpServers": {
    "compliance-scan": {
      "command": "npx",
      "args": ["-y", "@compliancebanner/mcp"]
    }
  }
}
```

With project API token ([Account → API & Webhooks](https://compliancebanner.com/account/webhooks)):

```json
{
  "mcpServers": {
    "compliance-scan": {
      "command": "npx",
      "args": ["-y", "@compliancebanner/mcp"],
      "env": {
        "COMPLIANCEBANNER_API_TOKEN": "your-project-token"
      }
    }
  }
}
```

## License

MIT - see [LICENSE](./LICENSE).