// Only parse structured fileChange payloads and unified diffs, never terminal output.
export const MAX_DIFF = 256 * 1024;
export const MAX_FILES = 80;
const MAX_ROWS = 4000;
const check = ok => { if (!ok) throw new Error('REVIEW_UNAVAILABLE'); };
const textLines = text => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const header = /^@@ -(\d{1,9})(?:,(\d{1,9}))? \+(\d{1,9})(?:,(\d{1,9}))? @@(?: .*|\r)?$/;

function unified(diff) {
  check(typeof diff === 'string' && diff.length <= MAX_DIFF && !diff.includes('\0') && diff.isWellFormed());
  const lines = diff.split('\n');
  if (lines.at(-1) === '') lines.pop();
  check(lines.length <= MAX_ROWS);
  let i = lines.findIndex(line => header.test(line));
  // A structured update may carry the two unified path headers, or none.
  check(i === 0 || i === 2 && lines[0].startsWith('--- ') && lines[1].startsWith('+++ '));
  const hunks = [];
  let added = 0, deleted = 0;
  while (i < lines.length) {
    const match = header.exec(lines[i++]);
    check(match);
    const oldStart = +match[1], oldCount = +(match[2] ?? 1), newStart = +match[3], newCount = +(match[4] ?? 1);
    const entries = [];
    let old = 0, next = 0;
    while (i < lines.length && !lines[i].startsWith('@@')) {
      const line = lines[i++], mark = line[0];
      check(mark === '+' || mark === '-' || mark === ' ');
      if (mark !== '-') next++;
      if (mark !== '+') old++;
      if (mark === '+') added++;
      if (mark === '-') deleted++;
      const noLF = lines[i] === '\\ No newline at end of file';
      if (noLF) i++;
      entries.push({ mark, value: line.slice(1) + (noLF ? '' : '\n') });
    }
    check(old === oldCount && next === newCount && entries.length && (oldStart || !old) && (newStart || !next));
    hunks.push({ oldStart, newStart, entries });
  }
  check(added + deleted > 0);
  return { hunks, added, deleted };
}

export function changeDiff(kind, text) {
  if (kind !== 'add' && kind !== 'delete') return unified(text);
  check(typeof text === 'string' && text.length <= MAX_DIFF && !text.includes('\0') && text.isWellFormed());
  const lines = textLines(text), add = kind === 'add';
  check(lines.length <= MAX_ROWS);
  return { added: add ? lines.length : 0, deleted: add ? 0 : lines.length,
    hunks: [{ oldStart: add ? 0 : 1, newStart: add ? 1 : 0,
      entries: lines.map(value => ({ mark: add ? '+' : '-', value })) }] };
}

// No fuzzy positioning, whitespace folding, newline synthesis or reverse inference.
// Unchanged spans must also match byte-for-byte. All inputs have round-tripped UTF-8.
export function provesEdit(before, after, diff) {
  const original = textLines(before), result = [];
  let cursor = 0;
  for (const { oldStart, newStart, entries } of diff.hunks) {
    const offset = oldStart - Number(entries.some(e => e.mark !== '+'));
    if (offset < cursor || offset > original.length) return false;
    while (cursor < offset) result.push(original[cursor++]);
    if (result.length !== newStart - Number(entries.some(e => e.mark !== '-'))) return false;
    for (const { mark, value } of entries) {
      if (mark !== '+' && original[cursor++] !== value) return false;
      if (mark !== '-') result.push(value);
    }
  }
  return before !== after && result.join('') + original.slice(cursor).join('') === after;
}

export function rows(diff, reverse = false) {
  const result = [];
  for (const { oldStart, newStart, entries } of diff.hunks) {
    let old = oldStart, next = newStart;
    result.push({ mark: '@', text: `@@ -${reverse ? newStart : oldStart} +${reverse ? oldStart : newStart} @@` });
    for (const { mark, value } of entries) {
      const oldLine = mark === '+' ? null : old++, newLine = mark === '-' ? null : next++;
      result.push({ mark: reverse && mark !== ' ' ? mark === '+' ? '-' : '+' : mark,
        oldLine: reverse ? newLine : oldLine, newLine: reverse ? oldLine : newLine,
        text: value.replace(/\r?\n$/, ''), noLF: !value.endsWith('\n') });
    }
  }
  return result;
}

export function workspaceRows(value) {
  check(Array.isArray(value.hunks) && value.hunks.length <= MAX_ROWS);
  let size = 0, count = 0;
  const hunks = value.hunks.map(({ oldStart, newStart, lines }) => {
    check(Number.isSafeInteger(oldStart) && Number.isSafeInteger(newStart) && Array.isArray(lines));
    count += lines.length;
    check(count <= MAX_ROWS);
    const entries = lines.map(line => {
      check(typeof line === 'string' && /^[ +\-]/.test(line));
      size += line.length;
      check(size <= MAX_DIFF);
      return { mark: line[0], value: line.slice(1) + '\n' };
    });
    return { oldStart, newStart, entries };
  });
  return rows({ hunks });
}

// Turn-level diffs are aggregates for display. They can never authorize a write.
export function aggregate(diff, admit) {
  check(typeof diff === 'string' && diff.length <= MAX_DIFF * 4 && !diff.includes('\0'));
  const blocks = diff.split(/(?=^diff --git )/m);
  check(blocks.length <= MAX_FILES);
  const files = new Map();
  let count = 0;
  for (let block of blocks) {
    if (!block) continue;
    const git = block.startsWith('diff --git ');
    const start = block.search(/^--- /m);
    check(start >= 0);
    const preamble = block.slice(0, start);
    block = block.slice(start);
    const match = /^--- ([^\r\n]+)\r?\n\+\+\+ ([^\r\n]+)\r?\n/.exec(block);
    check(match);
    const path = (raw, side) => {
      const name = raw.split('\t')[0];
      if (name === '/dev/null') return null;
      return admit(name.startsWith(side + '/') && (git || match[1].startsWith('a/') && match[2].startsWith('b/')) ? name.slice(2) : name);
    };
    const from = path(match[1], 'a'), to = path(match[2], 'b');
    const kind = !from ? 'add' : !to ? 'delete' : from !== to ? 'move' : 'update';
    const name = to ?? from;
    check(name && !files.has(name) && !/^(?:old|new|deleted file|new file) mode (?:120000|160000)/m.test(preamble));
    const parsed = unified(block);
    count += parsed.hunks.reduce((n, h) => n + h.entries.length, 0);
    check(count <= 16_000);
    files.set(name, { kind, from: kind === 'move' ? from : null, ...parsed });
  }
  return files;
}
