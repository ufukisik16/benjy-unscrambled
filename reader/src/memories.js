/** What a time is called where the tags give it no name. */
const UNNAMED = 'another time'

function textOf({ runs }) {
  return runs.map((run) => run.text).join('')
}

export function count(number, noun) {
  return `${number} ${noun}${number === 1 ? '' : 's'}`
}

/** A memory's name as it reads inside a sentence. */
export function nameInSentence(memory) {
  return memory?.replace(/^(The|An?) /, (article) => article.toLowerCase()) ?? UNNAMED
}

/** The passage opens in the time that the first leap leaves, which a later leap may name. */
function openingMemory(shifts) {
  const time = shifts[0]?.from
  return (time && shifts.find((shift) => shift.to === time && shift.memory)?.memory) || null
}

/**
 * Cut the passage at every leap. Each stretch has its memory, the leap that begins it (none for
 * the opening) and the part of each paragraph it covers. Joined in order they are the passage.
 */
export function findStretches(paragraphs, shifts) {
  const texts = paragraphs.map(textOf)
  const starts = [{ memory: openingMemory(shifts), shift: null, index: 0, offset: 0 }]
  for (const shift of shifts) {
    const index = paragraphs.findIndex(({ number }) => number === shift.at.paragraph)
    // A leap is placed after an opening quotation mark, which still belongs to its words.
    const before = texts[index].slice(0, shift.at.start)
    const offset = /^[\p{P}\s]*$/u.test(before) ? 0 : shift.at.start
    starts.push({ memory: shift.memory || null, shift, index, offset })
  }

  return starts
    .map(({ memory, shift, index, offset }, i) => {
      const next = starts[i + 1] ?? { index: paragraphs.length, offset: 0 }
      const parts = []
      for (let at = index; at <= next.index && at < paragraphs.length; at++) {
        const start = at === index ? offset : 0
        const end = at === next.index ? next.offset : texts[at].length
        if (end > start) parts.push({ number: paragraphs[at].number, start, end })
      }
      return { memory, shift, parts }
    })
    // Two leaps can begin at the same word. The first then has no words of its own.
    .filter(({ parts }) => parts.length > 0)
}

/** The named memories in order of first appearance, each with its number of stretches. */
export function listMemories(stretches) {
  const totals = new Map()
  for (const { memory } of stretches) {
    if (memory) totals.set(memory, (totals.get(memory) ?? 0) + 1)
  }
  return [...totals].map(([name, total]) => ({ name, total }))
}

/** What lies between two stretches, with all the stretches of one memory taken together. */
function interruptionsIn(stretches) {
  const groups = []
  for (const { memory, parts } of stretches) {
    // Two unnamed times may not be the same one, so they stay apart.
    const group = memory && groups.find((other) => other.memory === memory)
    if (group) group.parts.push(...parts)
    else groups.push({ memory, parts: [...parts] })
  }
  return groups.map(({ memory, parts }) => ({
    memory,
    paragraphs: new Set(parts.map(({ number }) => number)).size,
  }))
}

/**
 * One memory's stretches in the order of the passage. Each lists what cut in before it (null for
 * the first), and `cutOffBy` is what follows the last one (null at the end of the passage).
 */
export function followMemory(stretches, name) {
  const places = stretches.flatMap(({ memory }, place) => (memory === name ? [place] : []))
  return {
    stretches: places.map((place, i) => ({
      ...stretches[place],
      interruptions: i === 0 ? null : interruptionsIn(stretches.slice(places[i - 1] + 1, place)),
    })),
    cutOffBy: stretches[places.at(-1) + 1] ?? null,
  }
}

/** A position in words, such as 1st or 12th. */
export function ordinal(number) {
  const tens = number % 100
  const ending = tens > 10 && tens < 14 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[number % 10] ?? 'th')
  return `${number}${ending}`
}

/**
 * Give each event its places in the telling, counted from 1 in the order of the passage. Events
 * told in one paragraph keep the order of the list. `inOrder` says the two orders are the same.
 */
export function placeEvents(events) {
  const order = events
    .flatMap(({ paragraphs }, index) => paragraphs.map((paragraph) => ({ index, paragraph })))
    .sort((a, b) => a.paragraph - b.paragraph || a.index - b.index)
    .map((telling, i) => ({ ...telling, place: i + 1 }))
  return {
    inOrder: order.length === events.length && order.every(({ index }, i) => index === i),
    events: events.map(({ what }, i) => ({
      what,
      tellings: order.filter(({ index }) => index === i),
    })),
  }
}
