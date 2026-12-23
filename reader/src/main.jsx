import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import data from '../../data/text/reader.json'
import App from './App.jsx'
import '@fontsource/goudy-bookletter-1911/latin-400.css'
import '@fontsource/sorts-mill-goudy/latin-400.css'
import '@fontsource/sorts-mill-goudy/latin-400-italic.css'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App data={data} />
  </StrictMode>,
)
