import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createAndStartAccessibilityScan,
    createAndStartCookieScan,
    deleteDsarRequest,
    getDsarRequest,
    getProjectScan,
    listCookieClassifications,
    listDsarRequests,
    postProjectApi,
    removeCookieClassifications,
    updateCookieClassifications,
    updateDsarRequestNotes,
    updateDsarRequestStatus,
} from '../src/client.js';

function mockFetch(body, status = 200) {
    return vi.fn().mockResolvedValue(
        new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    );
}

function lastPostBody(fetchMock) {
    const call = fetchMock.mock.calls.at(-1);
    return JSON.parse(call[1].body);
}

describe('postProjectApi', () => {
    const originalToken = process.env.COMPLIANCEBANNER_API_TOKEN;

    beforeEach(() => {
        process.env.COMPLIANCEBANNER_API_TOKEN = 'abcd-1234-efgh-5678';
    });

    afterEach(() => {
        if (originalToken === undefined) delete process.env.COMPLIANCEBANNER_API_TOKEN;
        else process.env.COMPLIANCEBANNER_API_TOKEN = originalToken;
        vi.restoreAllMocks();
    });

    it('omits Authorization when token env is unset', async () => {
        delete process.env.COMPLIANCEBANNER_API_TOKEN;
        const fetchMock = mockFetch({ ok: true });
        await postProjectApi('/api/reports', { action: 'list' }, fetchMock);
        const headers = fetchMock.mock.calls[0][1].headers;
        expect(headers.Authorization).toBeUndefined();
    });
});

describe('authenticated client API coverage', () => {
    const originalToken = process.env.COMPLIANCEBANNER_API_TOKEN;

    beforeEach(() => {
        process.env.COMPLIANCEBANNER_API_TOKEN = 'abcd-1234-efgh-5678';
    });

    afterEach(() => {
        if (originalToken === undefined) delete process.env.COMPLIANCEBANNER_API_TOKEN;
        else process.env.COMPLIANCEBANNER_API_TOKEN = originalToken;
        vi.restoreAllMocks();
    });

    it('createAndStartAccessibilityScan create + start', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(new Response(JSON.stringify({ report: { uuid: 'a11y-1' } }), { status: 200 }))
            .mockResolvedValueOnce(new Response(JSON.stringify({ queued: true }), { status: 200 }));
        await createAndStartAccessibilityScan({
            url: 'https://example.com',
            level: 'wcag22aa',
            testMobile: true,
        }, fetchMock);
        expect(lastPostBody(fetchMock)).toEqual({ action: 'start', uuid: 'a11y-1' });
        const create = JSON.parse(fetchMock.mock.calls[0][1].body);
        expect(create).toMatchObject({
            action: 'create',
            type: 'accessibility',
            url: 'https://example.com',
            level: 'wcag22aa',
            testMobile: true,
        });
    });

    it('createAndStartCookieScan stops on failed create', async () => {
        const fetchMock = mockFetch({ error: 'quota_exceeded' }, 400);
        const result = await createAndStartCookieScan({ url: 'https://example.com' }, fetchMock);
        expect(result.ok).toBe(false);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('getProjectScan uses poll by default and get when requested', async () => {
        const fetchMock = vi.fn().mockImplementation(() =>
            new Response(JSON.stringify({ report: { uuid: 'r1' } }), { status: 200 })
        );
        await getProjectScan({ reportUuid: 'r1' }, fetchMock);
        expect(lastPostBody(fetchMock)).toEqual({ action: 'poll', uuid: 'r1' });
        await getProjectScan({ reportUuid: 'r1', mode: 'get' }, fetchMock);
        expect(lastPostBody(fetchMock)).toEqual({ action: 'get', uuid: 'r1' });
    });

    const classificationCases = [
        ['listCookieClassifications', listCookieClassifications, { limit: 25, offset: 10, search: 'ga' }, '/api/classifications', {
            action: 'list', limit: 25, offset: 10, search: 'ga',
        }],
        ['updateCookieClassifications', updateCookieClassifications, { cookies: [{ name: '_ga', status: 'block', purpose: 1 }] }, '/api/classifications', {
            action: 'patch', cookies: [{ name: '_ga', status: 'block', purpose: 1 }],
        }],
        ['removeCookieClassifications', removeCookieClassifications, { names: ['_ga'] }, '/api/classifications', {
            action: 'remove', names: ['_ga'],
        }],
    ];

    it.each(classificationCases)('%s hits %s', async (_name, fn, args, path, body) => {
        const fetchMock = mockFetch({ ok: true });
        await fn(args, fetchMock);
        expect(fetchMock.mock.calls[0][0]).toBe(`https://compliancebanner.com${path}`);
        expect(lastPostBody(fetchMock)).toEqual(body);
    });

    const dsarCases = [
        ['listDsarRequests', listDsarRequests, { limit: 20, offset: 0, status: 'received', sort: 'created_at', order: 'DESC', search: 'jane' }, {
            action: 'list', limit: 20, offset: 0, status: 'received', sort: 'created_at', order: 'DESC', search: 'jane',
        }],
        ['getDsarRequest', getDsarRequest, { referenceId: 'ABCD1234' }, {
            action: 'get', referenceId: 'ABCD1234',
        }],
        ['updateDsarRequestStatus', updateDsarRequestStatus, { referenceId: 'ABCD1234', status: 'reported', note: 'Done' }, {
            action: 'updateStatus', referenceId: 'ABCD1234', status: 'reported', note: 'Done',
        }],
        ['updateDsarRequestNotes', updateDsarRequestNotes, { referenceId: 'ABCD1234', notes: 'Note' }, {
            action: 'updateNotes', referenceId: 'ABCD1234', notes: 'Note',
        }],
        ['deleteDsarRequest', deleteDsarRequest, { referenceId: 'ABCD1234' }, {
            action: 'delete', referenceId: 'ABCD1234',
        }],
    ];

    it.each(dsarCases)('%s posts expected DSAR body', async (_name, fn, args, body) => {
        const fetchMock = mockFetch({ success: true });
        await fn(args, fetchMock);
        expect(fetchMock.mock.calls[0][0]).toBe('https://compliancebanner.com/api/dsar');
        expect(lastPostBody(fetchMock)).toEqual(body);
    });
});