import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Conversation, type ConversationMessage } from '.'
import { nextSpeech } from './speech'

const said = (id: string, content: string, rest: Partial<ConversationMessage> = {}) =>
  ({ id, role: 'assistant', content, ...rest }) satisfies ConversationMessage

/** The test browser lays nothing out, so the sizes and the observer are made up here. */
function layout() {
  const sizes = { height: 1000, view: 200 }
  const observers = new Set<() => void>()
  class Observer {
    constructor(private notify: () => void) {}
    observe() {
      observers.add(this.notify)
    }
    unobserve() {}
    disconnect() {
      observers.delete(this.notify)
    }
  }
  vi.stubGlobal('ResizeObserver', Observer)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => sizes.height)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => sizes.view)
  return {
    grow(height: number) {
      sizes.height = height
      act(() => {
        for (const notify of [...observers]) notify()
      })
    },
  }
}

describe('Conversation', () => {
  it('says who wrote each message, and shows markup as text', () => {
    render(
      <Conversation
        label="Support"
        messages={[
          { id: '1', role: 'user', content: 'Hello' },
          said('2', '<img src=x onerror=alert(1)> **hi**'),
        ]}
      />,
    )
    expect(screen.getByRole('region', { name: 'Support' })).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'You: Hello',
      'Assistant: <img src=x onerror=alert(1)> **hi**',
    ])
    expect(document.querySelector('img')).toBeNull()
  })

  it('hands messages to renderContent, and again only when one changes', () => {
    const renderContent = vi.fn((message: ConversationMessage) => <b>{message.content}</b>)
    const view = (content: string) => (
      <Conversation
        label="Support"
        // New objects every time, as an app makes when it maps its own messages.
        messages={[said('1', 'one'), said('2', content, { state: 'streaming' })]}
        renderContent={renderContent}
      />
    )
    const { rerender } = render(view('two'))
    expect(renderContent).toHaveBeenCalledTimes(2)
    rerender(view('two and'))
    expect(renderContent).toHaveBeenCalledTimes(3)
    expect(screen.getByText('two and').tagName).toBe('B')
  })

  it('says that a message failed and can try it again', async () => {
    const onRetry = vi.fn()
    const view = (state: ConversationMessage['state']) => (
      <Conversation
        label="Support"
        messages={[said('1', 'Half an ans', { state })]}
        onRetry={onRetry}
      />
    )
    const { rerender } = render(view('failed'))
    expect(screen.getByRole('listitem').textContent).toContain('failed')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledWith('1')
    // The button is gone now, and the focus must not go with it.
    rerender(view('streaming'))
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Support' }))
  })

  it('shows something when there is nothing', () => {
    render(<Conversation label="Support" messages={[]} empty="Ask anything" />)
    expect(screen.getByText('Ask anything')).toBeTruthy()
  })

  describe('following', () => {
    let page: ReturnType<typeof layout>
    beforeEach(() => {
      page = layout()
    })
    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })
    const region = () => screen.getByRole('region', { name: 'Support' })
    const scrollTo = (top: number) => {
      region().scrollTop = top
      fireEvent.scroll(region())
    }

    it('stays at the end until the reader scrolls up, then waits and counts', async () => {
      const first = [said('1', 'One two', { state: 'streaming' })]
      const { rerender } = render(<Conversation label="Support" messages={first} />)
      page.grow(1000)
      expect(region().scrollTop).toBe(800)
      page.grow(1100)
      expect(region().scrollTop).toBe(900)
      expect(screen.queryByRole('button')).toBeNull()

      scrollTo(890)
      rerender(<Conversation label="Support" messages={[said('1', 'One two three four')]} />)
      page.grow(1200)
      expect(region().scrollTop).toBe(890)
      expect(screen.getByRole('button', { name: '2 new words' })).toBeTruthy()

      rerender(
        <Conversation
          label="Support"
          messages={[said('1', 'One two three four'), said('2', 'More'), said('3', 'And more')]}
        />,
      )
      await userEvent.click(screen.getByRole('button', { name: '2 new messages' }))
      expect(region().scrollTop).toBe(1000)
      expect(screen.queryByRole('button')).toBeNull()
      expect(document.activeElement).toBe(region())
    })

    it('lets go at the first turn of the wheel, before anything has scrolled', () => {
      render(<Conversation label="Support" messages={[said('1', 'One')]} />)
      page.grow(1000)
      fireEvent.wheel(region(), { deltaY: -1 })
      page.grow(1100)
      expect(region().scrollTop).toBe(800)
    })

    it('follows again when the reader comes back to the end', () => {
      render(<Conversation label="Support" messages={[said('1', 'One')]} />)
      page.grow(1000)
      scrollTo(300)
      scrollTo(799)
      page.grow(1300)
      expect(region().scrollTop).toBe(1100)
    })

    it('follows again when the reader sends a message', () => {
      const { rerender } = render(<Conversation label="Support" messages={[said('1', 'One')]} />)
      page.grow(1000)
      scrollTo(300)
      rerender(
        <Conversation
          label="Support"
          messages={[said('1', 'One'), { id: '2', role: 'user', content: 'And?' }]}
        />,
      )
      expect(region().scrollTop).toBe(800)
    })

    it('keeps the place when older messages arrive above it', () => {
      const tops = new Map([['Assistant: One', 40]])
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const top = (tops.get(this.textContent ?? '') ?? 0) - region().scrollTop
        return new DOMRect(0, this === region() ? 0 : top, 0, 0)
      })
      const { rerender } = render(<Conversation label="Support" messages={[said('1', 'One')]} />)
      page.grow(1000)
      scrollTo(10)
      tops.set('Assistant: One', 340)
      rerender(<Conversation label="Support" messages={[said('0', 'Zero'), said('1', 'One')]} />)
      expect(region().scrollTop).toBe(310)
    })
  })

  describe('reading out', () => {
    const heard = () =>
      [...document.querySelectorAll('[aria-live="polite"] p')].map((p) => p.textContent)
    const stream = (content: string, state: ConversationMessage['state'] = 'streaming') => (
      <Conversation label="Support" messages={[said('1', 'Old.'), said('2', content, { state })]} />
    )

    it('says whole sentences once, and never the letters in between', () => {
      const { rerender } = render(<Conversation label="Support" messages={[said('1', 'Old.')]} />)
      expect(heard()).toEqual([])
      rerender(stream('The bui'))
      rerender(stream('The build is slow'))
      expect(heard()).toEqual([])
      rerender(stream('The build is slow. It takes 2.5'))
      expect(heard()).toEqual(['Assistant: The build is slow.'])
      rerender(stream('The build is slow. It takes 2.5 minutes. Tha'))
      rerender(stream('The build is slow. It takes 2.5 minutes. That is all', 'done'))
      expect(heard()).toEqual([
        'Assistant: The build is slow.',
        'It takes 2.5 minutes.',
        'That is all',
      ])
    })

    it('says that a reply failed, and stays quiet about older messages', () => {
      const { rerender } = render(stream('Half an'))
      rerender(stream('Half an ans', 'failed'))
      expect(heard()).toEqual(['ans failed'])
      rerender(
        <Conversation
          label="Support"
          messages={[
            said('0', 'Ancient.'),
            said('1', 'Old.'),
            said('2', 'Half an ans', { state: 'failed' }),
          ]}
        />,
      )
      expect(heard()).toEqual(['ans failed'])
    })
  })
})

describe('nextSpeech', () => {
  it('leaves out Markdown marks and blocks of code', () => {
    const text = '## Fix\nUse **one** database. Run `pnpm test`:\n```\nrm -rf. \n```\nDone.'
    expect(nextSpeech(text, 0, true).text).toBe('Fix Use one database. Run pnpm test: Done.')
  })

  it('waits for the end of a block of code', () => {
    const text = 'Do this.\n```\nfirst line.\nsecond'
    expect(nextSpeech(text, 0, false)).toEqual({ text: 'Do this.', to: 9 })
  })

  it('ends a sentence without a space where the script has none', () => {
    expect(nextSpeech('終わりました。次', 0, false).text).toBe('終わりました。')
  })
})
