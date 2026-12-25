export interface Mention {
  /** The sign that opened the list, such as `@`. */
  trigger: string
  id: string
  label: string
  /** Its place in the text, from its sign to after its last letter. */
  start: number
  end: number
}

export interface MentionValue {
  text: string
  /** In the order of the text. */
  mentions: readonly Mention[]
}

/** A text area knows one kind of line end. Places move with every sign that is taken out. */
function plain({ text, mentions }: MentionValue): MentionValue {
  if (!text.includes('\r')) return { text, mentions }
  const upTo = (place: number) => text.slice(0, place).replace(/\r\n?/g, '\n').length
  return {
    text: text.replace(/\r\n?/g, '\n'),
    mentions: mentions.map((one) => ({ ...one, start: upTo(one.start), end: upTo(one.end) })),
  }
}

/** What a page gives, without places that are not in the text or lie over each other. */
export function clean(value: MentionValue): MentionValue {
  const { text, mentions } = plain({
    text: String(value.text ?? ''),
    // It may come from a server.
    mentions: (value.mentions ?? []).filter(Boolean),
  })
  let free = 0
  const good = mentions
    .filter(({ start, end }) => Number.isInteger(start) && Number.isInteger(end) && start < end)
    .toSorted((a, b) => a.start - b.start)
    .filter(({ start, end }) => {
      if (start < free || end > text.length) return false
      free = end
      return true
    })
  return { text, mentions: good }
}

/** The text in pieces, to draw it with its mentions: plain text, and mentions in between. */
export function mentionParts(value: MentionValue): (string | Mention)[] {
  const { text, mentions } = clean(value)
  let at = 0
  const parts = mentions.flatMap((one) => {
    const before = text.slice(at, one.start)
    at = one.end
    return [before, one]
  })
  return [...parts, text.slice(at)].filter((part) => part !== '')
}

export interface Chosen {
  start: number
  end: number
}

/** What was replaced: from `start` to `end` of the old text, by `added`. */
function difference(before: string, after: string, caret: number, chosen?: Chosen) {
  // New letters may be like the old ones, and then only the selection tells what was replaced.
  if (
    chosen &&
    chosen.start < chosen.end &&
    after.length >= before.length - (chosen.end - chosen.start) &&
    after.startsWith(before.slice(0, chosen.start)) &&
    after.endsWith(before.slice(chosen.end))
  ) {
    const added = after.slice(chosen.start, after.length - (before.length - chosen.end))
    return { ...chosen, added }
  }
  // What stands behind the caret was there already. That tells which of two equal letters is new.
  let behind = after.length - caret
  if (behind > before.length || !before.endsWith(after.slice(caret))) {
    behind = 0
    const most = Math.min(before.length, after.length)
    while (behind < most && before.at(-1 - behind) === after.at(-1 - behind)) behind++
  }
  const most = Math.min(before.length, after.length) - behind
  let start = 0
  while (start < most && before[start] === after[start]) start++
  return { start, end: before.length - behind, added: after.slice(start, after.length - behind) }
}

type Known = Pick<Mention, 'trigger' | 'id' | 'label'>

/** After these a sign is part of an address, a path or a number. */
const GOES_ON = /[\p{Script=Latin}\p{N}_.:/@+\-=&?%~\\]/u
/** The word or the address is longer. Scripts that write without spaces have no end of a word. */
const RUNS_ON =
  /^[.\-@]?(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}])[\p{L}\p{M}\p{N}_]/u

/** By how they are written. Two people with one name cannot be told apart, so neither is there. */
function bySign(known: Iterable<Known>): Map<string, Known | null> {
  const all = new Map<string, Known | null>()
  for (const one of known) {
    const sign = one.trigger + one.label
    const other = all.get(sign)
    all.set(sign, other === undefined || other?.id === one.id ? one : null)
  }
  return all
}

/**
 * The value after somebody has changed the text, and where the caret goes. What is taken out of a
 * mention takes all of it. What is written into one leaves it as plain text. `known` are mentions
 * that were there before, so that they come back with a paste. `chosen` is the selection before.
 */
export function edited(
  old: MentionValue,
  text: string,
  caret: number,
  known: Iterable<Known> = [],
  chosen?: Chosen,
): { value: MentionValue; caret: number } {
  const { start, end, added } = difference(old.text, text, caret, chosen)
  const hit = old.mentions.filter((one) =>
    start === end ? one.start < start && start < one.end : one.start < end && start < one.end,
  )
  const [first, last] = [hit[0], hit.at(-1)]
  const whole =
    added === '' && first && last
      ? { from: Math.min(start, first.start), to: Math.max(end, last.end) }
      : { from: start, to: end }
  const by = added.length - (whole.to - whole.from)
  const next = old.text.slice(0, whole.from) + added + old.text.slice(whole.to)
  const found: Mention[] = []
  // One letter is somebody writing, and that is not a mention until it is picked.
  for (const [sign, one] of added.length > 1 ? bySign(known) : []) {
    if (!one) continue
    const last = whole.from + added.length
    // The part that is new may begin inside of it, when the letters before were the same.
    let at = next.indexOf(sign, Math.max(0, whole.from - sign.length + 1))
    for (; at >= 0 && at < last; at = next.indexOf(sign, at + sign.length)) {
      const end = at + sign.length
      if (GOES_ON.test(next[at - 1] ?? '') || RUNS_ON.test(next.slice(end, end + 4))) continue
      found.push({ trigger: one.trigger, id: one.id, label: one.label, start: at, end })
    }
  }
  return {
    value: clean({
      text: next,
      mentions: [
        ...old.mentions.filter((one) => !hit.includes(one) && one.end <= whole.from),
        // The longest first, so that "Ines Halloran" is not taken for "Ines".
        ...found.sort((a, b) => a.start - b.start || b.end - a.end),
        ...old.mentions
          .filter((one) => !hit.includes(one) && one.start >= whole.to && one.end > whole.from)
          .map((one) => ({ ...one, start: one.start + by, end: one.end + by })),
      ],
    }),
    caret: next === text ? caret : whole.from,
  }
}

export interface Asked {
  trigger: string
  /** What was written after the sign. */
  query: string
  /** Where the sign is, and where the caret. */
  start: number
  end: number
}

/** Longer than any name. Behind it a sign is only a sign. */
const LONGEST = 48

/**
 * What is being asked for at the caret. The sign stands at the start of a word, or an address such
 * as `me@example.com` would open the list. Scripts without spaces have no start of a word.
 */
export function askedAt(
  { text, mentions }: MentionValue,
  caret: number,
  triggers: readonly string[],
): Asked | undefined {
  // Behind a mention begins something new.
  const from = mentions.reduce((most, { start, end }) => (start < caret ? end : most), 0)
  for (let at = caret - 1; at >= Math.max(from, caret - LONGEST); at--) {
    const char = text[at] ?? ''
    if (char === '\n') return undefined
    // A Japanese keyboard writes the wide form of the sign.
    const sign = triggers.find((one) => one === char || one === char.normalize('NFKC'))
    if (sign === undefined) continue
    const before = text[at - 1]
    const starts = before === undefined || !GOES_ON.test(before)
    const query = text.slice(at + 1, caret)
    // Two words are a name. More are a sentence.
    if (!starts || /^\s/.test(query) || (query.match(/\s/g)?.length ?? 0) > 2) return undefined
    return { trigger: sign, query, start: at, end: caret }
  }
  return undefined
}
