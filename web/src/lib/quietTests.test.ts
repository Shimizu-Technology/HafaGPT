import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('gives every browser test the silent voice', () => {
  const folder = join(process.cwd(), 'e2e');
  const files = readdirSync(folder).filter(name => /\.(spec|setup)\.ts$/.test(name));
  expect(files.length).toBeGreaterThan(20);
  expect(files.filter(name => !/from '\.\/quiet'/.test(readFileSync(join(folder, name), 'utf8')))).toEqual([]);
  expect(files.filter(name => /import (?!type)[^;]*from '@playwright\/test'/.test(readFileSync(join(folder, name), 'utf8')))).toEqual([]);
});
