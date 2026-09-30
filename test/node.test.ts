import { describe, expect, it, vi } from 'vitest';

import { HttpTransform } from '../nodes/HttpTransform/HttpTransform.node';

function ctx(params: Record<string, unknown>, response: unknown, opts: { creds?: Record<string, unknown>; continueOnFail?: boolean } = {}) {
  const httpRequest = vi.fn().mockResolvedValue(response);
  const context = {
    getInputData: () => [{ json: {} }],
    getNodeParameter: (name: string, _i: number, fallback?: unknown) => (name in params ? params[name] : fallback),
    getCredentials: vi.fn().mockResolvedValue(opts.creds ?? {}),
    getNode: () => ({ name: 'HTTP Transform', type: 'httpTransform', typeVersion: 1, position: [0, 0], parameters: {} }),
    continueOnFail: () => opts.continueOnFail ?? false,
    helpers: { httpRequest },
  };
  return { context, httpRequest };
}

const run = (c: unknown) => new HttpTransform().execute.call(c as never);

describe('HttpTransform.execute', () => {
  it('prepends the credential base URL and sets the auth header', async () => {
    const { context, httpRequest } = ctx(
      { method: 'GET', url: '/users', useCredentials: true, transformMode: 'none' },
      { ok: true },
      { creds: { baseUrl: 'https://api.example.com/', authHeaderName: 'X-Key', authHeaderValue: 'secret' } },
    );
    const out = await run(context);
    const req = httpRequest.mock.calls[0][0];
    expect(req.url).toBe('https://api.example.com/users');
    expect(req.headers['X-Key']).toBe('secret');
    expect(out[0][0].json).toEqual({ result: { ok: true } });
  });

  it('filters and splits into items', async () => {
    const { context } = ctx(
      { method: 'GET', url: 'https://x.io', transformMode: 'filter', fieldPath: 'data', filterField: 'ok', filterOperator: 'equals', filterValue: 'true', splitItems: true },
      { data: [{ id: 1, ok: true }, { id: 2, ok: false }, { id: 3, ok: true }] },
    );
    const out = await run(context);
    expect(out[0].map((i) => i.json.id)).toEqual([1, 3]);
  });

  it('sends JSON body with query params', async () => {
    const { context, httpRequest } = ctx(
      { method: 'POST', url: 'https://x.io', body: '{"a":1}', query: { parameter: [{ name: 'page', value: '2' }] }, transformMode: 'none' },
      {},
    );
    await run(context);
    const req = httpRequest.mock.calls[0][0];
    expect(req.body).toEqual({ a: 1 });
    expect(req.qs).toEqual({ page: '2' });
    expect(req.headers['Content-Type']).toBe('application/json');
  });

  it('reports relative URLs without credentials and honours continueOnFail', async () => {
    await expect(run(ctx({ method: 'GET', url: '/rel', transformMode: 'none' }, {}).context)).rejects.toThrow(/not absolute/);
    const out = await run(ctx({ method: 'GET', url: '/rel', transformMode: 'none' }, {}, { continueOnFail: true }).context);
    expect(String(out[0][0].json.error)).toMatch(/not absolute/);
  });

  it('errors on missing extract path', async () => {
    const { context } = ctx({ method: 'GET', url: 'https://x.io', transformMode: 'extract', fieldPath: 'nope' }, { a: 1 });
    await expect(run(context)).rejects.toThrow(/not found/);
  });
});
