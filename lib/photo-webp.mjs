const imageChunks = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH']);

// Accept only the chunks needed for a static WebP image. The extended header
// may announce transparency but must never announce metadata or animation.
export function isMetadataFreeWebp(bytes) {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'RIFF' ||
      bytes.readUInt32LE(4) !== bytes.length - 8 || bytes.toString('latin1', 8, 12) !== 'WEBP') return false;

  let offset = 12;
  let hasPixels = false;
  while (offset + 8 <= bytes.length) {
    const type = bytes.toString('latin1', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (!imageChunks.has(type) || !length || end > bytes.length || (length % 2 && bytes[end] !== 0)) return false;
    if (type === 'VP8X' && (length !== 10 || (bytes[start] & ~0x10) || bytes.readUIntBE(start + 1, 3))) return false;
    if (type === 'VP8 ' || type === 'VP8L') hasPixels = true;
    offset = end + length % 2;
  }
  return hasPixels && offset === bytes.length;
}
