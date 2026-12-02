import { makeAnimatedGif } from '/assets/js/animated-gif.js';

export function initGifExport({ getCharacters, getSpeed = () => 1, getOutline = () => true }) {
  const dialog = document.getElementById('export-gif-dialog');
  const exportButton = document.getElementById('export-gif-btn');
  if (!dialog || !exportButton) return;
  const openButton = document.getElementById('open-export-gif-btn');
  const speed = document.getElementById('export-gif-speed');
  const speedLabel = document.getElementById('export-gif-speed-label');
  const status = document.getElementById('export-gif-status');
  const closeButton = document.getElementById('close-export-gif-btn');
  const shareButton = document.getElementById('share-export-gif-btn');
  const copyLinkButton = document.getElementById('copy-export-link-btn');
  const canShareFile = typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function' && navigator.canShare({ files: [new File([], 'hanzi.gif', { type: 'image/gif' })] });
  let preparedFile = null;
  const preview = document.getElementById('export-gif-preview');
  const grid = document.getElementById('export-gif-grid');
  let previewVersion = 0;
  let previewWriters = [];
  function stopPreview() {
    previewVersion++;
    previewWriters = [];
    preview.replaceChildren();
  }
  async function renderPreview() {
    stopPreview();
    const version = previewVersion;
    let characters;
    try {
      characters = Array.from(getCharacters());
      if (!characters.length) throw new Error();
      const data = await Promise.all(characters.map(char => window.HanziWriter.loadCharacterData(char)));
      if (version !== previewVersion || !dialog.open) return;
      const size = Math.min(86, Math.floor((preview.clientWidth - 12) / characters.length));
      const showGrid = grid.checked;
      const playbackSpeed = Number(speed.value);
      previewWriters = characters.map((char, index) => {
        const cell = document.createElement('div');
        cell.className = 'gif-preview-cell' + (showGrid ? ' has-grid' : '');
        cell.style.width = size + 'px';
        cell.style.height = size + 'px';
        preview.appendChild(cell);
        return window.HanziWriter.create(cell, char, {
          width: size, height: size, padding: 5 * size / 240,
          showOutline: getOutline(), showCharacter: false,
          strokeColor: '#222', outlineColor: '#ddd',
          strokeAnimationSpeed: playbackSpeed * 0.25,
          charDataLoader: () => Promise.resolve(data[index])
        });
      });
      const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
      while (version === previewVersion && dialog.open) {
        await pause(500);
        for (let c = 0; c < data.length && version === previewVersion; c++) {
          for (let stroke = 0; stroke < data[c].strokes.length && version === previewVersion; stroke++) {
            await previewWriters[c].animateStroke(stroke);
          }
        }
        if (version !== previewVersion) return;
        await pause(1500);
        if (version !== previewVersion) return;
        await Promise.all(previewWriters.map(writer => writer.hideCharacter({ duration: 0 })));
      }
    } catch (error) {
      if (version === previewVersion && dialog.open) status.textContent = error.message || status.dataset.error;
    }
  }
  function updateSpeedLabel() { speedLabel.textContent = speed.value + '×'; }
  openButton.addEventListener('click', () => {
    preparedFile = null;
    copyLinkButton.hidden = true;
    speed.value = String(getSpeed());
    updateSpeedLabel();
    status.textContent = '';
    dialog.showModal();
    renderPreview();
  });
  speed.addEventListener('input', () => { preparedFile = null; updateSpeedLabel(); renderPreview(); });
  grid.addEventListener('change', () => { preparedFile = null; renderPreview(); });
  dialog.addEventListener('close', stopPreview);
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (exportButton.disabled) event.preventDefault(); });
  async function performExport(sharing) {
    let characters;
    try {
      characters = getCharacters();
      if (!characters) throw new Error();
    } catch (error) {
      status.textContent = error.message || status.dataset.error;
      return;
    }
    if (sharing && !canShareFile) {
      status.textContent = status.dataset.shareUnsupported;
      copyLinkButton.hidden = false;
      return;
    }
    exportButton.disabled = true;
    closeButton.disabled = true;
    shareButton.disabled = true;
    status.textContent = status.dataset.loading;
    try {
      const blob = sharing && preparedFile ? preparedFile : await makeAnimatedGif(characters, { outline: getOutline(), speed: Number(speed.value), grid: grid.checked });
      if (sharing) {
        preparedFile = blob instanceof File ? blob : new File([blob], 'hanzi-' + characters + '.gif', { type: 'image/gif' });
        await navigator.share({ files: [preparedFile] });
        status.textContent = '';
        dialog.close();
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'hanzi-' + characters + '.gif';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = '';
      dialog.close();
    } catch (error) {
      if (sharing && error.name === 'AbortError') { status.textContent = ''; }
      else if (sharing && preparedFile && error.name === 'NotAllowedError') { status.textContent = status.dataset.shareRetry; }
      else { console.error('GIF export failed:', error); status.textContent = sharing ? status.dataset.shareError : status.dataset.error; }
    } finally {
      exportButton.disabled = false;
      closeButton.disabled = false;
      shareButton.disabled = false;
    }
  }
  exportButton.addEventListener('click', () => performExport(false));
  shareButton.addEventListener('click', () => performExport(true));
  copyLinkButton.addEventListener('click', async () => {
    try {
      const url = new URL('/#' + encodeURIComponent(getCharacters()), window.location.origin).href;
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      status.textContent = status.dataset.linkCopied;
      copyLinkButton.hidden = true;
    } catch (error) {
      try { status.textContent = new URL('/#' + encodeURIComponent(getCharacters()), window.location.origin).href; }
      catch (_) { status.textContent = status.dataset.shareError; }
    }
  });
}
