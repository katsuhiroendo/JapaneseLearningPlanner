// Splits Japanese-Learning-Planner.html into index.html + planner.css + planner.js for JLS, whose
// Content-Security-Policy allows only same-origin files (no inline <style> or <script>).
// Run: node tools/build-jls.mjs <JLS checkout>/apps/web/public/planner
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = process.argv[2];
if (!out) {
  console.error('usage: node tools/build-jls.mjs <output directory>');
  process.exit(1);
}
const source = readFileSync(new URL('../Japanese-Learning-Planner.html', import.meta.url), 'utf8');
// The page has one <style> in the head and one <script> at the end of the body; the script's own text may mention
// either tag, so take the first <style> block and the last <script> block.
const take = (tag, last) => {
  const open = last ? source.lastIndexOf(`<${tag}>`) : source.indexOf(`<${tag}>`);
  const close = last ? source.lastIndexOf(`</${tag}>`) : source.indexOf(`</${tag}>`, open);
  if (open < 0 || close < open) throw new Error(`missing <${tag}>`);
  return { open, close: close + tag.length + 3, body: source.slice(open + tag.length + 2, close) };
};
const style = take('style');
const script = take('script', true);
// The version is a hash of the styles and script. It is added to their URLs, so a browser never keeps an earlier
// planner.js with a newer page, and shown in the header, so the teacher can tell which version is running.
const version = createHash('sha256').update(style.body).update(script.body).digest('hex').slice(0, 8);
const brand = '<span class="brand-name">Japanese Learning Planner for Beginner</span>';
if (!source.includes(brand)) throw new Error('missing the header brand name');
const html = (source.slice(0, style.open) + `<link rel="stylesheet" href="planner.css?v=${version}">` +
  source.slice(style.close, script.open) + `<script src="planner.js?v=${version}"></script>` + source.slice(script.close))
  .replace(brand, `${brand}<span class="build-label" title="Version">v${version}</span>`);
const dir = resolve(out);
mkdirSync(dir, { recursive: true });
const banner = '/* Generated from Japanese-Learning-Planner.html by tools/build-jls.mjs. Edit the source, not this file. */\n';
writeFileSync(join(dir, 'index.html'), html.replace('<!doctype html>', '<!doctype html>\n<!-- Generated from Japanese-Learning-Planner.html by tools/build-jls.mjs. Edit the source, not this file. -->'));
writeFileSync(join(dir, 'planner.css'), banner + style.body.trim() + '\n');
writeFileSync(join(dir, 'planner.js'), banner + script.body.trim() + '\n');
console.log(`wrote ${dir}/{index.html,planner.css,planner.js} (v${version})`);
