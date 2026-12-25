import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app'
import { open } from './router'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root')
// The address of a page that does not exist is only known here, and its file is the same for all.
const app = (
  <StrictMode>
    <App first={await open(location.pathname)} />
  </StrictMode>
)
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)
