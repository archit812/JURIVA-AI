import { start } from './session.js'

try {
  if (await start()) await import('./app.js')
} catch {
  document.querySelector('#app').textContent = 'Could not open Juriva. Quit and reopen the app.'
}
