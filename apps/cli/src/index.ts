#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { scanText } from '@anvilguard/detector';
import { repairAndValidateJson } from '@anvilguard/json-repair';

const [, , command, ...rest] = process.argv;

if (!command || command === '--help' || command === '-h') {
  console.log(`AnvilGuard CLI (v0.1.0)

Usage:
  anvilguard scan <text-or-file> [--file]   Scan text/prompt for injection & secret leaks
  anvilguard repair <json-file>             Repair malformed LLM JSON output
`);
  process.exit(0);
}

if (command === 'scan') {
  const isFile = rest.includes('--file');
  const target = rest.filter((a) => a !== '--file').join(' ');
  const content = isFile ? readFileSync(target, 'utf8') : target;
  const res = scanText(content);
  console.log(JSON.stringify(res, null, 2));
  if (!res.safe) process.exitCode = 1;
} else if (command === 'repair') {
  const content = readFileSync(rest[0], 'utf8');
  const res = repairAndValidateJson(content);
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exitCode = 1;
} else {
  console.error(`Unknown command: ${command}`);
  process.exitCode = 1;
}
