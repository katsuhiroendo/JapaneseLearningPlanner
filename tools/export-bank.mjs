// Extracts the exercise bank bundled in Japanese-Learning-Planner.html into data/planner-bank.json,
// the format JLS imports (POST /api/v1/teacher/planner/bank). Run: node tools/export-bank.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('..', import.meta.url);
const html = readFileSync(new URL('Japanese-Learning-Planner.html', root), 'utf8');
const grab = name => {
  const start = html.indexOf(`const ${name} =`);
  if (start < 0) throw new Error(`missing ${name}`);
  const end = html.indexOf('\n};', start);
  return html.slice(start, end + 3);
};
const context = {};
// The JLPT themes are added to topics and grammarBank at load time (see the loop after jlptGrammar); do the same here.
const jlptLoop = html.slice(html.indexOf('for(const [key,[name,a,b,c]] of Object.entries(jlptThemes))'));
vm.runInNewContext(`${grab('topics')}\n${grab('sources')}\n${grab('grammarBank')}\n${grab('jlptThemes')}\n${grab('jlptGrammar')}\n` +
  `${jlptLoop.slice(0, jlptLoop.indexOf('\n}') + 2)}\nthis.out={topics,sources,grammarBank};`, context);
const { topics, sources, grammarBank } = context.out;
const split = value => value.split('|');
const bank = {
  format: 'jls-planner-bank@1',
  sources: Object.entries(sources).map(([id, [name, url, license]]) => ({ id, name, url, licenseUrl: license ?? null })),
  topics: Object.entries(topics).map(([key, [name, canDo, a, b, c]]) => ({ key, name, canDo, examples: [a, b, c] })),
  grammar: Object.entries(grammarBank).flatMap(([topic, records]) => records.map((r, i) => ({
    id: `${topic}-${i + 1}`, topic, pattern: r[0], explanation: r[1], example: r[2], answer: r[3],
    distractors: split(r[4]), template: r[5], scenarios: split(r[6]), sources: split(r[7]),
  }))),
};
writeFileSync(new URL('data/planner-bank.json', root), JSON.stringify(bank, null, 1) + '\n');
console.log(`topics ${bank.topics.length}, grammar ${bank.grammar.length}, sources ${bank.sources.length}`);
