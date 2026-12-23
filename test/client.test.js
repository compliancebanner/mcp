import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createAndStartCookieScan,
    getApiBase,
    getPublicScan,
    listCookieClassifications,
    startPublicScan,
} from '../src/client.js';

describe('getApiBase', () => {
    it('returns production ComplianceBanner origin', () => {
        expect(getApiBase()).toBe('https://compliancebanner.com');
    });
});

describe('startPublicScan', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('POSTs url and returns parsed body on success', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ uuid: 'scan-1' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            })
        );
        const result = await startPublicScan({ url: 'https://example.com' }, fetchMock);
        expect(result.ok).toBe(true);
        expect(result.status).toBe(200);
        expect(result.body).toEqual({ uuid: 'scan-1' });
        expect(fetchMock).toHaveBeenCalledWith(
            'https://compliancebanner.com/api/public-scan',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ url: 'https://example.com' })
            })
        );
    });

    it('returns error body on 429', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ error: 'Too many requests. Please wait before trying again.' }), {
                status: 429
            })
        );
        const result = await startPublicScan({ url: 'https://example.com' }, fetchMock);
        expect(result.ok).toBe(false);
        expect(result.status).toBe(429);
        expect(result.body.error).toMatch(/too many requests/i);
    });
});

describe('getPublicScan', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('GETs encoded uuid and returns pending status', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ status: 'running', progress: 40 }), { status: 200 })
        );
        const result = await getPublicScan({ uuid: 'abc-def' }, fetchMock);
        expect(result.ok).toBe(true);
        expect(result.body).toEqual({ status: 'running', progress: 40 });
        expect(fetchMock).toHaveBeenCalledWith(
            'https://compliancebanner.com/api/public-scan/abc-def',
            expect.objectContaining({ method: 'GET' })
        );
    });

    it('returns completed payload with reports', async () => {
        const body = {
            status: 'completed',
            progress: 100,
            cookieReport: { uuid: 'c1' },
            a11yReport: { uuid: 'a1' }
        };
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
        const result = await getPublicScan({ uuid: 'done-id' }, fetchMock);
        expect(result.body).toEqual(body);
    });

    it('propagates 404', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ error: 'not_found' }), { status: 404 })
        );
        const result = await getPublicScan({ uuid: 'missing' }, fetchMock);
        expect(result.ok).toBe(false);
        expect(result.status).toBe(404);
        expect(result.body).toEqual({ error: 'not_found' });
    });
});

describe('authenticated project API', () => {
    const originalToken = process.env.COMPLIANCEBANNER_API_TOKEN;

    beforeEach(() => {
        vi.restoreAllMocks();
        process.env.COMPLIANCEBANNER_API_TOKEN = 'abcd-1234-efgh-5678';
    });

    afterEach(() => {
        if (originalToken === undefined) {
            delete process.env.COMPLIANCEBANNER_API_TOKEN;
        } else {
            process.env.COMPLIANCEBANNER_API_TOKEN = originalToken;
        }
    });

    it('createAndStartCookieScan sends Bearer token and importToClassification', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(
                new Response(JSON.stringify({ report: { uuid: 'rep-1' } }), { status: 200 })
            )
            .mockResolvedValueOnce(
                new Response(JSON.stringify({ report: { uuid: 'rep-1' }, queued: true }), { status: 200 })
            );

        const result = await createAndStartCookieScan({
            url: 'https://example.com',
            importToClassification: true,
        }, fetchMock);

        expect(result.ok).toBe(true);
        expect(result.body.reportUuid).toBe('rep-1');
        expect(fetchMock).toHaveBeenNthCalledWith(
            1,
            'https://compliancebanner.com/api/reports',
            expect.objectContaining({
                method: 'POST',
                headers: expect.objectContaining({
                    Authorization: 'Bearer abcd-1234-efgh-5678',
                }),
                body: JSON.stringify({
                    action: 'create',
                    type: 'cookie',
                    url: 'https://example.com',
                    importToClassification: true,
                }),
            })
        );
    });

    it('listCookieClassifications posts list action', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ cookies: [], total: 0 }), { status: 200 })
        );
        await listCookieClassifications({ limit: 10 }, fetchMock);
        expect(fetchMock).toHaveBeenCalledWith(
            'https://compliancebanner.com/api/classifications',
            expect.objectContaining({
                body: JSON.stringify({ action: 'list', limit: 10, offset: undefined, search: undefined }),
            })
        );
    });
});