/**
 * Black-box test helpers: every test suite runs a real server process on a random port
 * against its own temporary STORAGE_DIR. Never point tests at the real ./storage folder.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const serverRoot = path.resolve(import.meta.dirname, '..');

export function makeTempDir(prefix: string): string {
  return mkdtempSync(path.join(tmpdir(), `healthy-studio-${prefix}-`));
}

export function removeDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

function hasCommand(cmd: string, args: string[], expect?: RegExp): boolean {
  try {
    const out = execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return expect ? expect.test(out) : true;
  } catch {
    return false;
  }
}

export const hasFfmpeg = hasCommand('ffmpeg', ['-version']) && hasCommand('ffprobe', ['-version']);
export const hasX265 = hasFfmpeg && hasCommand('ffmpeg', ['-hide_banner', '-encoders'], /libx265/);

// ---------------------------------------------------------------- server

export interface TestServer {
  baseUrl: string;
  port: number;
  pid: number;
  storageDir: string;
  logs: () => string;
  stop: () => Promise<void>;
}

export async function startServer(storageDir: string, env: Record<string, string> = {}): Promise<TestServer> {
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: serverRoot,
    env: { ...process.env, PORT: '0', STORAGE_DIR: storageDir, NODE_ENV: 'test', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (d: Buffer) => (output += d.toString()));
  child.stderr?.on('data', (d: Buffer) => (output += d.toString()));

  const port = await new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server did not start:\n${output}`)), 15_000);
    const onData = () => {
      const match = /Listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    };
    child.stdout?.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited with code ${code}:\n${output}`));
    });
  });

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    port,
    pid: child.pid!,
    storageDir,
    logs: () => output,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.removeAllListeners('exit');
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
      }),
  };
}

/** Starts the server expecting it to fail; resolves with its output. */
export function startServerExpectingFailure(storageDir: string, env: Record<string, string>): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
      cwd: serverRoot,
      env: { ...process.env, PORT: '0', STORAGE_DIR: storageDir, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (d: Buffer) => (output += d.toString()));
    child.stderr.on('data', (d: Buffer) => (output += d.toString()));
    const timer = setTimeout(() => child.kill('SIGKILL'), 15_000);
    child.once('exit', (code) => {
      clearTimeout(timer);
      resolve(`exit=${code}\n${output}`);
    });
  });
}

export function rssBytes(pid: number): number {
  return Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) * 1024;
}

// ---------------------------------------------------------------- http

export interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  json: () => any;
}

interface RawRequestOptions {
  method?: string;
  headers?: Record<string, string | number>;
  body?: Buffer;
}

/** http.request without URL normalization (needed for path traversal tests). */
export function rawRequest(server: TestServer, rawPath: string, options: RawRequestOptions = {}): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: server.port, path: rawPath, method: options.method ?? 'GET', headers: options.headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body, json: () => JSON.parse(body.toString()) });
        });
      },
    );
    req.on('error', reject);
    req.end(options.body);
  });
}

export function upload(server: TestServer, body: Buffer, fileName: string | null, extraHeaders: Record<string, string> = {}) {
  const headers: Record<string, string | number> = { 'Content-Type': 'application/octet-stream', ...extraHeaders };
  if (fileName !== null) headers['X-File-Name'] = encodeURIComponent(fileName);
  return rawRequest(server, '/api/media', { method: 'POST', headers, body });
}

/**
 * Streams `totalBytes` of filler in 1 MiB chunks. With `chunked`, no Content-Length is sent.
 * `onProgress` may return 'abort' to destroy the connection mid-upload.
 */
export function streamUpload(
  server: TestServer,
  opts: {
    totalBytes: number;
    fileName: string;
    chunked?: boolean;
    onProgress?: (sentBytes: number) => 'abort' | void | Promise<'abort' | void>;
  },
): Promise<RawResponse | 'aborted'> {
  const chunk = Buffer.alloc(1024 * 1024, 7);
  return new Promise((resolve, reject) => {
    const headers: Record<string, string | number> = { 'X-File-Name': encodeURIComponent(opts.fileName) };
    if (!opts.chunked) headers['Content-Length'] = opts.totalBytes;
    let aborted = false;
    const req = http.request(
      { host: '127.0.0.1', port: server.port, path: '/api/media', method: 'POST', headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body, json: () => JSON.parse(body.toString()) });
        });
      },
    );
    req.on('error', (err) => (aborted ? resolve('aborted') : reject(err)));

    let sent = 0;
    const pump = async (): Promise<void> => {
      while (sent < opts.totalBytes) {
        if ((await opts.onProgress?.(sent)) === 'abort') {
          aborted = true;
          req.destroy();
          return resolve('aborted');
        }
        const part = chunk.subarray(0, Math.min(chunk.length, opts.totalBytes - sent));
        sent += part.length;
        if (req.destroyed) return;
        if (!req.write(part)) await new Promise((r) => req.once('drain', r));
      }
      req.end();
    };
    pump().catch(reject);
  });
}

export async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('waitFor: condition not met in time');
}

// ---------------------------------------------------------------- fixtures

function ffmpeg(args: string[]): void {
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'ignore' });
}

export interface Fixtures {
  dir: string;
  /** iPhone-like: HEVC hvc1 Main 10, HLG, 1920x1080 stored with -90° display matrix, AAC audio. */
  iphoneHevc: string;
  h264Mov: string;
  noAudioMp4: string;
  fakeMp4: string;
}

export function createFixtures(dir: string, { hevc = true } = {}): Fixtures {
  const f = (name: string) => path.join(dir, name);
  const fx: Fixtures = {
    dir,
    iphoneHevc: f('iphone_portrait_hevc.mov'),
    h264Mov: f('h264.mov'),
    noAudioMp4: f('noaudio.mp4'),
    fakeMp4: f('fake.mp4'),
  };
  if (hevc) {
    ffmpeg([
      '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-t', '1', '-c:v', 'libx265', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p10le',
      '-x265-params', 'log-level=error:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc',
      '-c:a', 'aac', f('hevc_landscape.mov'),
    ]);
    ffmpeg(['-display_rotation:v:0', '-90', '-i', f('hevc_landscape.mov'), '-c', 'copy', fx.iphoneHevc]);
  }
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine', '-t', '1',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', fx.h264Mov]);
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=60', '-t', '1',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', fx.noAudioMp4]);
  writeFileSync(fx.fakeMp4, 'this is not a video\n');
  return fx;
}

/** A fake ffmpeg that passes the startup `-version` check but fails every real job. */
export function createBrokenFfmpeg(dir: string): string {
  const file = path.join(dir, 'ffmpeg-broken');
  writeFileSync(file, '#!/bin/sh\nif [ "$1" = "-version" ]; then echo "ffmpeg version 0.0-broken"; exit 0; fi\nexit 1\n');
  chmodSync(file, 0o755);
  return file;
}

export function probeDimensions(file: string): { width: number; height: number } {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  ).trim();
  const [width, height] = out.split(',').map(Number);
  return { width: width!, height: height! };
}
