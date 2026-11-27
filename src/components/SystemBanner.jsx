import { useEffect, useState } from 'react'
import { Activity, ShieldCheck, Sparkles } from 'lucide-react'

export default function SystemBanner() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <section className="system-banner">
      <div className="banner-glow" />
      <div className="banner-content">
        <div className="banner-icon"><Sparkles size={18} /></div>
        <div>
          <div className="banner-eyebrow"><span className="live-dot" /> WORKSPACE SYSTEMS OPERATIONAL</div>
          <h2>Your team, in sync.</h2>
          <p>One secure space to move work forward with clarity.</p>
        </div>
      </div>
      <div className="banner-meta">
        <div className="secure-label"><ShieldCheck size={15} /> Secure workspace</div>
        <div className="banner-time"><Activity size={14} /> {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</div>
      </div>
    </section>
  )
}
