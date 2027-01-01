import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { expect, it } from 'vitest';
// @ts-expect-error the config is plain JavaScript
import config from '../tailwind.config.js';
import { TOP_MENU } from './lib/layoutWidths';

const files = (readdirSync('src', { recursive: true }) as string[]).filter(name => /\.tsx?$/.test(name) && !/\.test\./.test(name) && !name.endsWith('layoutWidths.ts'));

it('puts the rule for a narrower phone after every wider one', async () => {
  const classes = 'upto-[339px]:p-1 upto-[379px]:p-2 upto-[359px]:p-3 small:p-4 tiny:p-5 low:p-6 sm:p-7';
  const { root } = await postcss([tailwindcss({ ...config, content: [{ raw: classes }] })]).process('@tailwind utilities', { from: undefined });
  const order: string[] = [];
  root.walkAtRules('media', rule => { order.push(rule.params); });
  expect(order.slice(-4)).toEqual(['(max-width: 379px)', '(max-width: 359px)', '(max-width: 339px)', '(min-width: 40rem)']);
});

it('uses only width rules that sort, and that follow the text size in scripts too', () => {
  const loose = files.flatMap(name => [...readFileSync(join('src', name), 'utf8').matchAll(/\((?:min|max)-width: ?[\d.]+px\)/g)].map(match => `${name}: ${match[0]}`));
  expect(loose).toEqual([]);
});

it('asks where the menu is in one way, which starts at the width the styles call `sm`', () => {
  expect(TOP_MENU.startsWith(`(min-width: ${config.theme.screens.sm}), `)).toBe(true);
  const copies = (readdirSync('src', { recursive: true }) as string[])
    .filter(name => /\.(tsx?|css)$/.test(name) && !/\.test\./.test(name) && !name.endsWith('layoutWidths.ts'))
    .filter(name => /\(max-width: ?1023px\)|\(min-width: ?40rem\)['"]/.test(readFileSync(join('src', name), 'utf8')));
  expect(copies).toEqual([]);
});
