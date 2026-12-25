import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown, type MarkdownComponents } from '.'

/** The elements themselves, so that only what the text means is compared. */
const plain: MarkdownComponents = {
  ...{ h1: 'h1', h2: 'h2', h3: 'h3', h6: 'h6', p: 'p', blockquote: 'blockquote', hr: 'hr' },
  ...{ pre: 'pre', code: 'code', a: 'a', img: 'img', ul: 'ul', ol: 'ol', li: 'li', table: 'table' },
}
const read = (text: string, streaming?: boolean) =>
  renderToStaticMarkup(createElement(Markdown, { components: plain, streaming }, text))
    .replace(/<link [^>]*>/g, '')
    .replace(/^<div[^>]*>|<\/div>$/g, '')

const table = (head: string, ...rows: string[]) =>
  `<table><thead><tr>${head}</tr></thead>${rows.length > 0 ? `<tbody>${rows.map((row) => `<tr>${row}</tr>`).join('')}</tbody>` : ''}</table>`
const th = (text: string, align = '') =>
  `<th scope="col"${align ? ` style="text-align:${align}"` : ''}>${text}</th>`

/** What GitHub makes of each, as CommonMark and its additions say. */
const EXAMPLES: Record<string, [text: string, html: string][]> = {
  blocks: [
    ['# one\n###### six', '<h1>one</h1><h6>six</h6>'],
    ['#no heading', '<p>#no heading</p>'],
    ['## two ##', '<h2>two</h2>'],
    ['one\n===\n\ntwo\n---', '<h1>one</h1><h2>two</h2>'],
    ['a\nb', '<p>a\nb</p>'],
    ['a  \nb\\\nc', '<p>a<br/>b<br/>c</p>'],
    ['***\n- - -\n___', '<hr/><hr/><hr/>'],
    ['> a\nb\n\nc', '<blockquote><p>a\nb</p></blockquote><p>c</p>'],
    ['> > a', '<blockquote><blockquote><p>a</p></blockquote></blockquote>'],
    ['    a\n\n    b', '<pre><code>a\n\nb</code></pre>'],
    ['```\n<a>\n\n```', '<pre><code>&lt;a&gt;\n</code></pre>'],
    ['~~~js\na\n```\n~~~', '<pre><code class="language-js">a\n```</code></pre>'],
    ['```\nno end', '<pre><code>no end</code></pre>'],
    [
      '```ts title="a b.ts" {2,4-5}\nx\n```',
      '<pre><code class="language-ts" data-title="a b.ts" data-lines="2,4-5">x</code></pre>',
    ],
  ],
  lists: [
    ['- a\n- b', '<ul><li>a</li><li>b</li></ul>'],
    ['- a\n\n- b', '<ul><li><p>a</p></li><li><p>b</p></li></ul>'],
    ['- a\n* b', '<ul><li>a</li></ul><ul><li>b</li></ul>'],
    ['3. a\n4. b', '<ol start="3"><li>a</li><li>b</li></ol>'],
    ['a\n1. b', '<p>a</p><ol><li>b</li></ol>'],
    ['a\n2. b', '<p>a\n2. b</p>'],
    ['- a\n  - b\n    - c', '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li></ul>'],
    ['- a\n\n  b', '<ul><li><p>a</p><p>b</p></li></ul>'],
    ['- > a\n- # b', '<ul><li><blockquote><p>a</p></blockquote></li><li><h1>b</h1></li></ul>'],
    ['1986\\. A year', '<p>1986. A year</p>'],
  ],
  words: [
    ['*a* _b_ **c** __d__', '<p><em>a</em> <em>b</em> <strong>c</strong> <strong>d</strong></p>'],
    ['***a***', '<p><em><strong>a</strong></em></p>'],
    ['**a *b* c**', '<p><strong>a <em>b</em> c</strong></p>'],
    ['snake_case_name 2 * 3 * 4', '<p>snake_case_name 2 * 3 * 4</p>'],
    ['*a', '<p>*a</p>'],
    ['**a*', '<p>*<em>a</em></p>'],
    ['~~a~~ ~b~ ~~~', '<p><del>a</del> <del>b</del> ~~~</p>'],
    ['`a` ``b`c`` ` d `', '<p><code>a</code> <code>b`c</code> <code>d</code></p>'],
    ['`*a*` *b`*`', '<p><code>*a*</code> *b<code>*</code></p>'],
    ['\\*a\\* \\q', '<p>*a* \\q</p>'],
    ['&copy; &amp; &#35; &nope;', '<p>© &amp; # &amp;nope;</p>'],
  ],
  links: [
    ['[a](/b "c")', '<p><a href="/b" title="c">a</a></p>'],
    ['[*a* `b`](c)', '<p><a href="c"><em>a</em> <code>b</code></a></p>'],
    ['[a](b(c)d)', '<p><a href="b(c)d">a</a></p>'],
    ['[a](b c)', '<p>[a](b c)</p>'],
    ['[a [b](c)](d)', '<p>[a <a href="c">b</a>](d)</p>'],
    [
      '[a][B] [b][] [b]\n\n[b]: /c',
      `<p>${'<a href="/c">a</a> <a href="/c">b</a> <a href="/c">b</a>'}</p>`,
    ],
    ['[b]\n\n[b]: /one\n[b]: /two', '<p><a href="/one">b</a></p>'],
    ['[b]', '<p>[b]</p>'],
    ['<https://a.example/b>', '<p><a href="https://a.example/b">https://a.example/b</a></p>'],
    ['<me@a.example>', '<p><a href="mailto:me@a.example">me@a.example</a></p>'],
    ['See www.a.example.', '<p>See <a href="http://www.a.example">www.a.example</a>.</p>'],
    ['(https://a.example/b)', '<p>(<a href="https://a.example/b">https://a.example/b</a>)</p>'],
    ['![a *b*](/c.png)', '<p><img src="/c.png" alt="a b"/></p>'],
    ['[![a](/b.png)](/c)', '<p><a href="/c"><img src="/b.png" alt="a"/></a></p>'],
  ],
  tables: [
    ['|a|b|\n|-|-|\n|c|d|', table(th('a') + th('b'), '<td>c</td><td>d</td>')],
    ['a|b\n-|-', table(th('a') + th('b'))],
    [
      '|a|b|\n|:-:|-:|\n|c|',
      table(
        th('a', 'center') + th('b', 'right'),
        '<td style="text-align:center">c</td><td style="text-align:right"></td>',
      ),
    ],
    ['|a|\n|-|\n|b|c|', table(th('a'), '<td>b</td>')],
    ['|a|\n|-|\n|`b\\|c`|', table(th('a'), '<td><code>b|c</code></td>')],
    ['|a|\n|-|\n|b<br>c|', table(th('a'), '<td>b<br/>c</td>')],
    ['|a|b|\n|-|', '<p>|a|b|\n|-|</p>'],
  ],
  html: [
    ['a <b>c</b>', '<p>a &lt;b&gt;c&lt;/b&gt;</p>'],
    ['a < b > c', '<p>a &lt; b &gt; c</p>'],
    ['<!-- a -->', '<p class="dz-markdown-html">&lt;!-- a --&gt;</p>'],
  ],
}

describe.each(Object.entries(EXAMPLES))('%s', (_, examples) => {
  it.each(examples)('%j', (text, html) => {
    expect(read(text)).toBe(html)
    expect(read(text, false)).toBe(html)
  })
})
