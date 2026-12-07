import {
  BarChart3,
  CheckSquare,
  ChevronLeft,
  HelpCircle,
  MessageSquare,
  Settings,
  Zap,
} from 'lucide-react'

const navItems = [
  { id: 'tasks', label: 'Tasks', icon: CheckSquare, showCount: true },
  { id: 'chat', label: '1-to-1 Chat', icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export default function Sidebar({
  open,
  onClose,
  activePage,
  onNavigate,
  taskCount,
  onShowHelp,
}) {
  const handleSelect = pageId => {
    onNavigate(pageId)
    onClose()
  }

  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="workspace-switch">
        <div className="workspace-mark"><Zap size={17} fill="currentColor" /></div>
        <div className="workspace-name"><strong>PulseWorks</strong><span>Acme workspace</span></div>
        <button className="icon-button sidebar-collapse" onClick={onClose} aria-label="Close sidebar"><ChevronLeft size={17} /></button>
      </div>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Workspace navigation">
        {navItems.map(({ id, label, icon: Icon, showCount }) => {
          const isActive = activePage === id
          return (
            <button
              key={id}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleSelect(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {showCount && <small>{taskCount}</small>}
            </button>
          )
        })}
      </nav>
      <div className="side-label projects-label">YOUR SPACE</div>
      <div className="project-link"><span className="project-dot purple" /> Product launch <span className="project-count">4</span></div>
      <div className="project-link"><span className="project-dot blue" /> Design system <span className="project-count">7</span></div>
      <div className="project-link"><span className="project-dot orange" /> Marketing <span className="project-count">2</span></div>
      <div className="sidebar-bottom">
        <button
          type="button"
          className="nav-item"
          onClick={() => {
            onShowHelp?.()
            onClose()
          }}
        >
          <HelpCircle size={18} />
          <span>Help &amp; support</span>
        </button>
        <div className="upgrade-card">
          <div className="upgrade-icon"><Zap size={16} /></div>
          <strong>Make work flow.</strong>
          <p>Explore live task metrics and external API insights.</p>
          <button type="button" onClick={() => handleSelect('analytics')}>
            View analytics <span>↗</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
