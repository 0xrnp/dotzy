type Check = (value: string) => string | undefined

/**
 * The checks of the fields on the page, by their controls. The form of the library asks them, also
 * for fields that nobody has touched. They are no part of the browser's own validity, because any
 * other form would then refuse to be sent, with words of the browser.
 */
export const checks = new WeakMap<Element, Check>()
