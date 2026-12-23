const API_BASE = 'https://compliancebanner.com';
const MCP_VERSION = '0.2.0';

export function getApiBase() {
    const custom = process.env.COMPLIANCE_SCAN_API_BASE;
    if (custom && typeof custom === 'string' && custom.trim()) {
        return custom.trim().replace(/\/$/, '');
    }
    return API_BASE;
}

export function getApiToken() {
    const token = process.env.COMPLIANCEBANNER_API_TOKEN;
    if (token && typeof token === 'string' && token.trim()) {
        return token.trim();
    }
    return null;
}

function userAgent() {
    const custom = process.env.COMPLIANCE_SCAN_USER_AGENT;
    if (custom && typeof custom === 'string' && custom.trim()) {
        return custom.trim();
    }
    return `compliancebanner-mcp/${MCP_VERSION}`;
}

function publicHeaders() {
    return {
        Accept: 'application/json',
        'User-Agent': userAgent(),
    };
}

function projectHeaders() {
    const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': userAgent(),
    };
    const token = getApiToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    return headers;
}

/**
 * @param {Response} res
 * @returns {Promise<{ ok: boolean, status: number, body: unknown }>}
 */
async function readJsonResponse(res) {
    const text = await res.text();
    let body;
    try {
        body = text ? JSON.parse(text) : {};
    } catch {
        body = { error: text || res.statusText || 'invalid_response' };
    }
    return { ok: res.ok, status: res.status, body };
}

/**
 * @param {string} path
 * @param {object} body
 * @param {typeof fetch} [fetchImpl]
 */
export async function postProjectApi(path, body, fetchImpl = globalThis.fetch) {
    const base = getApiBase();
    const res = await fetchImpl(`${base}${path}`, {
        method: 'POST',
        headers: projectHeaders(),
        body: JSON.stringify(body),
    });
    return readJsonResponse(res);
}

/**
 * @param {{ url: string }} params
 * @returns {Promise<{ ok: boolean, status: number, body: unknown }>}
 */
export async function startPublicScan(params, fetchImpl = globalThis.fetch) {
    const base = getApiBase();
    const res = await fetchImpl(`${base}/api/public-scan`, {
        method: 'POST',
        headers: {
            ...publicHeaders(),
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: params.url }),
    });
    return readJsonResponse(res);
}

/**
 * @param {{ uuid: string }} params
 * @returns {Promise<{ ok: boolean, status: number, body: unknown }>}
 */
export async function getPublicScan(params, fetchImpl = globalThis.fetch) {
    const base = getApiBase();
    const uuid = encodeURIComponent(params.uuid.trim());
    const res = await fetchImpl(`${base}/api/public-scan/${uuid}`, {
        method: 'GET',
        headers: publicHeaders(),
    });
    return readJsonResponse(res);
}

/**
 * @param {{ url?: string, urls?: string[], options?: object, importToClassification?: boolean }} params
 */
export async function createAndStartCookieScan(params, fetchImpl = globalThis.fetch) {
    const createBody = {
        action: 'create',
        type: 'cookie',
    };
    if (Array.isArray(params.urls) && params.urls.length) {
        createBody.urls = params.urls;
    } else if (params.url) {
        createBody.url = params.url;
    }
    if (params.options && typeof params.options === 'object') {
        createBody.options = params.options;
    }
    if (params.importToClassification === true) {
        createBody.importToClassification = true;
    }

    const create = await postProjectApi('/api/reports', createBody, fetchImpl);
    if (!create.ok) return create;

    const reportUuid = create.body?.report?.uuid;
    if (!reportUuid) {
        return {
            ok: false,
            status: create.status,
            body: { error: 'create_failed', ...(typeof create.body === 'object' && create.body ? create.body : {}) },
        };
    }

    const start = await postProjectApi('/api/reports', { action: 'start', uuid: reportUuid }, fetchImpl);
    return {
        ok: start.ok,
        status: start.status,
        body: {
            reportUuid,
            ...(typeof start.body === 'object' && start.body ? start.body : { body: start.body }),
        },
    };
}

/**
 * @param {{ url?: string, urls?: string[], level?: string, testMobile?: boolean }} params
 */
export async function createAndStartAccessibilityScan(params, fetchImpl = globalThis.fetch) {
    const createBody = {
        action: 'create',
        type: 'accessibility',
        level: params.level?.trim() || 'wcag22aa',
    };
    if (Array.isArray(params.urls) && params.urls.length) {
        createBody.urls = params.urls;
    } else if (params.url) {
        createBody.url = params.url;
    }
    if (params.testMobile === true) {
        createBody.testMobile = true;
    }

    const create = await postProjectApi('/api/reports', createBody, fetchImpl);
    if (!create.ok) return create;

    const reportUuid = create.body?.report?.uuid;
    if (!reportUuid) {
        return {
            ok: false,
            status: create.status,
            body: { error: 'create_failed', ...(typeof create.body === 'object' && create.body ? create.body : {}) },
        };
    }

    const start = await postProjectApi('/api/reports', { action: 'start', uuid: reportUuid }, fetchImpl);
    return {
        ok: start.ok,
        status: start.status,
        body: {
            reportUuid,
            ...(typeof start.body === 'object' && start.body ? start.body : { body: start.body }),
        },
    };
}

/**
 * @param {{ reportUuid: string, mode?: 'poll' | 'get' }} params
 */
export async function getProjectScan(params, fetchImpl = globalThis.fetch) {
    const uuid = params.reportUuid.trim();
    const mode = params.mode === 'get' ? 'get' : 'poll';
    return postProjectApi('/api/reports', { action: mode, uuid }, fetchImpl);
}

/**
 * @param {{ limit?: number, offset?: number, search?: string }} [params]
 */
export async function listCookieClassifications(params = {}, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/classifications', {
        action: 'list',
        limit: params.limit,
        offset: params.offset,
        search: params.search,
    }, fetchImpl);
}

/**
 * @param {{ cookies: Array<{ name: string, status?: string, purpose?: number }> }} params
 */
export async function updateCookieClassifications(params, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/classifications', {
        action: 'patch',
        cookies: params.cookies,
    }, fetchImpl);
}

/**
 * @param {{ names: string[] }} params
 */
export async function removeCookieClassifications(params, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/classifications', {
        action: 'remove',
        names: params.names,
    }, fetchImpl);
}

export async function listDsarRequests(params = {}, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/dsar', {
        action: 'list',
        status: params.status,
        sort: params.sort,
        order: params.order,
        limit: params.limit,
        offset: params.offset,
        search: params.search,
    }, fetchImpl);
}

export async function getDsarRequest(params, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/dsar', {
        action: 'get',
        referenceId: params.referenceId,
    }, fetchImpl);
}

export async function updateDsarRequestStatus(params, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/dsar', {
        action: 'updateStatus',
        referenceId: params.referenceId,
        status: params.status,
        note: params.note,
    }, fetchImpl);
}

export async function updateDsarRequestNotes(params, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/dsar', {
        action: 'updateNotes',
        referenceId: params.referenceId,
        notes: params.notes,
    }, fetchImpl);
}

export async function deleteDsarRequest(params, fetchImpl = globalThis.fetch) {
    return postProjectApi('/api/dsar', {
        action: 'delete',
        referenceId: params.referenceId,
    }, fetchImpl);
}