export function worksheetCharacters(value) {
  const text = String(value || '').replace(/\s/gu, '');
  const characters = Array.from(text);
  if (!characters.length) throw new Error('Enter at least one Chinese character.');
  if (characters.length > 12) throw new Error('Use up to 12 characters per worksheet PDF. Split a longer lesson into smaller groups.');
  if (!characters.every(char => /^\p{Script=Han}$/u.test(char))) {
    throw new Error('Use Chinese characters only, with spaces or line breaks between words. Remove punctuation and Latin letters.');
  }
  return characters;
}
