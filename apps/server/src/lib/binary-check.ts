import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BinaryStatus } from '@healthy-studio/shared';

const execFileAsync = promisify(execFile);

/** Runs `<binary> -version` once and extracts the version from the first line. */
export async function checkBinary(command: string): Promise<BinaryStatus> {
  try {
    const { stdout } = await execFileAsync(command, ['-version'], { timeout: 5000 });
    const firstLine = stdout.split('\n')[0] ?? '';
    const version = /version\s+(\S+)/.exec(firstLine)?.[1] ?? null;
    return { available: true, version };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { available: false, version: null, error: message };
  }
}
