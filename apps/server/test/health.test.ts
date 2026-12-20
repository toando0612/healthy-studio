import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { makeTempDir, rawRequest, removeDir, startServer, startServerExpectingFailure, type TestServer } from './helpers.ts';

describe('health & config', () => {
  let storage: string;
  let server: TestServer;

  before(async () => {
    storage = makeTempDir('health');
    server = await startServer(storage);
  });
  after(async () => {
    await server.stop();
    removeDir(storage);
  });

  it('GET /api/health keeps the Phase 1 contract', async () => {
    const res = await rawRequest(server, '/api/health');
    assert.equal(res.status, 200);
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.version, 'string');
    assert.equal(typeof body.uptimeSeconds, 'number');
    for (const tool of ['ffmpeg', 'ffprobe']) {
      assert.equal(typeof body[tool].available, 'boolean');
      assert.ok('version' in body[tool]);
    }
  });

  it('unknown API routes return a JSON 404 in the ApiErrorResponse shape', async () => {
    const res = await rawRequest(server, '/api/nope');
    assert.equal(res.status, 404);
    assert.equal(res.json().error.code, 'NOT_FOUND');
  });

  it('binds to 127.0.0.1 only', () => {
    assert.match(server.logs(), /Listening on http:\/\/127\.0\.0\.1:\d+/);
  });

  it('GET /api/media/upload-config defaults to 2 GiB and .mp4/.mov', async () => {
    const res = await rawRequest(server, '/api/media/upload-config');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json(), { maxFileBytes: 2048 * 1024 * 1024, allowedExtensions: ['.mp4', '.mov'] });
  });

  it('MEDIA_MAX_UPLOAD_MB overrides the limit', async () => {
    const custom = await startServer(storage, { MEDIA_MAX_UPLOAD_MB: '5' });
    try {
      const res = await rawRequest(custom, '/api/media/upload-config');
      assert.equal(res.json().maxFileBytes, 5 * 1024 * 1024);
    } finally {
      await custom.stop();
    }
  });

  it('refuses to start with an invalid MEDIA_MAX_UPLOAD_MB', async () => {
    const output = await startServerExpectingFailure(storage, { MEDIA_MAX_UPLOAD_MB: 'lots' });
    assert.doesNotMatch(output, /exit=0/);
    assert.match(output, /Invalid MEDIA_MAX_UPLOAD_MB/);
  });
});
