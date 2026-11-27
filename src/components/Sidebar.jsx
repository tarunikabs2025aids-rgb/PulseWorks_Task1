import { LayoutDashboard, CheckSquare, CalendarDays, Users, FolderOpen, Settings, HelpCircle, ChevronLeft, Zap } from 'lucide-react'

const primary = [
  [LayoutDashboard, 'Overview', true],
  [CheckSquare, 'My tasks', false, '12'],
  [CalendarDays, 'Calendar'],
  [Users, 'Team'],
  [FolderOpen, 'Files'],
]
export default function Sidebar({ open, onClose }) {
  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="workspace-switch">
        <div className="workspace-mark"><Zap size={17} fill="currentColor" /></div>
        <div className="workspace-name"><strong>PulseWorks</strong><span>Acme workspace</span></div>
        <button className="icon-button sidebar-collapse" onClick={onClose} aria-label="Close sidebar"><ChevronLeft size={17} /></button>
      </div>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav">
        {primary.map(([Icon, label, active, count]) => <button key={label} className={`nav-item ${active ? 'active' : ''}`} onClick={() => label !== 'Overview' && window.dispatchEvent(new CustomEvent('pulse-nav', { detail: label }))}><Icon size={18} /><span>{label}</span>{count && <small>{count}</small>}</button>)}
      </nav>
      <div className="side-label projects-label">YOUR SPACE</div>
      <div className="project-link"><span className="project-dot purple" /> Product launch <span className="project-count">4</span></div>
      <div className="project-link"><span className="project-dot blue" /> Design system <span className="project-count">7</span></div>
      <div className="project-link"><span className="project-dot orange" /> Marketing <span className="project-count">2</span></div>
      <div className="sidebar-bottom">
        <button className="nav-item"><Settings size={18} /><span>Settings</span></button>
        <button className="nav-item"><HelpCircle size={18} /><span>Help & support</span></button>
        <div className="upgrade-card"><div className="upgrade-icon"><Zap size={16} /></div><strong>Make work flow.</strong><p>Explore what's possible with PulseWorks AI.</p><button onClick={() => alert('Thanks for exploring PulseWorks AI!')}>Explore features <span>↗</span></button></div>
      </div>
    </aside>
  )
}
