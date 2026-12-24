/** The bundler fills this in, as React itself needs it too. */
declare const process: { env: { NODE_ENV?: string } }

/** False in a production build, where warnings for developers are left out. */
export const inDevelopment = () => process.env.NODE_ENV !== 'production'
