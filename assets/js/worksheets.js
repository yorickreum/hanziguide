import { initGifExport } from '/assets/js/gif-export-dialog.js';
import { worksheetCharacters } from '/assets/js/utils/worksheet-input.js';
import { getCharsFromHash } from '/assets/js/utils/storage.js';
import { buildStrokeDiagramSvg, saveHanziPracticePdf, getPronunciationLine } from '/assets/js/hanzi_practice_pdf.js?v=reading-options-1';

const input = document.getElementById('worksheet-characters');
const status = document.getElementById('worksheet-status');
const diagram = document.getElementById('worksheet-diagram');
const download = document.getElementById('worksheet-download');
const pinyinOption = document.getElementById('worksheet-pinyin');
const jyutpingOption = document.getElementById('worksheet-jyutping');
const readings = document.getElementById('worksheet-readings');

function readingOptions() {
  return { showPinyin: pinyinOption.checked, showJyutping: jyutpingOption.checked };
}
let previewVersion = 0;
let generating = false;
let toolsPromise;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error('The PDF tools could not load. Check your connection and try again.')); };
    document.head.appendChild(script);
  });
}

function loadPdfTools() {
  if (!toolsPromise) {
    toolsPromise = loadScript('/assets/cdn/jspdf/jspdf.umd.min.js')
      .then(() => loadScript('/assets/cdn/svg2pdf/svg2pdf.umd.min.js'))
      .catch(error => { toolsPromise = null; throw error; });
  }
  return toolsPromise;
}

function updatePracticeLink(characters) {
  const link = document.getElementById('worksheet-practice');
  link.href = '/#' + encodeURIComponent(characters.slice(0, 6).join(''));
  link.textContent = characters.length > 6 ? 'Practise the first six characters on screen' : 'Practise these characters on screen';
}

async function preview() {
  if (generating) return;
  const version = ++previewVersion;
  try {
    const characters = worksheetCharacters(input.value);
    updatePracticeLink(characters);
    status.textContent = 'Loading preview…';
    const data = await window.HanziWriter.loadCharacterData(characters[0]);
    if (version !== previewVersion) return;
    const svg = buildStrokeDiagramSvg(data, {
      diagramPx: 240, strokeColor: '#bdbdbd', arrowColor: '#2b2b2b',
      numberFill: 'white', numberStroke: '#9a9a9a', numberText: '#4a4a4a'
    });
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Numbered stroke order for ' + characters[0]);
    diagram.replaceChildren(svg);
    readings.textContent = getPronunciationLine(characters[0], readingOptions());
    document.querySelectorAll('.worksheet-tracing span').forEach((cell, index) => {
      cell.textContent = index < 2 ? characters[0] : '';
    });
    status.textContent = characters.length + (characters.length === 1 ? ' page' : ' pages') + ' in your PDF. Ready to download.';
  } catch (error) {
    if (version !== previewVersion) return;
    diagram.textContent = '';
    readings.textContent = '';
    document.querySelectorAll('.worksheet-tracing span').forEach(cell => { cell.textContent = ''; });
    status.textContent = 'Preview unavailable. Check your characters and connection, then try Update preview. ' + error.message;
  }
}

input.addEventListener('input', () => {
  ++previewVersion;
  if (!generating) status.textContent = 'Update the preview to see your changes.';
});
document.getElementById('worksheet-preview-button').addEventListener('click', preview);
pinyinOption.addEventListener('change', preview);
jyutpingOption.addEventListener('change', preview);
document.querySelectorAll('[data-worksheet-example]').forEach(button => {
  button.addEventListener('click', () => { input.value = button.dataset.worksheetExample; preview(); });
});
document.getElementById('worksheet-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (generating) return;
  try {
    const characters = worksheetCharacters(input.value);
    const pageSize = document.getElementById('worksheet-size').value === 'letter' ? 'letter' : 'a4';
    const pronunciation = readingOptions();
    generating = true;
    ++previewVersion;
    download.disabled = true;
    pinyinOption.disabled = true;
    jyutpingOption.disabled = true;
    status.textContent = 'Creating your PDF… This can take a moment for several characters.';
    updatePracticeLink(characters);
    await new Promise(resolve => setTimeout(resolve, 0));
    await loadPdfTools();
    await saveHanziPracticePdf({ characters, pageSize, ...pronunciation }, 'hanzi-practice.pdf');
    (window._paq = window._paq || []).push(['trackEvent', 'PDF', 'Generate', 'worksheets:' + pageSize, characters.length]);
    status.textContent = 'Your PDF download has started. You can edit the characters and create another sheet.';
  } catch (error) {
    status.textContent = 'Could not create the PDF. Check your characters and connection, then retry. ' + error.message;
  } finally {
    generating = false;
    download.disabled = false;
    pinyinOption.disabled = false;
    jyutpingOption.disabled = false;
  }
});
const shared = getCharsFromHash();
if (shared) input.value = shared;
preview();

initGifExport({
  getCharacters: () => {
    const characters = worksheetCharacters(input.value);
    if (characters.length > 6) throw new Error('Use up to 6 characters for an animated GIF.');
    return characters.join('');
  }
});
