// Writes src/look/themes.css. Run `pnpm themes` after changing a palette.
//
// Each palette is the scheme's own published colours. Text colours that are too faint to read on
// their background (below 4.5:1) are moved in lightness only, just far enough to pass, and the
// original is kept in a comment beside them.
import { writeFileSync } from 'node:fs'

const keys = [
  'ground',
  'raised',
  'line',
  'ink',
  'quiet',
  'faint',
  'accent',
  'hot',
  'strain',
  'good',
  'keyword',
  'string',
  'function',
  'number',
  'type',
  'comment',
]
const row = (text) =>
  Object.fromEntries(
    text
      .trim()
      .split(/\s+/)
      .map((hex, i) => [keys[i], `#${hex}`]),
  )

//            ground raised line   ink    quiet  faint  accent hot    strain good   keywrd string functn number type   comment
const palettes = {
  ink: {
    dark: row(
      '0c0b0c 171516 2a2728 f4f0ea a8a29a 7a746e f4f0ea ff4b3e ffb59e a9d8b0 f4f0ea d9c9a8 f4f0ea ffb59e c9c2f0 a8a29a',
    ),
    light: row(
      'fcfcfa f0f0ed dad8d3 171415 5d5855 85807c 171415 d0241a a34a08 2c7a44 171415 6d5410 171415 a34a08 4b3f8f 5d5855',
    ),
  },
  petrol: {
    dark: row(
      '0b1a1d 12292d 24403f eaf2ee 8ea7a6 6b8988 7fd8d0 ff6581 ffd069 8fe0a8 7fd8d0 ffd069 a8c8ff ffb38a c4b5fd 8ea7a6',
    ),
    light: row(
      'f6faf8 e7efec cddbd7 0f272b 52696a 7d9190 0b6b70 c5163f 865500 24743c 0b6b70 865500 1f5fa8 a34a08 6442a8 52696a',
    ),
  },
  iris: {
    dark: row(
      '14101f 1e182d 30274a efeafb a99fc4 7d7299 b08cff ff5c7c ffc46b 7ee0a8 b08cff ffc46b 8fb8ff ff9e7a 7fd8e8 a99fc4',
    ),
    light: row(
      'fbf9ff f1ecfb ddd4ef 1f1633 645a7d 8d83a6 6a3de8 cf1d47 9a5200 1c7a45 6a3de8 9a5200 2a5fd0 b8420f 0b7285 645a7d',
    ),
  },
  catppuccin: {
    dark: row(
      '1e1e2e 282839 313244 cdd6f4 a6adc8 7f849c cba6f7 f38ba8 fab387 a6e3a1 cba6f7 a6e3a1 89b4fa fab387 f9e2af 9399b2',
    ),
    light: row(
      'eff1f5 e6e9ef ccd0da 4c4f69 6c6f85 8c8fa1 8839ef d20f39 fe640b 40a02b 8839ef 40a02b 1e66f5 fe640b df8e1d 7c7f93',
    ),
  },
  'tokyo-night': {
    dark: row(
      '1a1b26 22243a 292e42 c0caf5 a9b1d6 737aa2 7aa2f7 f7768e e0af68 9ece6a bb9af7 9ece6a 7aa2f7 ff9e64 7dcfff 565f89',
    ),
    light: row(
      'e1e2e7 d0d5e3 c4c8da 3760bf 6172b0 68709a 2e7de9 c64343 8c6c3e 587539 9854f1 587539 2e7de9 b15c00 007197 848cb5',
    ),
  },
  'rose-pine': {
    dark: row(
      '191724 1f1d2e 26233a e0def4 908caa 6e6a86 c4a7e7 eb6f92 f6c177 9ccfd8 31748f f6c177 ebbcba ebbcba 9ccfd8 6e6a86',
    ),
    light: row(
      'faf4ed fffaf3 f2e9e1 575279 797593 9893a5 907aa9 b4637a ea9d34 286983 286983 ea9d34 d7827e d7827e 56949f 9893a5',
    ),
  },
  gruvbox: {
    dark: row(
      '282828 32302f 504945 ebdbb2 bdae93 928374 fe8019 fb4934 fabd2f b8bb26 fb4934 b8bb26 8ec07c d3869b fabd2f 928374',
    ),
    light: row(
      'fbf1c7 f2e5bc d5c4a1 3c3836 665c54 928374 af3a03 9d0006 b57614 79740e 9d0006 79740e 427b58 8f3f71 b57614 928374',
    ),
  },
  dracula: {
    dark: row(
      '282a36 343746 44475a f8f8f2 bcc2d8 6272a4 bd93f9 ff5555 ffb86c 50fa7b ff79c6 f1fa8c 50fa7b bd93f9 8be9fd 6272a4',
    ),
    light: row(
      'fffbeb f5f0dc cfcfde 1f1f1f 6c664b 8f8a72 644ac9 cb3a2a a34d14 14710a a3144d 846e15 14710a 644ac9 036a96 6c664b',
    ),
  },
  nord: {
    dark: row(
      '2e3440 3b4252 4c566a eceff4 d8dee9 7b88a1 88c0d0 bf616a ebcb8b a3be8c 81a1c1 a3be8c 88c0d0 b48ead 8fbcbb 616e88',
    ),
    light: row(
      'eceff4 e5e9f0 d8dee9 2e3440 4c566a 7b88a1 5e81ac bf616a d08770 a3be8c 5e81ac a3be8c 88c0d0 b48ead 8fbcbb 616e88',
    ),
  },
  everforest: {
    dark: row(
      '2d353b 343f44 475258 d3c6aa 9da9a0 7a8478 a7c080 e67e80 dbbc7f a7c080 e67e80 dbbc7f a7c080 d699b6 7fbbb3 859289',
    ),
    light: row(
      'fdf6e3 f4f0d9 e0dcc7 5c6a72 829181 939f91 8da101 f85552 dfa000 8da101 f85552 dfa000 8da101 df69ba 3a94c5 939f91',
    ),
  },
  kanagawa: {
    dark: row(
      '1f1f28 2a2a37 363646 dcd7ba c8c093 727169 7e9cd8 e46876 e6c384 98bb6c 957fb8 98bb6c 7e9cd8 d27e99 7aa89f 727169',
    ),
    light: row(
      'f2ecbc e7dba0 d5cea3 545464 716e61 8a8980 4d699b c84053 cc6d00 6f894e 624c83 6f894e 4d699b b35b79 597b75 716e61',
    ),
  },
}

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const gamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map(linear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Moves a colour's lightness in Oklab, keeping its hue. */
function shift(hex, by) {
  const [r, g, b] = rgb(hex).map(linear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s + by
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const l3 = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m3 = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s3 = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const out = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ]
  const byte = (v) => Math.round(Math.min(1, Math.max(0, gamma(Math.max(0, v)))) * 255)
  return `#${out.map((v) => byte(v).toString(16).padStart(2, '0')).join('')}`
}

const surfaces = new Set(['ground', 'raised', 'line', 'faint'])
const code = new Set(['ink', 'quiet', 'keyword', 'string', 'function', 'number', 'type', 'comment'])
/** How much `good` is in the background of an added line of code. The same as in code-block.css. */
const ADDED = 0.08
const mix = (a, b, share) =>
  `#${[1, 3, 5]
    .map((i) => {
      const [x, y] = [a, b].map((hex) => Number.parseInt(hex.slice(i, i + 2), 16))
      return Math.round(x * share + y * (1 - share))
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
/** Everything that text of this kind stands on. `line` is behind what is hovered. */
function under(key, palette, good) {
  const all = [palette.ground, palette.raised]
  if (key === 'ink') all.push(palette.line)
  if (code.has(key)) all.push(mix(good, palette.ground, ADDED))
  return all
}
let moved = 0
function readable(palette, dark) {
  const notes = {}
  const settle = (key, good) => {
    const hex = palette[key]
    const behind = under(key, palette, good)
    let color = hex
    for (let step = 1; step < 90 && behind.some((one) => contrast(color, one) < 4.5); step++) {
      color = shift(hex, (dark ? 0.01 : -0.01) * step)
    }
    if (color !== hex) {
      notes[key] = hex
      moved++
    }
    return color
  }
  const good = settle('good', palette.good)
  const fixed = Object.fromEntries(
    Object.keys(palette).map((key) => [
      key,
      surfaces.has(key) ? palette[key] : key === 'good' ? good : settle(key, good),
    ]),
  )
  return { fixed, notes }
}

const blocks = Object.entries(palettes).map(([name, { light, dark }]) => {
  const l = readable(light, false)
  const d = readable(dark, true)
  const lines = keys.map((key) => {
    const was = [
      l.notes[key] && `light was ${l.notes[key]}`,
      d.notes[key] && `dark was ${d.notes[key]}`,
    ].filter(Boolean)
    return `    --dw-${key}: light-dark(${l.fixed[key]}, ${d.fixed[key]});${was.length ? ` /* ${was.join(', ')} */` : ''}`
  })
  const selector = name === 'ink' ? ':root, [data-dw-theme="ink"]' : `[data-dw-theme="${name}"]`
  return `  :where(${selector}) {\n${lines.join('\n')}\n  }`
})

const properties = keys
  .map(
    (key) =>
      `@property --dw-${key} {\n  syntax: "<color>";\n  inherits: true;\n  initial-value: ${palettes.ink.dark[key]};\n}`,
  )
  .join('\n')

writeFileSync(
  new URL('../src/look/themes.css', import.meta.url),
  `/* Written by scripts/themes.mjs. Change the palettes there and run \`pnpm themes\`. */

/* Typed, so \`light-dark()\` and \`var()\` are resolved before a canvas reads them. */
${properties}

@layer dotwork {
  :where([data-dw-mode="light"]) {
    color-scheme: light;
  }
  :where([data-dw-mode="dark"]) {
    color-scheme: dark;
  }
  :where([data-dw-mode="system"]) {
    color-scheme: light dark;
  }

${blocks.join('\n\n')}
}
`,
)
console.log(
  `${Object.keys(palettes).length} themes in light and dark, ${moved} text colours moved to reach 4.5:1`,
)
