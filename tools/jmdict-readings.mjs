// Common-word readings for the Planner's automatic ruby, taken from JMdict (EDRDG, CC BY-SA 4.0).
//
//   node tools/jmdict-readings.mjs /path/to/JMdict_e.gz
//
// Rewrites the block between "// BEGIN JMdict readings" and "// END JMdict readings" in
// Japanese-Learning-Planner.html with two lists:
//   jmdictWords: "word:reading" for everyday words written with kanji: ke_pri ichi1 (the Ichimango word list),
//                spec1, or news1 in the top four frequency bands (nf01–nf04, such as 東京). Other newspaper-only
//                words are left out to keep the page small. Phrases with a particle inside (雨が降る, 気を付ける)
//                and greetings that end in one (今日は) are left out: the words they are made of are read instead.
//   jmdictStems: "stem:reading:next" for the conjugating stems of common verbs and i-adjectives; the stem is read
//                only when the next character is one of `next` (the kana its endings start with). `next` is "*"
//                for ichidan verbs, whose stem already ends before the ending (食べ|ます); a leading "-" also
//                means the ending is not part of the stem (来|ます).
// JMdict: https://www.edrdg.org/jmdict/j_jmdict.html, licence https://www.edrdg.org/edrdg/licence.html
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source) throw new Error("usage: node tools/jmdict-readings.mjs /path/to/JMdict_e.gz");
const html = fileURLToPath(new URL("../Japanese-Learning-Planner.html", import.meta.url));

const xml = gunzipSync(readFileSync(source)).toString("utf8");
const COMMON = new Set(["ichi1", "spec1"]);
const ANY = new Set(["news1", "ichi1", "spec1", "spec2", "gai1"]);
const han = /\p{Script=Han}/u;
const plain = /^[\p{Script=Han}々ぁ-ゖァ-ヶー]+$/u;
const hira = /^[ぁ-ゖー]+$/;
const all = (block, tag) => [...block.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]);

// A lower score is more frequent: the nfXX rank (01–48), else 50; one point off for each common tag.
const score = (pri) => {
  const nf = pri.find((p) => p.startsWith("nf"));
  return (nf ? Number(nf.slice(2)) : 50) - pri.filter((p) => ANY.has(p)).length;
};

// Godan endings: the kana a conjugated form can start with after the stem (masu, nai, te/ta, potential, volitional).
const godan = {
  v5k: "かきくけこい", "v5k-s": "かきくけこっ", v5g: "がぎぐげごい", v5s: "さしすせそ", v5t: "たちつてとっ",
  v5n: "なにぬねのん", v5b: "ばびぶべぼん", v5m: "まみむめもん", v5r: "らりるれろっ", v5u: "わいうえおっ",
  v5aru: "らりるれろっい",
};
const ADJ = "いかくけさすそ";
// Ichidan endings (nai, masu, ta, te, potential, volitional, passive, causative, ba); not particles such as に or は.
const ICHIDAN = "*";
const PARTICLE = "はがをにでもとのへや";
const phrase = new RegExp(`\\p{Script=Han}[${PARTICLE}]\\p{Script=Han}`, "u");

const words = new Map(); // word -> {kana, score}
const stems = new Map(); // stem + "|" + next -> {stem, kana, next, score}
const keep = (map, key, value) => {
  const old = map.get(key);
  if (!old || value.score < old.score) map.set(key, value);
};

for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
  const kele = [...entry.matchAll(/<k_ele>([\s\S]*?)<\/k_ele>/g)].map(([, k]) => ({
    keb: all(k, "keb")[0],
    pri: all(k, "ke_pri"),
    inf: all(k, "ke_inf"),
  }));
  if (!kele.length) continue;
  const rele = [...entry.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)].map(([, r]) => ({
    reb: all(r, "reb")[0],
    pri: all(r, "re_pri"),
    restr: all(r, "re_restr"),
    nokanji: r.includes("<re_nokanji"),
  }));
  const pos = new Set([...entry.matchAll(/<pos>&([^;]+);<\/pos>/g)].map((m) => m[1]));
  for (const { keb, pri, inf } of kele) {
    const frequent = pri.includes("news1") && pri.some((p) => /^nf0[1-4]$/.test(p));
    if (!(frequent || pri.some((p) => COMMON.has(p))) || !han.test(keb) || !plain.test(keb) || phrase.test(keb)) continue;
    if (inf.some((i) => /&(ateji|iK|io|oK|rK|sK);/.test(i))) continue;
    const fits = rele.filter((r) => !r.nokanji && (!r.restr.length || r.restr.includes(keb)) && hira.test(r.reb));
    const reading = fits.find((r) => r.pri.some((p) => ANY.has(p))) ?? fits[0];
    if (!reading) continue;
    const kana = reading.reb;
    const s = score(pri);
    keep(words, keb, { kana, score: s });
    // Conjugating stems: the dictionary form without its last kana, read when an ending follows.
    const stem = (cut, next) => {
      const k = keb.slice(0, -cut);
      const r = kana.slice(0, -cut);
      if (!han.test(k) || !r || keb.slice(-cut) !== kana.slice(-cut)) return;
      keep(stems, k + "|" + next, { stem: k, kana: r, next, score: s });
    };
    if (pos.has("v1") && keb.endsWith("る")) stem(1, ICHIDAN);
    for (const [tag, next] of Object.entries(godan)) if (pos.has(tag)) stem(1, next);
    if (pos.has("adj-i") && keb.endsWith("い") && keb !== "良い") stem(1, ADJ);
  }
}
// A word that is another word plus a particle (今日は = 今日 + は) would hide the particle.
for (const word of [...words.keys()])
  if (PARTICLE.includes(word.at(-1)) && words.has(word.slice(0, -1))) words.delete(word);
// 来る: the stem's reading depends on the ending.
for (const [kana, next] of [["き", "-まてたし"], ["こ", "-なよらさい"], ["く", "-るれ"]])
  stems.set("来|" + next, { stem: "来", kana, next, score: 0 });

const wordList = [...words].sort(([a], [b]) => (a < b ? -1 : 1)).map(([w, { kana }]) => `${w}:${kana}`);
const stemList = [...stems.values()]
  .sort((a, b) => (a.stem < b.stem ? -1 : a.stem > b.stem ? 1 : a.score - b.score))
  .map(({ stem, kana, next }) => `${stem}:${kana}:${next}`);
const wrap = (list) => list.join(" ").replace(/(.{1,110})(?: |$)/g, "$1\n").trim();
const block = [
  "// BEGIN JMdict readings (tools/jmdict-readings.mjs; JMdict © EDRDG, CC BY-SA 4.0, https://www.edrdg.org/edrdg/licence.html)",
  "const jmdictWords = `",
  wrap(wordList),
  "`;",
  "const jmdictStems = `",
  wrap(stemList),
  "`;",
  "// END JMdict readings",
].join("\n");

const page = readFileSync(html, "utf8");
const at = /\/\/ BEGIN JMdict readings[\s\S]*?\/\/ END JMdict readings/;
if (!at.test(page)) throw new Error("the JMdict block markers are missing in " + html);
writeFileSync(html, page.replace(at, () => block));
console.log(`words ${wordList.length}, stems ${stemList.length}, block ${Buffer.byteLength(block)} bytes`);
