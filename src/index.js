#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
    createAndStartAccessibilityScan,
    createAndStartCookieScan,
    deleteDsarRequest,
    getApiToken,
    getDsarRequest,
    getProjectScan,
    getPublicScan,
    listCookieClassifications,
    listDsarRequests,
    removeCookieClassifications,
    startPublicScan,
    updateCookieClassifications,
    updateDsarRequestNotes,
    updateDsarRequestStatus,
} from './client.js';

function formatToolResult(result) {
    const payload = {
        httpStatus: result.status,
        ...(typeof result.body === 'object' && result.body !== null ? result.body : { body: result.body }),
    };
    const text = JSON.stringify(payload, null, 2);
    if (result.ok) {
        return { content: [{ type: 'text', text }], isError: false };
    }
    return { content: [{ type: 'text', text }], isError: true };
}

function requireProjectToken() {
    if (getApiToken()) return null;
    return formatToolResult({
        ok: false,
        status: 401,
        body: {
            error: 'missing_api_token',
            message: 'Set COMPLIANCEBANNER_API_TOKEN to your project API token from Account → API & Webhooks.',
        },
    });
}

const server = new McpServer(
    {
        name: 'compliancebanner-mcp',
        version: '0.2.0',
    },
    {
        capabilities: {
            tools: {},
        },
        instructions:
            'Public tools: start_compliance_scan and get_compliance_scan run cookie + WCAG scans together with preview-limited results (no account). ' +
            'Authenticated tools require COMPLIANCEBANNER_API_TOKEN (per-project token from https://compliancebanner.com/account/webhooks): separate cookie or accessibility scans with full report data, cookie classification list/update/remove, and DSAR inbox management. ' +
            'Poll get_project_scan until the report is complete.',
    }
);

server.registerTool(
    'start_compliance_scan',
    {
        title: 'Start public compliance scan',
        description:
            'Starts cookie compliance and WCAG accessibility scans for a URL. Returns { uuid } to poll with get_compliance_scan.',
        inputSchema: {
            url: z.string().describe('Full URL to scan (e.g. https://example.com)'),
        },
    },
    async ({ url }) => {
        const result = await startPublicScan({ url });
        return formatToolResult(result);
    }
);

server.registerTool(
    'get_compliance_scan',
    {
        title: 'Get public compliance scan status',
        description:
            'Returns scan status and progress; when completed includes cookieReport and a11yReport ' +
            '(preview payload: up to 6 accessibility issues with publicPreviewCounts.issues for the full count).',
        inputSchema: {
            uuid: z.string().describe('Public scan uuid from start_compliance_scan'),
        },
    },
    async ({ uuid }) => {
        const result = await getPublicScan({ uuid });
        return formatToolResult(result);
    }
);

server.registerTool(
    'start_project_cookie_scan',
    {
        title: 'Start project cookie scan',
        description:
            'Creates and starts a cookie compliance scan for the token project. Returns reportUuid. ' +
            'Set importToClassification to merge new cookies into project classification when the scan completes.',
        inputSchema: {
            url: z.string().optional().describe('Single URL to scan'),
            urls: z.array(z.string()).optional().describe('Multiple URLs to scan'),
            importToClassification: z.boolean().optional().describe('When true, import discovered cookies into classification on completion'),
            options: z.record(z.unknown()).optional().describe('Cookie scan options (e.g. advancedAnalysis, measurementCountries)'),
        },
    },
    async ({ url, urls, importToClassification, options }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await createAndStartCookieScan({ url, urls, importToClassification, options });
        return formatToolResult(result);
    }
);

server.registerTool(
    'start_project_accessibility_scan',
    {
        title: 'Start project accessibility scan',
        description: 'Creates and starts a WCAG accessibility report for the token project. Returns reportUuid.',
        inputSchema: {
            url: z.string().optional(),
            urls: z.array(z.string()).optional(),
            level: z.string().optional().describe('WCAG level (default wcag22aa)'),
            testMobile: z.boolean().optional(),
        },
    },
    async ({ url, urls, level, testMobile }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await createAndStartAccessibilityScan({ url, urls, level, testMobile });
        return formatToolResult(result);
    }
);

