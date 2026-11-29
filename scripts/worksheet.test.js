const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const inputSource = fs.readFileSync(path.join(root, 'assets/js/utils/worksheet-input.js'), 'utf8').replace('export ', '');
const { worksheetCharacters } = vm.runInNewContext(inputSource + '\n({ worksheetCharacters });');

test('worksheet input keeps traditional forms, repeats and supplementary characters intact', () => {
  assert.deepEqual(Array.from(worksheetCharacters('學 習\n𠮷學')), ['學', '習', '𠮷', '學']);
  assert.equal(worksheetCharacters('一'.repeat(12)).length, 12);
});

test('invalid or excessive worksheet input is rejected rather than silently truncated', () => {
  for (const value of ['', ' \n', '你好!', 'hello', '你好123', '你,好', '你🙂']) {
    assert.throws(() => worksheetCharacters(value));
  }
  assert.throws(() => worksheetCharacters('一'.repeat(13)), /12/);
});

test('unused X-ray diagrams stay unrendered and are reused after toggling', () => {
  const source = fs.readFileSync(path.join(root, 'assets/js/index.js'), 'utf8');
  const functions = source.slice(source.indexOf('function isXrayModeOn()'), source.indexOf('// Initialize OpenCC'));
  let enabled = false, builds = 0;
  const targets = Array.from({ length: 6 }, () => ({
    firstChild: null, style: {},
    appendChild(svg) { this.firstChild = svg; }
  }));
  const collection = {
    each(fn) { targets.forEach(target => fn.call(target)); return this; },
    toggle(visible) { targets.forEach(target => { target.visible = visible; }); }
  };
  const context = {
    $: selector => selector === '#xray-mode' ? { prop: () => enabled } : collection,
    XRAY_DIAGRAM_OPTIONS: {},
    buildStrokeDiagramSvg() { builds++; return { classList: { add() {} }, setAttribute() {} }; }
  };
  vm.runInNewContext(functions, context);
  targets.forEach(target => context.renderXrayStrokeView({ strokes: ['path'] }, target, 150));
  assert.equal(builds, 0, 'normal writing does not build hidden SVGs');
  enabled = true; context.syncXrayViewVisibility();
  assert.equal(builds, 6);
  assert.ok(targets.every(target => target.visible));
  enabled = false; context.syncXrayViewVisibility();
  enabled = true; context.syncXrayViewVisibility();
  assert.equal(builds, 6, 'switching modes reuses existing diagrams');
});

test('worksheet readings support both, either, or neither and preserve legacy defaults', () => {
  const source = fs.readFileSync(path.join(root, 'assets/js/hanzi_practice_pdf.js'), 'utf8');
  const fn = source.slice(source.indexOf('export function getPronunciationLine('), source.indexOf('async function loadFontBase64(')).replace('export ', '');
  let pinyinCalls = 0, jyutpingCalls = 0;
  const context = { window: {
    pinyinPro: { pinyin() { pinyinCalls++; return 'nǐ'; } },
    ToJyutping: { getJyutpingText() { jyutpingCalls++; return 'nei5'; } }
  }};
  vm.runInNewContext(fn, context);
  assert.equal(context.getPronunciationLine('你'), 'Pinyin: nǐ   Jyutping: nei5');
  assert.equal(context.getPronunciationLine('你', { showJyutping: false }), 'Pinyin: nǐ');
  assert.equal(context.getPronunciationLine('你', { showPinyin: false }), 'Jyutping: nei5');
  const previous = [pinyinCalls, jyutpingCalls];
  assert.equal(context.getPronunciationLine('你', { showPinyin: false, showJyutping: false }), '');
  assert.deepEqual([pinyinCalls, jyutpingCalls], previous, 'disabled readings do not invoke the libraries');
  delete context.window.ToJyutping;
  assert.equal(context.getPronunciationLine('你', { showPinyin: false }), '');
});
