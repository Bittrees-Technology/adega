import {wineFields} from './wine.mjs';
import {grapeChoice,maxWineVarieties,wineBlends} from './wine-varieties.mjs';

const required = ['title', 'description', 'price', 'currency'];
const columns = [...required, 'condition', ...Object.keys(wineFields), 'varieties', 'market', 'category', 'country', 'city', 'pickup_area', 'shipping'];
export const listingCsvRowLimit = 30;
export const listingCsvByteLimit = 512 * 1024;

export function parseListingCsv(source) {
  const csv = source.replace(/^\ufeff/, '');
  const firstLine = csv.trimStart().split(/\r?\n|\r/, 1)[0];
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const records = [];
  let cells = [], value = '', quoted = false, closed = false;
  const invalid = () => Error('Check the CSV formatting and quotation marks.');

  function endCell() {
    cells.push(value.trim());
    value = '';
    closed = false;
  }

  function endRecord() {
    endCell();
    if (cells.some(Boolean)) records.push(cells);
    cells = [];
    if (records.length > listingCsvRowLimit + 1) throw Error('Keep the CSV to 30 wines per file.');
  }

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (csv[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === delimiter) {
      endCell();
    } else if (char === '\n' || char === '\r') {
      endRecord();
      if (char === '\r' && csv[i + 1] === '\n') i++;
    } else if (closed) {
      if (char !== ' ' && char !== '\t') throw invalid();
    } else if (char === '"') {
      if (value) throw invalid();
      quoted = true;
    } else {
      value += char;
    }
  }
  if (quoted) throw invalid();
  endRecord();

  const [header, ...rows] = records;
  const keys = header?.map(key => key.toLowerCase()) ?? [];
  if (new Set(keys).size !== keys.length || keys.some(key => !columns.includes(key)) ||
      required.some(key => !keys.includes(key))) throw Error('Use the headings from the CSV template.');
  if (!rows.length) throw Error('Add at least one item to the CSV.');
  if (rows.some(row => row.length > keys.length)) throw invalid();
  return rows.map(row => {
    const item = Object.fromEntries(keys.map((key, index) => [key, row[index] ?? '']));
    if (item.varieties) {
      const grapes = item.varieties.split(/[;,]/).map(name=>name.trim()).filter(Boolean).map(grapeChoice);
      if (grapes.length > maxWineVarieties || grapes.some(id=>!id)) throw Error('Choose valid grape varieties.');
      item.varieties = [...new Set(grapes)];
    }
    if (item.blend) {
      item.blend = item.blend.toLowerCase();
      if (!Object.hasOwn(wineBlends,item.blend)) throw Error('Choose a valid blend.');
    }
    return item;
  });
}
