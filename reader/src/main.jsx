import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import data from '../../data/text/reader.json'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App data={data} />
  </StrictMode>,
)
