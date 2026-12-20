import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  createBrokenFfmpeg,
  createFixtures,
  hasFfmpeg,
  makeTempDir,
  rawRequest,
  removeDir,
  startServer,
  upload,
  type Fixtures,
} from './helpers.ts';

describe('persistence & missing tools', { skip: !hasFfmpeg && 'ffmpeg is required' }, () => {
  let fixturesDir: string;
  let storage: string;
  let fx: Fixtures;
  const ids: string[] = [];

  before(() => {
    fixturesDir = makeTempDir('fixtures');
    storage = makeTempDir('resilience');
    fx = createFixtures(fixturesDir, { hevc: false });
  });
  after(() => {
    removeDir(storage);
    removeDir(fixturesDir);
  });

  it('keeps assets across a restart, skips corrupt metadata and wipes leftover temp files', async () => {
    const first = await startServer(storage);
    try {
      for (const [file, name] of [
        [fx.h264Mov, 'a.mov'],
        [fx.noAudioMp4, 'b.mp4'],
      ] as const) {
        const res = await upload(first, readFileSync(file), name);
        assert.equal(res.status, 201);
        ids.push(res.json().id);
      }
    } finally {
      await first.stop();
    }

    // Simulate damage / a crash between runs.
    writeFileSync(path.join(storage, 'media', ids[1]!, 'metadata.json'), '{broken');
    mkdirSync(path.join(storage, 'tmp', 'leftover-upload'), { recursive: true });
    writeFileSync(path.join(storage, 'tmp', 'leftover-upload', 'original.mov'), 'partial');
    mkdirSync(path.join(storage, 'media', 'not-a-uuid'));

    const second = await startServer(storage);
    try {
      const items = (await rawRequest(second, '/api/media')).json().items;
      assert.deepEqual(items.map((a: { id: string }) => a.id), [ids[0]]);
      assert.match(second.logs(), new RegExp(`Skipping ${ids[1]}`));
      assert.deepEqual(readdirSync(path.join(storage, 'tmp')), []);
      // Unknown folders are ignored, never deleted.
      assert.ok(readdirSync(path.join(storage, 'media')).includes('not-a-uuid'));
      const stream = await rawRequest(second, `/api/media/${ids[0]}/stream`, { headers: { Range: 'bytes=0-9' } });
      assert.equal(stream.status, 206);
    } finally {
      await second.stop();
    }
  });

  it('without FFprobe: upload returns 503, library still works', async () => {
    const server = await startServer(storage, { FFPROBE_PATH: '/nonexistent/ffprobe' });
    try {
      const res = await upload(server, readFileSync(fx.h264Mov), 'c.mov');
      assert.equal(res.status, 503);
      assert.equal(res.json().error.code, 'MEDIA_TOOLS_UNAVAILABLE');
      assert.equal((await rawRequest(server, '/api/media')).status, 200);
      assert.equal((await rawRequest(server, `/api/media/${ids[0]}/stream`)).status, 200);
      const health = (await rawRequest(server, '/api/health')).json();
      assert.equal(health.ffprobe.available, false);
    } finally {
      await server.stop();
    }
  });

  it('without FFmpeg: imports still succeed with no thumbnail', async () => {
    const server = await startServer(storage, { FFMPEG_PATH: '/nonexistent/ffmpeg' });
    try {
      const res = await upload(server, readFileSync(fx.h264Mov), 'nothumb.mov');
      assert.equal(res.status, 201);
      assert.equal(res.json().hasThumbnail, false);
      assert.equal((await rawRequest(server, `/api/media/${res.json().id}/thumbnail`)).status, 404);
    } finally {
      await server.stop();
    }
  });

  it('when thumbnail generation fails: import still succeeds (best-effort)', async () => {
    const server = await startServer(storage, { FFMPEG_PATH: createBrokenFfmpeg(fixturesDir) });
    try {
      const res = await upload(server, readFileSync(fx.noAudioMp4), 'thumbfail.mp4');
      assert.equal(res.status, 201);
      assert.equal(res.json().hasThumbnail, false);
      assert.match(server.logs(), /Thumbnail generation failed/);
    } finally {
      await server.stop();
    }
  });
});
