import type { SyntaxKind } from '../look/syntax'

export interface HighlightToken {
  text: string
  kind: SyntaxKind | 'plain'
}

type Kind = HighlightToken['kind']

interface Seen {
  source: string
  at: number
  /** The last token that was not blank or a comment. */
  last: string
  lastKind: Kind
}

/** A sticky pattern and what its match is. `null` passes, so the next rule is tried. */
type Rule = [RegExp, Kind | ((match: string, seen: Seen) => Kind | null)]

const words = (list: string) => new Set(list.split(' '))
const behind = (seen: Seen) => seen.source.charAt(seen.at - 1)
/** Looked at by place, because slicing the rest of the text for every word would be quadratic. */
const follows = (pattern: RegExp, seen: Seen, length: number) => {
  pattern.lastIndex = seen.at + length
  return pattern.test(seen.source)
}
const CALL = /[ \t]*\(/y
const COLON = /[ \t\r\n]*:/y

const BLOCK_COMMENT: Rule = [/\/\*[\s\S]*?(?:\*\/|$)/y, 'comment']
const SLASH_COMMENT: Rule = [/\/\/[^\n]*/y, (_, seen) => (behind(seen) === ':' ? null : 'comment')]
const HASH_COMMENT: Rule = [/#[^\n]*/y, 'comment']
// A quote with no partner on its line stays plain, so one stray quote cannot colour the rest.
const DOUBLE: Rule = [/"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"/y, 'string']
const SINGLE: Rule = [/'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'/y, 'string']
const NUMBER: Rule = [
  /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z0-9]*/y,
  'number',
]
const SPACE: Rule = [/\s+/y, 'plain']
const PUNCTUATION: Rule = [/[{}()[\];,.:?!=<>+\-*/%&|^~@]/y, 'punctuation']

function word(keywords: ReadonlySet<string>, types: ReadonlySet<string> = new Set()): Rule {
  return [
    /[\p{L}_$][\p{L}\p{N}_$]*/uy,
    (match, seen) => {
      // `a.type` and `x.delete()` are names, not keywords.
      if (keywords.has(match) && behind(seen) !== '.') return 'keyword'
      if (types.has(match)) return 'type'
      if (follows(CALL, seen, match.length)) return 'function'
      return /^\p{Lu}.*\p{Ll}/u.test(match) ? 'type' : 'plain'
    },
  ]
}

const JS_KEYWORDS = words(
  'as async await break case catch class const continue debugger default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of private protected public readonly return satisfies static super switch this throw true try type typeof undefined var void while with yield declare abstract keyof infer namespace override',
)
const TS_TYPES = words('string number boolean unknown never any object symbol bigint')

const REGEX_AFTER = words('return typeof case throw of in new delete void await yield')
const REGEX: Rule = [
  /\/(?![*/\s])(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[dgimsuvy]*/y,
  (_, seen) => {
    // Otherwise it divides, or closes a JSX tag.
    if (seen.last === '' || REGEX_AFTER.has(seen.last)) return 'string'
    return /^[=([{,;:!&|?+\-*%~^>]$/.test(seen.last) ? 'string' : null
  },
]

function script(jsx: boolean): Rule[] {
  // In JSX text an apostrophe follows a letter, as in "don't". A string never does.
  const quoted = ([pattern]: Rule): Rule => [
    pattern,
    (_, seen) => (jsx && /\p{L}/u.test(behind(seen)) ? null : 'string'),
  ]
  return [
    SPACE,
    SLASH_COMMENT,
    BLOCK_COMMENT,
    quoted(DOUBLE),
    quoted(SINGLE),
    [/`[^`\\]*(?:\\[\s\S][^`\\]*)*`/y, 'string'],
    REGEX,
    NUMBER,
    word(JS_KEYWORDS, TS_TYPES),
    PUNCTUATION,
  ]
}

const GO: Rule[] = [
  SPACE,
  SLASH_COMMENT,
  BLOCK_COMMENT,
  DOUBLE,
  SINGLE,
  [/`[^`]*`/y, 'string'],
  NUMBER,
  word(
    words(
      'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false iota',
    ),
    words(
      'bool byte rune string error any int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128',
    ),
  ),
  PUNCTUATION,
]

const RUST: Rule[] = [
  SPACE,
  SLASH_COMMENT,
  BLOCK_COMMENT,
  [/b?r(#*)"[\s\S]*?"\1/y, 'string'],
  [/b?"[^"\\]*(?:\\[\s\S][^"\\]*)*"/y, 'string'],
  [/b?'(?:\\[^'\n]{1,10}|[^'\\\n])'/y, 'string'],
  // A lifetime, which has one quote only.
  [/'[A-Za-z_]\w*/y, 'type'],
  NUMBER,
  [/[A-Za-z_]\w*!(?!=)/y, 'function'],
  word(
    words(
      'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while',
    ),
    words('bool char str u8 u16 u32 u64 u128 usize i8 i16 i32 i64 i128 isize f32 f64'),
  ),
  PUNCTUATION,
]

const PYTHON: Rule[] = [
  SPACE,
  HASH_COMMENT,
  [/(?:[rRbBuUfF]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))/y, 'string'],
  [/(?:\b[rRbBuUfF]{1,2})?"[^"\\\n]*(?:\\[\s\S][^"\\\n]*)*"/y, 'string'],
  [/(?:\b[rRbBuUfF]{1,2})?'[^'\\\n]*(?:\\[\s\S][^'\\\n]*)*'/y, 'string'],
  [
    /@[A-Za-z_][\w.]*/y,
    (_, seen) => (/(?:^|\n)[ \t]*$/.test(lineBefore(seen)) ? 'function' : null),
  ],
  NUMBER,
  word(
    words(
      'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case',
    ),
    words('int str float bool list dict set tuple bytes'),
  ),
  PUNCTUATION,
]

const lineBefore = (seen: Seen) =>
  seen.source.slice(seen.source.lastIndexOf('\n', seen.at - 1) + 1, seen.at)

const SQL_KEYWORDS = words(
  'add all alter and as asc begin between by case check column commit constraint create cross database default delete desc distinct drop else end exists explain false foreign from full grant group having if in index inner insert intersect into is join key left like limit not null offset on or order outer primary references returning right rollback select set table then to transaction true truncate union unique update using values view when where with',
)
const SQL: Rule[] = [
  SPACE,
  [/--[^\n]*/y, 'comment'],
  BLOCK_COMMENT,
  [/'[^']*(?:''[^']*)*'/y, 'string'],
  [/"[^"\n]*"/y, 'plain'],
  NUMBER,
  [
    /[\p{L}_][\p{L}\p{N}_]*/uy,
    (match, seen) => {
      const low = match.toLowerCase()
      if (SQL_KEYWORDS.has(low)) return 'keyword'
      if (
        /^(?:int|integer|bigint|serial|text|varchar|boolean|timestamptz?|date|numeric|uuid|jsonb?|bytea)$/.test(
          low,
        )
      )
        return 'type'
      return follows(CALL, seen, match.length) ? 'function' : 'plain'
    },
  ],
  PUNCTUATION,
]

const BASH_KEYWORDS = words(
  'if then else elif fi for while until do done case esac in function select return exit local export readonly set unset source',
)
/** True where the next word is a command and not an argument. */
const startsCommand = (seen: Seen) =>
  /(?:^|[\n;|&(]|\$\(|\b(?:then|do|else|sudo))[ \t]*$/.test(lineBefore(seen))
const BASH: Rule[] = [
  SPACE,
  [/#[^\n]*/y, (_, seen) => (seen.at === 0 || /[\s;(]/.test(behind(seen)) ? 'comment' : null)],
  [/<<-?[ \t]*(["']?)(\w+)\1[^\n]*(?:\n(?![ \t]*\2(?:\n|$))[^\n]*)*(?:\n[ \t]*\2)?/y, 'string'],
  [/\\[\s\S]/y, 'plain'],
  [/"[^"\\]*(?:\\[\s\S][^"\\]*)*"/y, 'string'],
  [/'[^']*'/y, 'string'],
  [/\$(?:\{[^}\n]*\}|\w+|[#?@*!$-])/y, 'type'],
  [/--?[A-Za-z][\w-]*/y, (_, seen) => (/\s/.test(behind(seen)) ? 'plain' : null)],
  [
    /[A-Za-z_][\w.-]*/y,
    (match, seen) => {
      if (!startsCommand(seen)) return 'plain'
      if (BASH_KEYWORDS.has(match)) return 'keyword'
      return seen.source.charAt(seen.at + match.length) === '=' ? 'plain' : 'function'
    },
  ],
  NUMBER,
  PUNCTUATION,
]

const JSON_RULES: Rule[] = [
  SPACE,
  SLASH_COMMENT,
  BLOCK_COMMENT,
  [DOUBLE[0], (match, seen) => (follows(COLON, seen, match.length) ? 'type' : 'string')],
  [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, 'number'],
  [/\b(?:true|false|null)\b/y, 'keyword'],
  PUNCTUATION,
]

const CSS: Rule[] = [
  SPACE,
  BLOCK_COMMENT,
  DOUBLE,
  SINGLE,
  [/@[\w-]+/y, 'keyword'],
  [/#[\da-fA-F]{3,8}\b/y, 'number'],
  [/-?(?:\d*\.)?\d+(?:%|[a-zA-Z]+)?/y, 'number'],
  [
    /-{0,2}[A-Za-z_][\w-]*/y,
    (match, seen) => {
      if (seen.source.charAt(seen.at + match.length) === '(') return 'function'
      // A property starts a declaration and has space after its colon. `a:hover` has none.
      const starts = seen.last === '' || seen.last === '{' || seen.last === ';'
      return starts && follows(/[ \t]*:\s/y, seen, match.length) ? 'type' : 'plain'
    },
  ],
  PUNCTUATION,
]

/** A quote opens a value only where a value can start, so "it's" stays text. */
const startsValue = (seen: Seen) => /^$|[\s[{,:]/.test(behind(seen))
const YAML: Rule[] = [
  SPACE,
  [HASH_COMMENT[0], (_, seen) => (/^$|\s/.test(behind(seen)) ? 'comment' : null)],
  [DOUBLE[0], (_, seen) => (startsValue(seen) ? 'string' : null)],
  [/'[^'\n]*(?:''[^'\n]*)*'/y, (_, seen) => (startsValue(seen) ? 'string' : null)],
  [/---|\.\.\./y, 'punctuation'],
  [
    /[^\s:#\-[\]{},&*!|>'"%@`][^:#\n[\]{},]*(?=:(?:\s|$))/y,
    (_, seen) => (/(?:^|[{,])[ \t]*(?:-[ \t]+)*$/.test(lineBefore(seen)) ? 'type' : null),
  ],
  [/(?:true|false|null|~)(?=[ \t]*(?:[,\]}\n]|$|#))/y, 'keyword'],
  [/-?\d+(?:\.\d+)?(?=[ \t]*(?:[,\]}\n]|$|#))/y, 'number'],
  [/[&*][\w-]+/y, 'type'],
  [/[[\]{},:|>-]/y, 'punctuation'],
  [/[^\s:#[\]{},"']+/y, 'plain'],
]

function read(source: string, rules: readonly Rule[], out: HighlightToken[]) {
  const seen: Seen = { source, at: 0, last: '', lastKind: 'plain' }
  while (seen.at < source.length) {
    let text = ''
    let kind: Kind = 'plain'
    for (const [pattern, is] of rules) {
      pattern.lastIndex = seen.at
      const match = pattern.exec(source)?.[0]
      if (!match) continue
      const found = typeof is === 'function' ? is(match, seen) : is
      if (found === null) continue
      text = match
      kind = found
      break
    }
    // Nothing knew it. Take one whole character, so the reading always moves on.
    if (!text) text = String.fromCodePoint(source.codePointAt(seen.at) ?? 0)
    push(out, text, kind)
    if (kind !== 'comment' && text.trim()) {
      seen.last = text
      seen.lastKind = kind
    }
    seen.at += text.length
  }
}

/** Joins neighbours of one kind, so there are fewer elements to draw. */
function push(out: HighlightToken[], text: string, kind: Kind) {
  if (!text) return
  const before = out.at(-1)
  if (before?.kind === kind) before.text += text
  else out.push({ text, kind })
}

const TAG = /<!--[\s\S]*?(?:-->|$)|<![^>]*>?|<\/?[A-Za-z][\w:-]*/g
const IN_TAG: Rule[] = [
  SPACE,
  [/"[^"]*"/y, 'string'],
  [/'[^']*'/y, 'string'],
  [/[^\s"'=<>/]+/y, (_, seen) => (seen.last === '=' ? 'string' : 'type')],
  [/[=/>]/y, 'punctuation'],
]
/** To the `>` that ends a tag, passing over quoted values. */
const TAG_REST = /(?:[^<>"']|"[^"]*"|'[^']*')*>?/y

function markup(source: string, out: HighlightToken[]) {
  let at = 0
  TAG.lastIndex = 0
  for (let found = TAG.exec(source); found; found = TAG.exec(source)) {
    const [open] = found
    push(out, source.slice(at, found.index), 'plain')
    at = found.index + open.length
    if (open.startsWith('<!')) push(out, open, 'comment')
    else {
      push(out, open, 'keyword')
      TAG_REST.lastIndex = at
      const rest = TAG_REST.exec(source)?.[0] ?? ''
      read(rest, IN_TAG, out)
      at += rest.length
      const name = /^<(script|style)$/i.exec(open)?.[1]?.toLowerCase()
      if (name && rest.endsWith('>') && !rest.endsWith('/>')) {
        const close = new RegExp(`</${name}`, 'gi')
        close.lastIndex = at
        const end = close.exec(source)?.index ?? source.length
        read(source.slice(at, end), name === 'style' ? CSS : script(false), out)
        at = end
      }
    }
    TAG.lastIndex = at
  }
  push(out, source.slice(at), 'plain')
}

const JS = script(false)
const JSX = script(true)
const LANGUAGES: Record<string, readonly Rule[]> = {
  ts: JS,
  typescript: JS,
  js: JSX,
  javascript: JSX,
  jsx: JSX,
  tsx: JSX,
  json: JSON_RULES,
  css: CSS,
  go: GO,
  golang: GO,
  rust: RUST,
  rs: RUST,
  python: PYTHON,
  py: PYTHON,
  sql: SQL,
  bash: BASH,
  sh: BASH,
  shell: BASH,
  yaml: YAML,
  yml: YAML,
}

/**
 * Colours code without a dependency. The texts, joined, are always the code. It knows words,
 * strings and comments, not grammar. For exact highlighting use Shiki or another real parser and
 * pass its tokens to `highlight` instead.
 *
 * `<CodeBlock highlight={(code) => highlightCode(code, 'ts')} />`
 */
export function highlightCode(code: string, language?: string | undefined): HighlightToken[] {
  const out: HighlightToken[] = []
  const name = language?.toLowerCase() ?? ''
  if (name === 'html' || name === 'xml' || name === 'svg') markup(code, out)
  else if (Object.hasOwn(LANGUAGES, name)) read(code, LANGUAGES[name] ?? [], out)
  else push(out, code, 'plain')
  return out
}
