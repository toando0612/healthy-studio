import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  createFixtures,
  hasFfmpeg,
  hasX265,
  makeTempDir,
  probeDimensions,
  rawRequest,
  removeDir,
  startServer,
  upload,
  type Fixtures,
  type TestServer,
} from './helpers.ts';

describe('media API: import, read, stream, delete', { skip: !hasX265 && 'ffmpeg with libx265 is required' }, () => {
  let fixturesDir: string;
  let storage: string;
  let fx: Fixtures;
  let server: TestServer;
  let iphoneId: string;

  const mediaDir = () => path.join(storage, 'media');
  const tmpEntries = () => readdirSync(path.join(storage, 'tmp'));

  before(async () => {
    fixturesDir = makeTempDir('fixtures');
    storage = makeTempDir('media-api');
    fx = createFixtures(fixturesDir);
    server = await startServer(storage);
  });
  after(async () => {
    await server.stop();
    removeDir(storage);
    removeDir(fixturesDir);
  });

  it('starts with an empty library', async () => {
    const res = await rawRequest(server, '/api/media');
    assert.deepEqual(res.json(), { items: [] });
  });

  it('imports an iPhone-style portrait HEVC HDR video with correct metadata', async () => {
    const original = readFileSync(fx.iphoneHevc);
    const res = await upload(server, original, 'IMG_0412.MOV');
    assert.equal(res.status, 201, res.body.toString());
    const asset = res.json();
    iphoneId = asset.id;

    assert.match(asset.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(asset.originalName, 'IMG_0412.MOV');
    assert.equal(asset.container, 'mov');
    assert.equal(asset.sizeBytes, original.length);
    assert.ok(asset.durationSec > 0.9 && asset.durationSec < 1.2);
    assert.equal(asset.hasThumbnail, true);
    assert.deepEqual(
      {
        codec: asset.video.codec,
        codecTag: asset.video.codecTag,
        profile: asset.video.profile,
        coded: [asset.video.codedWidth, asset.video.codedHeight],
        display: [asset.video.width, asset.video.height],
        rotation: asset.video.rotation,
        fps: asset.video.fps,
        pixelFormat: asset.video.pixelFormat,
        colorTransfer: asset.video.colorTransfer,
        isHdr: asset.video.isHdr,
      },
      {
        codec: 'hevc',
        codecTag: 'hvc1',
        profile: 'Main 10',
        coded: [1920, 1080],
        display: [1080, 1920],
        rotation: 90,
        fps: 30,
        pixelFormat: 'yuv420p10le',
        colorTransfer: 'arib-std-b67',
        isHdr: true,
      },
    );
    assert.equal(asset.audio.codec, 'aac');
    assert.equal(asset.audio.sampleRate, 48000);
  });

  it('stores the original byte-for-byte, metadata JSON and an upright thumbnail', () => {
    const dir = path.join(mediaDir(), iphoneId);
    assert.deepEqual(readdirSync(dir).sort(), ['metadata.json', 'original.mov', 'poster.jpg']);
    assert.ok(readFileSync(path.join(dir, 'original.mov')).equals(readFileSync(fx.iphoneHevc)));
    const meta = JSON.parse(readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
    assert.equal(meta.schemaVersion, 1);
    assert.equal(meta.id, iphoneId);
    const thumb = probeDimensions(path.join(dir, 'poster.jpg'));
    assert.ok(thumb.height > thumb.width, `thumbnail should be portrait, got ${thumb.width}x${thumb.height}`);
    assert.deepEqual(tmpEntries(), []);
  });

  it('imports H.264 MOV and MP4 without audio', async () => {
    const mov = await upload(server, readFileSync(fx.h264Mov), 'Bữa sáng healthy.mov');
    assert.equal(mov.status, 201);
    assert.equal(mov.json().originalName, 'Bữa sáng healthy.mov');
    assert.equal(mov.json().video.codec, 'h264');
    assert.equal(mov.json().video.rotation, 0);

    const mp4 = await upload(server, readFileSync(fx.noAudioMp4), 'noaudio.mp4');
    assert.equal(mp4.status, 201);
    assert.equal(mp4.json().container, 'mp4');
    assert.equal(mp4.json().audio, null);
    assert.deepEqual([mp4.json().video.width, mp4.json().video.height], [360, 640]);
  });

  it('rejects invalid uploads without leaving files behind', async () => {
    const before = readdirSync(mediaDir()).length;
    const cases: Array<[Buffer, string | null, number, string, Record<string, string>?]> = [
      [readFileSync(fx.fakeMp4), 'fake.mp4', 422, 'INVALID_VIDEO'],
      [readFileSync(fx.h264Mov), 'notes.txt', 415, 'UNSUPPORTED_FILE_TYPE'],
      [readFileSync(fx.h264Mov), null, 400, 'MISSING_FILE_NAME'],
      [readFileSync(fx.h264Mov), null, 400, 'MISSING_FILE_NAME', { 'X-File-Name': '%E0%A4%A.mov' }],
      [Buffer.alloc(0), 'empty.mp4', 422, 'INVALID_VIDEO'],
    ];
    for (const [body, name, status, code, headers] of cases) {
      const res = await upload(server, body, name, headers);
      assert.equal(res.status, status, `${name}: ${res.body}`);
      assert.equal(res.json().error.code, code);
    }
    assert.equal(readdirSync(mediaDir()).length, before);
    assert.deepEqual(tmpEntries(), []);
  });

  it('sanitizes a path-like file name to a display-only basename', async () => {
    const res = await upload(server, readFileSync(fx.h264Mov), '../../etc/evil.mov');
    assert.equal(res.status, 201);
    assert.equal(res.json().originalName, 'evil.mov');
    assert.ok(existsSync(path.join(mediaDir(), res.json().id, 'original.mov')));
  });

  it('lists newest first and returns detail', async () => {
    const list = (await rawRequest(server, '/api/media')).json().items;
    assert.equal(list.length, 4);
    const times = list.map((a: { createdAt: string }) => a.createdAt);
    assert.deepEqual(times, [...times].sort().reverse());
    const detail = await rawRequest(server, `/api/media/${iphoneId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.json().id, iphoneId);
  });

  it('streams with HTTP Range support', async () => {
    const size = readFileSync(fx.iphoneHevc).length;
    const full = await rawRequest(server, `/api/media/${iphoneId}/stream`);
    assert.equal(full.status, 200);
    assert.equal(full.headers['accept-ranges'], 'bytes');
    assert.equal(full.headers['content-type'], 'video/mp4');
    assert.equal(full.body.length, size);

    const part = await rawRequest(server, `/api/media/${iphoneId}/stream`, { headers: { Range: 'bytes=0-1023' } });
    assert.equal(part.status, 206);
    assert.equal(part.headers['content-range'], `bytes 0-1023/${size}`);
    assert.ok(part.body.equals(readFileSync(fx.iphoneHevc).subarray(0, 1024)));

    const suffix = await rawRequest(server, `/api/media/${iphoneId}/stream`, { headers: { Range: 'bytes=-500' } });
    assert.equal(suffix.status, 206);
    assert.equal(suffix.body.length, 500);

    const bad = await rawRequest(server, `/api/media/${iphoneId}/stream`, { headers: { Range: `bytes=${size + 10}-` } });
    assert.equal(bad.status, 416);
    assert.equal(bad.headers['content-range'], `bytes */${size}`);
  });

  it('serves the thumbnail as a cacheable JPEG', async () => {
    const res = await rawRequest(server, `/api/media/${iphoneId}/thumbnail`);
    assert.equal(res.status, 200);
    assert.equal(res.headers['content-type'], 'image/jpeg');
    assert.match(String(res.headers['cache-control']), /immutable/);
  });

  it('blocks path traversal and non-UUID ids', async () => {
    const ids = [
      '..%2F..%2Fpackage.json',
      '../../package.json',
      '%2e%2e%2f%2e%2e%2fetc%2fpasswd',
      'not-a-uuid',
      iphoneId.toUpperCase(),
      `${iphoneId}%2F..%2F..%2F..%2Fpackage.json`,
    ];
    for (const id of ids) {
      for (const suffix of ['', '/stream', '/thumbnail']) {
        const res = await rawRequest(server, `/api/media/${id}${suffix}`);
        assert.equal(res.status, 404, `${id}${suffix}`);
      }
      const del = await rawRequest(server, `/api/media/${id}`, { method: 'DELETE' });
      assert.equal(del.status, 404, `DELETE ${id}`);
    }
  });

  it('deletes an asset and its folder', async () => {
    const res = await rawRequest(server, `/api/media/${iphoneId}`, { method: 'DELETE' });
    assert.equal(res.status, 204);
    assert.equal(existsSync(path.join(mediaDir(), iphoneId)), false);
    assert.equal((await rawRequest(server, `/api/media/${iphoneId}`, { method: 'DELETE' })).status, 404);
    assert.equal((await rawRequest(server, `/api/media/${iphoneId}/stream`)).status, 404);
  });
});
