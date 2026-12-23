// Vertaalt Engels naar Nederlands op het toestel zelf, met het vertaalmodel van Firefox (Mozilla, MPL-2.0).
// Het model (ruim 30 MB) wordt pas opgehaald als er iets te vertalen is en blijft daarna bewaard.
const DIR = new URL('../vendor/bergamot/', import.meta.url).href;
const PAIR = { from: 'en', to: 'nl' };
const IDLE = 45000; // daarna geven we het geheugen weer vrij

// Een klein stukje WebAssembly met SIMD: kan het toestel dit niet, dan werkt het vertalen ook niet
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
export const canTranslate = () => typeof DecompressionStream === 'function' && typeof WebAssembly === 'object' && WebAssembly.validate(SIMD);

async function unzip(name) {
  const res = await fetch(`${DIR}${name}.gz`);
  if (!res.ok) throw new Error(`vertaler-${res.status}`);
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
let engine = null, timer = 0;
function start() {
  const worker = new Worker(`${DIR}translator-worker.js`);
  const waiting = new Map();
  let n = 0;
  const stop = (e) => { worker.terminate(); if (engine === me) engine = null; for (const { reject } of waiting.values()) reject(e); waiting.clear(); };
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) w?.reject(new Error(`vertaler: ${data.error.message}`)); else w?.resolve(data.result);
  };
  worker.onerror = () => stop(new Error('vertaler gestopt'));
  const call = (name, ...args) => new Promise((resolve, reject) => { waiting.set(++n, { resolve, reject }); worker.postMessage({ id: n, name, args }); });
  const me = { call, stop };
  me.ready = (async () => {
    await call('initialize', {});
    const [model, shortlist, vocab] = await Promise.all(['model.ennl.intgemm.alphas.bin', 'lex.50.50.ennl.s2t.bin', 'vocab.ennl.spm'].map(unzip));
    await call('loadTranslationModel', PAIR, { model, shortlist, vocabs: [vocab] });
  })();
  me.ready.catch(stop);
  return me;
}

// Uitdrukkingen die het model te letterlijk neemt
const PLAIN = [
  [/(?<!\b(?:to|and|or) )\brecord\b/g, 'album'], [/(?<!\b(?:to|and|or) )\brecords\b(?! of\b)/g, 'albums'],
  [/\bcriminally\b/gi, 'shamefully'], [/\bin yonks\b/gi, 'in years'], [/\bfinest hour\b/gi, 'greatest achievement'],
  [/\ba far cry from\b/gi, 'very different from'], [/\bstand-?outs?\b/gi, 'highlight'], [/\boutfit\b/gi, 'band'], [/\bon repeat\b/gi, 'on all the time'],
  [/\btug at the heartstrings\b/gi, 'move you'], [/\bjam[- ]packed full\b/gi, 'full'], [/\bparent (LP|album)\b/gi, 'album'], [/\bbookend\b/gi, 'closing piece'],
];
/** Vertaalt één stukje tekst. */
export async function translate(text) {
  clearTimeout(timer);
  const run = engine || (engine = start());
  try {
    await run.ready;
    const input = PLAIN.reduce((s, [re, to]) => s.replace(re, to), text);
    const [out] = await run.call('translate', { models: [PAIR], texts: [{ text: input, html: false }] });
    return out.target.text.trim();
  } finally {
    clearTimeout(timer);
    timer = setTimeout(() => engine?.stop(new Error('vertaler in rust')), IDLE);
  }
}
