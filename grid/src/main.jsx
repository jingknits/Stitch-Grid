import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { installElectronFsShim } from './electron/fsShim.js'

// No-op in the browser. In the Electron app, routes the file pickers to
// native dialogs. Runs before render because useGridState feature-detects
// showDirectoryPicker on its first render.
installElectronFsShim()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
