import { StrictMode, Component } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

class ErrorBoundary extends Component {
  state = { hasError: false, error: null }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error) {
    console.error('App error:', error)
  }

  render() {
    if (this.state.hasError && this.state.error) {
      const errMsg = this.state.error?.message ?? String(this.state.error ?? 'Неизвестная ошибка');
      return (
        <div style={{ padding: 24, fontFamily: 'sans-serif', color: '#c00', background: '#fff', minHeight: '100%' }}>
          <h2 style={{ marginBottom: 12 }}>Ошибка приложения</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{errMsg}</pre>
        </div>
      )
    }
    return this.props.children
  }
}

const rootEl = document.getElementById('root')
if (!rootEl) {
  document.body.innerHTML = '<div style="padding:24px;font-family:sans-serif;color:#c00;">Ошибка: не найден элемент #root</div>'
} else {
  // #region agent log
  try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'main.jsx:beforeCreateRoot',message:'main before createRoot',data:{},timestamp:Date.now(),hypothesisId:'H2'})}).catch(()=>{}); } catch(_) {}
  // #endregion
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
    // #region agent log
    try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'main.jsx:afterRender',message:'main render done',data:{},timestamp:Date.now(),hypothesisId:'H2'})}).catch(()=>{}); } catch(_) {}
    // #endregion
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // #region agent log
    try { fetch('http://127.0.0.1:7490/ingest/7402b328-befc-4514-9470-53dad746c64c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'acdde9'},body:JSON.stringify({sessionId:'acdde9',location:'main.jsx:catch',message:'main catch',data:{msg},timestamp:Date.now(),hypothesisId:'H2'})}).catch(()=>{}); } catch(_) {}
    // #endregion
    rootEl.innerHTML = `<div style="padding:24px;font-family:sans-serif;color:#c00;white-space:pre-wrap;">Не удалось запустить приложение:\n${msg}</div>`
    console.error(err)
  }
}
