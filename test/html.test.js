import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCRIPTS = ['script.js', 'js/tabs.js', 'js/theme.js', 'js/theme-init.js', 'js/file-check.js', 'js/params.js'];

test('検索条件の編集時はそのタブの結果だけ破棄し、待機中の探索も取り消す', () => {
  const source = read('script.js');
  const fn = name => source.match(new RegExp('^function ' + name + '\\([\\s\\S]*?^}', 'm'))[0];
  const state = { single: {}, pair: {}, phrase: {} };
  const events = {};
  const nodes = {};
  const $ = id => nodes[id] ??= {
    addEventListener(type, cb) { events[id + ':' + type] = cb; },
    replaceChildren() { this.empty = true; }
  };
  let canceled;
  vm.runInNewContext([fn('clearResults'), fn('bindEvents'), 'bindEvents();'].join('\n'), {
    $, state, SINGLE: {}, PAIR: {}, PHRASE: { tbody: 'phrases' }, setStatus() {}, renderSingle() {},
    pendingPhrase: 123, clearTimeout(id) { canceled = id; }
  });
  events['#formSingle:input']();
  assert.equal(state.single, null);
  assert.ok(state.pair && state.phrase);
  assert.equal(canceled, undefined);
  events['#formPhrase:input']();
  assert.equal(canceled, 123);
  assert.equal(state.phrase, null);
  assert.equal(nodes.phrases.empty, true);
  assert.equal(nodes['#runPhraseBtn'].disabled, false);
});

test('CSP: インラインのスクリプト・スタイルを許さず、外部への送信先を持たない', () => {
  const m = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
  assert.ok(m);
  const csp = m[1];
  for (const d of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "connect-src 'self'",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'"]) {
    assert.ok(csp.includes(d), d);
  }
  assert.ok(!csp.includes('unsafe-inline'));
  assert.ok(!csp.includes('unsafe-eval'));
  // frame-ancestors は meta では無視されるので書かない
  assert.ok(!csp.includes('frame-ancestors'));
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
});

