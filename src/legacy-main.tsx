import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import VisualNotes from './VisualNotes'
import './index.css'

createRoot(document.getElementById('root')!).render(<StrictMode><VisualNotes /></StrictMode>)
