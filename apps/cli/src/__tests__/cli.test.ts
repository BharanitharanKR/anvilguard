import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliEntry = resolve(__dirname, '../index.ts');

describe('anvilguard cli', () => {
  it('scans clean text and repairs malformed JSON files', () => {
    const dir = mkdtempSync(resolve(tmpdir(), 'ag-cli-'));
    try {
      const scanOut = execFileSync(
        process.execPath,
        ['--conditions=development', cliEntry, 'scan', 'Hello world'],
        { encoding: 'utf8' }
      );
      assert.equal((JSON.parse(scanOut) as { safe: boolean }).safe, true);

      const jsonFile = resolve(dir, 'bad.txt');
      writeFileSync(jsonFile, '```json\n{"a": 1,}\n```');
      const repOut = execFileSync(
        process.execPath,
        ['--conditions=development', cliEntry, 'repair', jsonFile],
        { encoding: 'utf8' }
      );
      assert.deepEqual((JSON.parse(repOut) as { value: { a: number } }).value, { a: 1 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
