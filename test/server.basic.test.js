import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const { toolRegistry } = vi.hoisted(() => ({
    toolRegistry: new Map(),
}));

const clientFns = vi.hoisted(() => ({
    startPublicScan: vi.fn(),
    getPublicScan: vi.fn(),
    getApiToken: vi.fn(),
    createAndStartCookieScan: vi.fn(),
    createAndStartAccessibilityScan: vi.fn(),
    getProjectScan: vi.fn(),
    listCookieClassifications: vi.fn(),
    updateCookieClassifications: vi.fn(),
    removeCookieClassifications: vi.fn(),
    listDsarRequests: vi.fn(),
    getDsarRequest: vi.fn(),
    updateDsarRequestStatus: vi.fn(),
    updateDsarRequestNotes: vi.fn(),
    deleteDsarRequest: vi.fn(),
}));

vi.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
    McpServer: class MockMcpServer {
        constructor(info, options) {
            this.info = info;
            this.options = options;
        }
        registerTool(name, meta, handler) {
            toolRegistry.set(name, { meta, handler });
        }
        async connect() {}
    },
}));

vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
    StdioServerTransport: class {},
}));

vi.mock('../src/client.js', () => ({
    ...clientFns,
}));

function parseToolText(result) {
    expect(result.content).toHaveLength(1);
    return JSON.parse(result.content[0].text);
}

describe('MCP server tools', () => {
    beforeAll(async () => {
        toolRegistry.clear();
        await import('../src/index.js');
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    it('registers public and authenticated tools', () => {
        const names = [...toolRegistry.keys()].sort();
        expect(names).toEqual([
            'delete_dsar_request',
            'get_compliance_scan',
            'get_dsar_request',
            'get_project_scan',
            'list_cookie_classifications',
            'list_dsar_requests',
            'remove_cookie_classifications',
            'start_compliance_scan',
            'start_project_accessibility_scan',
            'start_project_cookie_scan',
            'update_cookie_classifications',
            'update_dsar_request_notes',
            'update_dsar_request_status',
        ]);
    });

    it('start_compliance_scan delegates to startPublicScan', async () => {
        clientFns.startPublicScan.mockResolvedValue({
            ok: true,
            status: 200,
            body: { uuid: 'pub-1' },
        });
        const { handler } = toolRegistry.get('start_compliance_scan');
        const result = await handler({ url: 'https://example.com' });
        expect(clientFns.startPublicScan).toHaveBeenCalledWith({ url: 'https://example.com' });
        expect(result.isError).toBe(false);
        expect(parseToolText(result).uuid).toBe('pub-1');
    });

    it('get_compliance_scan delegates to getPublicScan', async () => {
        clientFns.getPublicScan.mockResolvedValue({
            ok: true,
            status: 200,
            body: { status: 'running', progress: 10 },
        });
        const { handler } = toolRegistry.get('get_compliance_scan');
        const result = await handler({ uuid: 'pub-1' });
        expect(clientFns.getPublicScan).toHaveBeenCalledWith({ uuid: 'pub-1' });
        expect(parseToolText(result).status).toBe('running');
    });

    it('authenticated tool returns error when API token is missing', async () => {
        clientFns.getApiToken.mockReturnValue(null);
        const { handler } = toolRegistry.get('list_dsar_requests');
        const result = await handler({});
        expect(result.isError).toBe(true);
        expect(parseToolText(result).error).toBe('missing_api_token');
        expect(clientFns.listDsarRequests).not.toHaveBeenCalled();
    });

    it('authenticated tool runs when API token is set', async () => {
        clientFns.getApiToken.mockReturnValue('abcd-1234-efgh-5678');
        clientFns.listDsarRequests.mockResolvedValue({
            ok: true,
            status: 200,
            body: { success: true, requests: [] },
        });
        const { handler } = toolRegistry.get('list_dsar_requests');
        const result = await handler({ limit: 5 });
        expect(clientFns.listDsarRequests).toHaveBeenCalledWith({ limit: 5 });
        expect(result.isError).toBe(false);
    });
});