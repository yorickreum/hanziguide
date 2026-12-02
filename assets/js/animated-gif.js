// Render stroke paths to a self-contained, looping GIF for presentations.
export async function makeAnimatedGif(characters, options = {}) {
  const data = await Promise.all(Array.from(characters, char => window.HanziWriter.loadCharacterData(char)));
  if (!data.length || data.some(item => !item || !item.strokes || !item.medians)) throw new Error('Missing stroke data');
  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size * data.length;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const chunks = [];
  let chunk = new Uint8Array(65536), offset = 0;
  const byte = value => {
    if (offset === chunk.length) { chunks.push(chunk); chunk = new Uint8Array(65536); offset = 0; }
    chunk[offset++] = value & 255;
  };
  const word = value => { byte(value); byte(value >> 8); };
  const ascii = value => { for (const char of value) byte(char.charCodeAt(0)); };
  ascii('GIF89a'); word(canvas.width); word(canvas.height); byte(0xf7); byte(0); byte(0);
  for (let i = 0; i < 256; i++) { byte(i); byte(i); byte(i); }
  // Loop indefinitely.
  byte(0x21); byte(0xff); byte(11); ascii('NETSCAPE2.0'); byte(3); byte(1); word(0); byte(0);
  const paths = data.map(item => item.strokes.map(path => new Path2D(path)));
  const completed = data.map(() => 0);
  function draw(activeChar, activeStroke, portion) {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    data.forEach((item, index) => {
      if (options.grid) {
        const x = index * size;
        ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.rect(x + 0.5, 0.5, size - 1, size - 1);
        ctx.moveTo(x + size / 2, 0); ctx.lineTo(x + size / 2, size);
        ctx.moveTo(x, size / 2); ctx.lineTo(x + size, size / 2);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(index * size + 5, size - 5);
      ctx.scale((size - 10) / 1024, -(size - 10) / 1024);
      ctx.translate(0, 124);
      if (options.outline) {
        ctx.fillStyle = '#ddd'; paths[index].forEach(path => ctx.fill(path));
      }
      ctx.fillStyle = '#222';
      for (let i = 0; i < completed[index]; i++) ctx.fill(paths[index][i]);
      if (index === activeChar && portion > 0) {
        const median = item.medians[activeStroke];
        if (median && median.length > 1) {
          ctx.save(); ctx.clip(paths[index][activeStroke]);
          ctx.beginPath(); ctx.moveTo(median[0][0], median[0][1]);
          const lengths = []; let total = 0;
          for (let i = 1; i < median.length; i++) {
            total += Math.hypot(median[i][0] - median[i - 1][0], median[i][1] - median[i - 1][1]); lengths.push(total);
          }
          const target = total * portion;
          for (let i = 1; i < median.length; i++) {
            const previous = lengths[i - 2] || 0;
            const fraction = Math.min(1, Math.max(0, (target - previous) / (lengths[i - 1] - previous || 1)));
            ctx.lineTo(median[i - 1][0] + (median[i][0] - median[i - 1][0]) * fraction, median[i - 1][1] + (median[i][1] - median[i - 1][1]) * fraction);
            if (fraction < 1) break;
          }
          ctx.strokeStyle = '#222'; ctx.lineWidth = 400; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
        } else if (portion === 1) ctx.fill(paths[index][activeStroke]);
      }
      ctx.restore();
    });
  }
  function frame(delay) {
    byte(0x21); byte(0xf9); byte(4); byte(0); word(delay); byte(0); byte(0);
    byte(0x2c); word(0); word(0); word(canvas.width); word(canvas.height); byte(0);
    byte(8);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    // GIF LZW compression keeps repeated background and stroke pixels compact.
    let bits = 0, count = 0, block = [], width = 9, next = 258;
    let dictionary = new Map();
    function code(value) {
      bits |= value << count; count += width;
      while (count >= 8) { block.push(bits & 255); bits >>>= 8; count -= 8; if (block.length === 255) flush(); }
    }
    function flush() { byte(block.length); for (const value of block) byte(value); block = []; }
    function reset() { dictionary = new Map(); width = 9; next = 258; }
    code(256);
    let prefix = pixels[0];
    for (let i = 4; i < pixels.length; i += 4) {
      const color = pixels[i];
      const key = prefix * 256 + color;
      const found = dictionary.get(key);
      if (found !== undefined) { prefix = found; continue; }
      code(prefix);
      if (next < 4096) {
        dictionary.set(key, next++);
        if (next > (1 << width) && width < 12) width++;
      } else {
        code(256); reset();
      }
      prefix = color;
    }
    code(prefix); code(257);
    if (count) block.push(bits & 255); if (block.length) flush(); byte(0);
  }
  draw(-1, -1, 0); frame(50);
  for (let c = 0; c < data.length; c++) {
    for (let s = 0; s < data[c].strokes.length; s++) {
      const median = data[c].medians[s] || [];
      let length = 0;
      for (let i = 1; i < median.length; i++) length += Math.hypot(median[i][0] - median[i - 1][0], median[i][1] - median[i - 1][1]);
      // Match Hanzi Writer's stroke timing used in the live preview.
      const delay = Math.max(2, Math.round((length + 600) / (0.75 * (options.speed || 1) * 80)));
      for (const portion of [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]) { draw(c, s, portion); frame(delay); }
      completed[c]++; draw(-1, -1, 0); frame(delay);
      // Let the browser paint the progress message during longer exports.
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  draw(-1, -1, 0); frame(150); byte(0x3b);
  chunks.push(chunk.subarray(0, offset));
  return new Blob(chunks, { type: 'image/gif' });
}
