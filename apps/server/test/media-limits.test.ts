import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  makeTempDir,
  removeDir,
  rssBytes,
  startServer,
  streamUpload,
  upload,
  waitFor,
  type TestServer,
} from './helpers.ts';

const MIB = 1024 * 1024;

describe('upload size limit & interrupted uploads (MEDIA_MAX_UPLOAD_MB=4)', () => {
  let storage: string;
  let server: TestServer;
  const tmpEntries = () => readdirSync(path.join(storage, 'tmp'));
  const mediaEntries = () => readdirSync(path.join(storage, 'media'));

  before(async () => {
    storage = makeTempDir('limits');
    server = await startServer(storage, { MEDIA_MAX_UPLOAD_MB: '4' });
  });
  after(async () => {
    await server.stop();
    removeDir(storage);
  });

  it('answers 413 when Content-Length is over the limit, before storing anything', async () => {
    const res = await upload(server, Buffer.alloc(5 * MIB, 1), 'big.mp4');
    assert.equal(res.status, 413);
    assert.equal(res.json().error.code, 'FILE_TOO_LARGE');
    assert.match(res.json().error.message, /4 MB/);
    assert.deepEqual(tmpEntries(), []);
  });

  it('answers 413 on a live connection when a chunked upload overflows mid-stream', async () => {
    const res = await streamUpload(server, { totalBytes: 12 * MIB, fileName: 'big.mov', chunked: true });
    assert.notEqual(res, 'aborted');
    if (res === 'aborted') return;
    assert.equal(res.status, 413);
    assert.equal(res.json().error.code, 'FILE_TOO_LARGE');
    assert.equal(res.headers.connection, 'close');
    await waitFor(() => tmpEntries().length === 0);
    assert.deepEqual(mediaEntries(), []);
  });

  it('removes the temp file when the client aborts mid-upload', async () => {
    let sawTempFile = false;
    const res = await streamUpload(server, {
      totalBytes: 3 * MIB,
      fileName: 'abort.mov',
      onProgress: async (sent) => {
        if (sent < 2 * MIB) return;
        await waitFor(() => tmpEntries().length === 1); // the upload really is in progress on disk
        sawTempFile = true;
        return 'abort';
      },
    });
    assert.equal(res, 'aborted');
    assert.ok(sawTempFile);
    await waitFor(() => tmpEntries().length === 0);
    assert.deepEqual(mediaEntries(), []);
    await waitFor(() => /UPLOAD_ABORTED/.test(server.logs()));
  });

  it('keeps serving requests after rejected and aborted uploads', async () => {
    const res = await upload(server, Buffer.from('x'), 'ok.txt');
    assert.equal(res.status, 415);
  });
});

describe('large uploads with the default 2 GiB limit', () => {
  let storage: string;
  let server: TestServer;

  before(async () => {
    storage = makeTempDir('large');
    server = await startServer(storage);
  });
  after(async () => {
    await server.stop();
    removeDir(storage);
  });

  it('streams a 600 MiB body to disk without buffering it in memory', async () => {
    const baseline = rssBytes(server.pid);
    let peak = baseline;
    const res = await streamUpload(server, {
      totalBytes: 600 * MIB,
      fileName: 'large.mov',
      onProgress: (sent) => {
        if (sent % (32 * MIB) === 0) peak = Math.max(peak, rssBytes(server.pid));
      },
    });
    assert.notEqual(res, 'aborted');
    if (res === 'aborted') return;
    // Above the old 250 MB limit: accepted by the size check, then rejected as "not a video".
    assert.equal(res.status, 422, res.body.toString());
    assert.equal(res.json().error.code, 'INVALID_VIDEO');
    const growth = peak - baseline;
    assert.ok(growth < 150 * MIB, `RSS grew by ${Math.round(growth / MIB)} MiB during a 600 MiB upload`);
    assert.deepEqual(readdirSync(path.join(storage, 'tmp')), []);
  });
});