test('インラインのイベントハンドラー・style 属性・インラインのスクリプトがない', () => {
  assert.doesNotMatch(html, /\son[a-z]+="/i);
  assert.doesNotMatch(html, /\sstyle="/i);
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    assert.match(m[1], /src="/);
    assert.equal(m[2].trim(), '');
  }
  for (const f of SCRIPTS) assert.doesNotMatch(read(f), /style="|\.cssText|setAttribute\('style'|onclick|onchange/, f);
});

test('読み込み順: テーマの初期化はスタイルより前、本体は module、file:// の案内は通常スクリプト', () => {
  const order = ['js/theme-init.js', 'style.css', './script.js'].map((s) => html.indexOf(s));
  assert.ok(order.every((i) => i > 0));
  assert.ok(order[0] < order[1] && order[1] < order[2]);
  assert.match(html, /<script type="module" src="\.\/script.js"><\/script>/);
  assert.match(html, /<script src="js\/file-check.js" defer><\/script>/);
  assert.match(html, /<noscript>/);
  assert.match(read('script.js'), /setAttribute\('data-ready', 'true'\)/);
});

test('画面の要素の id がそろっている（それぞれ1つだけ）', () => {
  const ids = ['fileNotice', 'btnTheme', 'tab-single', 'tab-two-word', 'tab-dictionary', 'panel-single', 'panel-two-word', 'panel-dictionary',
    'formSingle', 'letters', 'minLen', 'maxLen', 'startsWith', 'endsWith', 'contains', 'limitSingle', 'dictNameSingle', 'runSingleBtn', 'clearBtn',
    'statusSingle', 'summarySingle', 'staleSingle', 'showPartialSingle', 'exportCsvSingleBtn', 'exportJsonSingleBtn', 'resultInfoSingle',
    'resultTableSingle', 'formTwoWord', 'lettersTwoWord', 'minLenTwoWord', 'maxLenTwoWord', 'startsWithTwoWord', 'endsWithTwoWord',
    'containsTwoWord', 'topN', 'dictNameTwoWord', 'runTwoWordBtn', 'clearTwoWordBtn', 'statusTwoWord', 'summaryTwoWord', 'staleTwoWord',
    'exportCsvTwoWordBtn', 'exportJsonTwoWordBtn', 'resultInfoTwoWord', 'resultTableTwoWord', 'dictProtocolNote', 'dictListContainer',
    'dictStatus', 'wordCount', 'signatureCount', 'wordlistFile', 'loadWordlistBtn', 'pasteWords', 'addPastedBtn',
    'patternSingle', 'tab-phrase', 'panel-phrase', 'formPhrase', 'lettersPhrase', 'maxWordsPhrase', 'minLenPhrase', 'maxLenPhrase',
    'includePhrase', 'excludePhrase', 'limitPhrase', 'allowRepeatPhrase', 'dictNamePhrase', 'runPhraseBtn', 'clearPhraseBtn', 'statusPhrase',
    'summaryPhrase', 'truncatedPhrase', 'stalePhrase', 'exportCsvPhraseBtn', 'exportJsonPhraseBtn', 'resultInfoPhrase', 'resultTablePhrase',
    'tab-builder', 'panel-builder', 'formBuilder', 'lettersBuilder', 'minLenBuilder', 'limitBuilder', 'dictNameBuilder', 'runBuilderBtn',
    'clearBuilderBtn', 'statusBuilder', 'builderChosen', 'builderRest', 'builderTiles', 'builderDone', 'builderUndoBtn', 'builderResetBtn',
    'resultInfoBuilder', 'resultTableBuilder', 'tab-compare', 'panel-compare', 'formCompare', 'compareA', 'compareB', 'runCompareBtn',
    'clearCompareBtn', 'statusCompare', 'compareVerdict', 'compareDetail', 'resultTableCompare'];
  for (const id of ids) assert.equal(html.split(`id="${id}"`).length - 1, 1, id);
});

test('タブは role=tablist／tab／tabpanel の組で、aria-controls と aria-labelledby が対応する', () => {
  assert.match(html, /<div class="tab-nav" role="tablist" aria-label="[^"]+"[^>]*>/);
  const tabs = [...html.matchAll(/<button type="button" role="tab" id="(tab-[\w-]+)"[^>]*\s+aria-controls="(panel-[\w-]+)" aria-selected="(true|false)"/g)];
  assert.equal(tabs.length, 6);
  assert.equal(tabs.filter((m) => m[3] === 'true').length, 1);
  for (const [, tab, panel] of tabs) {
    assert.match(html, new RegExp(`<section id="${panel}" class="tab-content" role="tabpanel" aria-labelledby="${tab}"`));
  }
});

test('ボタンには type、入力欄にはラベル、外部リンクには noopener noreferrer、状態の表示は aria-live', () => {
  for (const m of html.matchAll(/<button\b[^>]*>/g)) assert.match(m[0], /type="(button|submit)"/, m[0]);
  for (const m of html.matchAll(/<(input|textarea|select)\b[^>]*id="([^"]+)"/g)) {
    if (m[0].includes('type="checkbox"')) continue;
    assert.match(html, new RegExp(`<label for="${m[2]}"[ >]`), m[2]);
  }
  for (const m of html.matchAll(/<a\b[^>]*href="https?:[^"]*"[^>]*>/g)) assert.match(m[0], /rel="noopener noreferrer"/, m[0]);
  assert.match(read('script.js'), /rel: 'noopener noreferrer'/);
  for (const id of ['statusSingle', 'statusTwoWord', 'statusPhrase', 'statusBuilder', 'statusCompare', 'dictStatus']) {
    assert.match(html, new RegExp(`id="${id}" class="status" role="status" aria-live="polite"`), id);
  }
});

test('画面の組み立てに innerHTML を使わない（辞書名・入力はすべて textContent）', () => {
  for (const f of SCRIPTS) assert.doesNotMatch(read(f), /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/, f);
});

test('付属辞書は一覧のパスだけを読み、自由なパスの入力欄はない', () => {
  assert.doesNotMatch(html, /id="wordlistPath"|fetchWordlistBtn/);
  const fetches = [...read('script.js').matchAll(/fetch\(([^)]*)\)/g)].map((m) => m[1]);
  assert.deepEqual(fetches, ['source.file']);
});
