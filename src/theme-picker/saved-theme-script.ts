import type { Motion } from '../engine/wire'
import type { Mode } from '../look/theme'

export const STORAGE_KEY = 'dotwork-theme'
export const MODES: readonly string[] = ['light', 'dark', 'system'] satisfies Mode[]
export const MOTIONS: readonly string[] = ['lively', 'calm', 'off'] satisfies Motion[]

/**
 * Script text that puts the saved theme on the page before the first paint, so that a page made on
 * a server does not flash in the wrong colours. Use the same `storageKey` as `useSavedTheme`.
 *
 * It changes the closest `<Dotwork>` around it, or else `<html>`.
 *
 * Next.js: put it first inside the provider, in the client component that has the hook, and use
 * that component in `app/layout.tsx`.
 *
 * ```tsx
 * 'use client'
 * export function Site({ children }: { children: React.ReactNode }) {
 *   const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
 *   return (
 *     <Dotwork {...saved.provider}>
 *       <script>{savedThemeScript()}</script>
 *       {children}
 *     </Dotwork>
 *   )
 * }
 * ```
 *
 * A plain page, also one that React fills in later: give `<html>` the defaults, and
 * write the text into a script in the head when you build the page. It must not be `defer`,
 * `async` or a module, because those run too late.
 *
 * ```html
 * <html data-dw data-dw-theme="petrol" data-dw-mode="system">
 *   <head><script>…the text…</script></head>
 * ```
 *
 * With a content security policy, give the script your nonce, or allow the hash of its text.
 */
export function savedThemeScript({
  storageKey = STORAGE_KEY,
}: {
  storageKey?: string | undefined
} = {}): string {
  // `</script>` inside a script ends it, wherever it stands.
  const key = JSON.stringify(storageKey).replaceAll('<', '\\u003c')
  return `(function(){try{var c=JSON.parse(localStorage.getItem(${key}))||{},s=document.currentScript,e=s&&s.closest("[data-dw]")||document.documentElement;if(typeof c.theme=="string")e.setAttribute("data-dw-theme",c.theme);if(/^(${MODES.join('|')})$/.test(c.mode))e.setAttribute("data-dw-mode",c.mode);if(/^(${MOTIONS.join('|')})$/.test(c.motion))e.setAttribute("data-dw-motion",c.motion)}catch(_){}})()`
}
