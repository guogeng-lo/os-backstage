/*! OS：幕後 | Copyright (c) 2026 guogeng-lo | 保留所有權利，見LICENSE.txt */
const PAGING_ALGOS = ['FIFO', 'LRU', 'OPT', 'CLOCK'];
const MAX_PAGES = 40;
const MAX_FRAMES = 10;
const MAX_TRIES = 200000;

function parseReference(text) {
  const parts = text.trim().split(/[\s,，、]+/).filter(part => part !== '');
  if (parts.length === 0) return { pages: [], error: 'empty' };
  if (parts.length > MAX_PAGES) return { pages: [], error: 'length', value: parts.length };
  const pages = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return { pages: [], error: 'format', value: part };
    pages.push(Number(part));
  }
  return { pages: pages, error: null };
}

function findNextUse(pages, page, from) {
  for (let i = from; i < pages.length; i++) {
    if (pages[i] === page) return i;
  }
  return Infinity;
}

function chooseVictim(slots, algo, pages, index) {
  let best = 0;
  const values = slots.map(slot => {
    if (algo === 'FIFO') return slot.loaded;
    if (algo === 'LRU') return slot.used;
    return findNextUse(pages, slot.page, index + 1);
  });
  for (let i = 1; i < slots.length; i++) {
    if (algo === 'OPT') {
      const later = values[i] > values[best];
      const tie = values[i] === values[best] && slots[i].loaded < slots[best].loaded;
      if (later || tie) best = i;
    } else if (values[i] < values[best]) {
      best = i;
    }
  }
  return { frame: best, values: values };
}

function checkPaging(pages, frameCount, algo) {
  const problems = [];
  const outside = (value, min, max) => !Number.isInteger(value) || value < min || value > max;
  if (!Array.isArray(pages) || outside(pages.length, 1, MAX_PAGES)) problems.push({ field: 'length' });
  else if (pages.some(page => outside(page, 0, 999))) problems.push({ field: 'page' });
  if (outside(frameCount, 1, MAX_FRAMES)) problems.push({ field: 'frames' });
  if (!PAGING_ALGOS.includes(algo)) problems.push({ field: 'algo' });
  return problems;
}

function simulatePaging(pages, frameCount, algo) {
  const problems = checkPaging(pages, frameCount, algo);
  if (problems.length > 0) {
    throw new RangeError('頁面置換輸入不合理：' + problems.map(problem => problem.field).join('、'));
  }
  const slots = new Array(frameCount).fill(null);
  const steps = [];
  let hand = 0;
  let hits = 0;
  let faults = 0;
  let replacements = 0;

  pages.forEach((page, index) => {
    const step = { index: index, page: page, hit: false, frame: -1, evicted: null, values: null, scanned: [] };
    const found = slots.findIndex(slot => slot !== null && slot.page === page);

    if (found >= 0) {
      hits++;
      step.hit = true;
      step.frame = found;
      slots[found].used = index;
      slots[found].reference = 1;
    } else {
      faults++;
      const empty = slots.indexOf(null);
      if (empty >= 0) {
        step.frame = empty;
        if (algo === 'CLOCK') hand = (empty + 1) % frameCount;
      } else if (algo === 'CLOCK') {
        step.values = slots.map(slot => slot.reference);
        while (slots[hand].reference === 1) {
          slots[hand].reference = 0;
          step.scanned.push(hand);
          hand = (hand + 1) % frameCount;
        }
        step.frame = hand;
        hand = (hand + 1) % frameCount;
      } else {
        const victim = chooseVictim(slots, algo, pages, index);
        step.frame = victim.frame;
        step.values = victim.values;
      }
      if (slots[step.frame] !== null) {
        step.evicted = slots[step.frame].page;
        replacements++;
      }
      slots[step.frame] = { page: page, loaded: index, used: index, reference: 1 };
    }

    step.frames = slots.map(slot => (slot === null ? null : slot.page));
    step.references = slots.map(slot => (slot === null ? 0 : slot.reference));
    step.hand = hand;
    step.hits = hits;
    step.faults = faults;
    steps.push(step);
  });

  return { algo: algo, frameCount: frameCount, steps: steps, hits: hits, faults: faults, replacements: replacements };
}

function replayPaging(pages, frameCount, picks) {
  const slots = new Array(frameCount).fill(null);
  const steps = [];
  let used = 0;
  let hits = 0;
  let faults = 0;
  for (let index = 0; index < pages.length; index++) {
    const step = { index: index, page: pages[index], hit: false, frame: slots.indexOf(pages[index]), evicted: null };
    if (step.frame >= 0) {
      step.hit = true;
      hits++;
    } else {
      step.frame = slots.indexOf(null);
      if (step.frame < 0) {
        if (used >= picks.length) return { steps: steps, hits: hits, faults: faults, waiting: index, frames: slots.slice() };
        step.frame = picks[used++];
        if (!Number.isInteger(step.frame) || step.frame < 0 || step.frame >= frameCount) throw new RangeError('沒有這一格：' + step.frame);
        step.evicted = slots[step.frame];
      }
      faults++;
      slots[step.frame] = pages[index];
    }
    step.frames = slots.slice();
    step.hits = hits;
    step.faults = faults;
    steps.push(step);
  }
  return { steps: steps, hits: hits, faults: faults, waiting: null, frames: slots.slice() };
}

function faultCurve(pages, algo, maxFrames) {
  const curve = [];
  for (let frames = 1; frames <= maxFrames; frames++) {
    curve.push(simulatePaging(pages, frames, algo).faults);
  }
  return curve;
}

function findBelady(curve) {
  const found = [];
  for (let i = 1; i < curve.length; i++) {
    if (curve[i] > curve[i - 1]) found.push({ frames: i, more: i + 1, before: curve[i - 1], after: curve[i] });
  }
  return found;
}

function findFirstDifference(first, second) {
  for (let i = 0; i < first.steps.length; i++) {
    const a = first.steps[i];
    const b = second.steps[i];
    if (a.hit !== b.hit || a.evicted !== b.evicted) return i;
  }
  return -1;
}

function searchReference(options, test) {
  const maxTries = Math.min(options.maxTries || MAX_TRIES, MAX_TRIES);
  let answer = null;
  let tried = 0;
  function visit(pages, used, length) {
    if (answer !== null || tried >= maxTries) return;
    if (pages.length === length) {
      tried++;
      if (test(pages)) answer = pages.slice();
      return;
    }
    const limit = Math.min(used + 1, options.pageCount);
    for (let page = 1; page <= limit; page++) {
      if (pages[pages.length - 1] === page) continue;
      pages.push(page);
      visit(pages, Math.max(used, page), length);
      pages.pop();
    }
  }
  const longest = Math.min(options.maxLength, 12);
  for (let length = 1; length <= longest && answer === null; length++) visit([], 0, length);
  return { pages: answer, tried: tried, stopped: answer === null && tried >= maxTries };
}

if (typeof module !== 'undefined') {
  module.exports = {
    parseReference: parseReference,
    checkPaging: checkPaging,
    simulatePaging: simulatePaging,
    replayPaging: replayPaging,
    faultCurve: faultCurve,
    findBelady: findBelady,
    findFirstDifference: findFirstDifference,
    searchReference: searchReference
  };
}