server.registerTool(
    'get_project_scan',
    {
        title: 'Get or poll project scan',
        description:
            'Returns full report payload for a project scan uuid. Default mode poll refreshes in-progress cookie scans; use mode get for a snapshot without service poll.',
        inputSchema: {
            reportUuid: z.string(),
            mode: z.enum(['poll', 'get']).optional(),
        },
    },
    async ({ reportUuid, mode }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await getProjectScan({ reportUuid, mode });
        return formatToolResult(result);
    }
);

server.registerTool(
    'list_cookie_classifications',
    {
        title: 'List cookie classifications',
        description: 'Paginated cookie allow/block list for the token project.',
        inputSchema: {
            limit: z.number().int().min(1).max(500).optional(),
            offset: z.number().int().min(0).optional(),
            search: z.string().optional(),
        },
    },
    async ({ limit, offset, search }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await listCookieClassifications({ limit, offset, search });
        return formatToolResult(result);
    }
);

server.registerTool(
    'update_cookie_classifications',
    {
        title: 'Update cookie classifications',
        description: 'Patch cookies by name (status allow|block, purpose number). Does not remove other cookies.',
        inputSchema: {
            cookies: z.array(z.object({
                name: z.string(),
                status: z.enum(['allow', 'block']).optional(),
                purpose: z.number().int().optional(),
            })),
        },
    },
    async ({ cookies }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await updateCookieClassifications({ cookies });
        return formatToolResult(result);
    }
);

server.registerTool(
    'remove_cookie_classifications',
    {
        title: 'Remove cookie classifications',
        description: 'Remove cookies from the project classification list by name.',
        inputSchema: {
            names: z.array(z.string()),
        },
    },
    async ({ names }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await removeCookieClassifications({ names });
        return formatToolResult(result);
    }
);

server.registerTool(
    'list_dsar_requests',
    {
        title: 'List DSAR requests',
        description: 'Paginated DSAR inbox for the token project.',
        inputSchema: {
            status: z.string().optional(),
            sort: z.string().optional(),
            order: z.enum(['ASC', 'DESC']).optional(),
            limit: z.number().int().optional(),
            offset: z.number().int().optional(),
            search: z.string().optional(),
        },
    },
    async (params) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await listDsarRequests(params);
        return formatToolResult(result);
    }
);

server.registerTool(
    'get_dsar_request',
    {
        title: 'Get DSAR request',
        description: 'Load one DSAR request by reference ID.',
        inputSchema: {
            referenceId: z.string(),
        },
    },
    async ({ referenceId }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await getDsarRequest({ referenceId });
        return formatToolResult(result);
    }
);

server.registerTool(
    'update_dsar_request_status',
    {
        title: 'Update DSAR request status',
        description: 'Change workflow status; optional note is stored in status history.',
        inputSchema: {
            referenceId: z.string(),
            status: z.string(),
            note: z.string().optional(),
        },
    },
    async ({ referenceId, status, note }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await updateDsarRequestStatus({ referenceId, status, note });
        return formatToolResult(result);
    }
);

server.registerTool(
    'update_dsar_request_notes',
    {
        title: 'Update DSAR request notes',
        description: 'Set internal notes on a DSAR request.',
        inputSchema: {
            referenceId: z.string(),
            notes: z.string(),
        },
    },
    async ({ referenceId, notes }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await updateDsarRequestNotes({ referenceId, notes });
        return formatToolResult(result);
    }
);

server.registerTool(
    'delete_dsar_request',
    {
        title: 'Delete DSAR request',
        description: 'Permanently delete a DSAR request from the project inbox.',
        inputSchema: {
            referenceId: z.string(),
        },
    },
    async ({ referenceId }) => {
        const denied = requireProjectToken();
        if (denied) return denied;
        const result = await deleteDsarRequest({ referenceId });
        return formatToolResult(result);
    }
);

async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});