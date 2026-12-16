import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { DataManager } from './components/DataManager';
import { Icon, type IconName } from './components/Icon';
import { ProjectForm } from './components/ProjectForm';
import { QuickCapture } from './components/QuickCapture';
import { Kbd, Modal } from './components/UI';
import { Dashboard } from './features/Dashboard';
import { IdeasView } from './features/Ideas';
import { LaunchChecklist } from './features/LaunchChecklist';
import { ProjectsView } from './features/Projects';
import { TimeTracker } from './features/TimeTracker';
import { downloadBackup, HubProvider, useHub } from './lib/store';
import { cx, formatTimer, relativeDate } from './lib/utils';
import type { AppView } from './types';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: IconName; shortcut: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', shortcut: 'D' },
  { id: 'projects', label: 'Projects', icon: 'projects', shortcut: 'P' },
  { id: 'ideas', label: 'Idea inbox', icon: 'ideas', shortcut: 'I' },
  { id: 'time', label: 'Time log', icon: 'time', shortcut: 'T' },
  { id: 'launch', label: 'Launch checklist', icon: 'launch', shortcut: 'L' },
];
const VIEW_IDS = NAV_ITEMS.map((item) => item.id);

function initialView(): AppView {
  const hash = window.location.hash.replace('#/', '').replace('#', '') as AppView;
  return VIEW_IDS.includes(hash) ? hash : 'dashboard';
}

export default function App() {
  return <HubProvider><Workspace /></HubProvider>;
}

function Workspace() {
  const { data, persistence, setTheme, stopTimer } = useHub();
  const [view, setView] = useState<AppView>(initialView);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [projectEditor, setProjectEditor] = useState<{ open: boolean; projectId: string | null }>({ open: false, projectId: null });
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const gPressed = useRef(false);
  const gTimer = useRef<number | null>(null);
  const running = data.timeEntries.find((entry) => !entry.endedAt);
  const runningProject = data.projects.find((project) => project.id === running?.projectId);
  const openIdeas = data.ideas.filter((idea) => !idea.convertedTo).length;
  const openTasks = data.tasks.filter((task) => task.status !== 'done' && !data.projects.find((project) => project.id === task.projectId)?.archived).length;

  const notify = useCallback((message: string) => setToast({ id: Date.now(), message }), []);

  const navigate = useCallback((next: AppView) => {
    setView(next);
    if (next === 'projects') setSelectedProjectId(null);
    window.history.replaceState(null, '', `#/${next}`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const openProject = useCallback((id: string) => {
    if (!id) return;
    setSelectedProjectId(id);
    setView('projects');
    window.history.replaceState(null, '', '#/projects');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const openLaunch = useCallback((id: string) => {
    setSelectedProjectId(id);
    setView('launch');
    window.history.replaceState(null, '', '#/launch');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const newProject = useCallback(() => setProjectEditor({ open: true, projectId: null }), []);
  const quickCapture = useCallback(() => setCaptureOpen(true), []);

  useEffect(() => {
    const hashChange = () => setView(initialView());
    window.addEventListener('hashchange', hashChange);
    return () => window.removeEventListener('hashchange', hashChange);
  }, []);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
      const modalOpen = captureOpen || searchOpen || dataOpen || shortcutsOpen || projectEditor.open;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey || modalOpen) return;
      if (event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setCaptureOpen(true);
        return;
      }
      if (event.key === '/' || event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (event.key.toLowerCase() === 'g') {
        gPressed.current = true;
        if (gTimer.current) window.clearTimeout(gTimer.current);
        gTimer.current = window.setTimeout(() => { gPressed.current = false; }, 1200);
        return;
      }
      if (gPressed.current) {
        const destination = NAV_ITEMS.find((item) => item.shortcut.toLowerCase() === event.key.toLowerCase());
        if (destination) {
          event.preventDefault();
          navigate(destination.id);
        }
        gPressed.current = false;
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [captureOpen, searchOpen, dataOpen, shortcutsOpen, projectEditor.open, navigate]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      document.documentElement.style.setProperty('--page-progress', String(Math.min(1, y / max)));
      if (!reduced) {
        document.documentElement.style.setProperty('--hero-copy-y', `${Math.min(80, y * 0.11)}px`);
        document.documentElement.style.setProperty('--hero-orb-y', `${Math.max(-90, y * -0.08)}px`);
        document.documentElement.style.setProperty('--hero-scale', String(1 + Math.min(0.14, y / 4000)));
      }
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [view]);

  const currentNav = NAV_ITEMS.find((item) => item.id === view)!;
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <div className="scroll-progress" aria-hidden="true"><span /></div>
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate('dashboard')} aria-label="Solo Dev Hub dashboard"><span className="brand-mark">S<span>/</span></span><span><b>Solo Dev</b><small>HUB / LOCAL</small></span></button>
        <nav className="main-nav" aria-label="Main navigation">
          <span className="nav-section-label">WORKSPACE</span>
          {NAV_ITEMS.map((item) => <button key={item.id} className={cx(view === item.id && 'active')} onClick={() => navigate(item.id)} aria-current={view === item.id ? 'page' : undefined}><span className="nav-icon"><Icon name={item.icon} size={18} /></span><span>{item.label}</span>{item.id === 'ideas' && openIdeas > 0 ? <b className="nav-count">{openIdeas}</b> : item.id === 'projects' && openTasks > 0 ? <b className="nav-count subtle">{openTasks}</b> : <Kbd>{item.shortcut}</Kbd>}</button>)}
        </nav>
        <div className="sidebar-spacer" />
        {running && <div className="sidebar-timer"><div><span className="live-dot" /><small>FOCUS SESSION</small><button onClick={() => { stopTimer(); notify('Timer stopped and saved.'); }} aria-label="Stop active timer"><Icon name="stop" size={13} /></button></div><button className="sidebar-timer-project" onClick={() => openProject(running.projectId)}>{runningProject?.name ?? 'Unknown project'}</button><b>{formatTimer(now.getTime() - Date.parse(running.startedAt))}</b><p>{running.note || 'Deep work in progress'}</p></div>}
        <div className="sidebar-tools"><button onClick={() => setDataOpen(true)}><Icon name="data" size={16} /><span>Workspace & data</span><Icon name="chevron-right" size={14} /></button><button onClick={() => setShortcutsOpen(true)}><Icon name="keyboard" size={16} /><span>Keyboard shortcuts</span><Kbd>?</Kbd></button></div>
        <div className="local-status"><span className={cx('status-light', persistence === 'error' && 'error')} /><div><b>{persistence === 'saved' ? 'Saved locally' : 'Storage unavailable'}</b><small>{data.projects.length} projects · {data.tasks.length} tasks</small></div><button onClick={() => setTheme(data.settings.theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${data.settings.theme === 'dark' ? 'light' : 'dark'} mode`}><Icon name={data.settings.theme === 'dark' ? 'sun' : 'moon'} size={15} /></button></div>
      </aside>
      <div className="app-frame">
        <header className="topbar">
          <button className="mobile-brand" onClick={() => navigate('dashboard')} aria-label="Dashboard"><span className="brand-mark">S<span>/</span></span><b>Solo Dev Hub</b></button>
          <div className="topbar-context"><span>{currentNav.label}</span>{view === 'projects' && selectedProjectId && <><Icon name="chevron-right" size={12} /><b>{data.projects.find((project) => project.id === selectedProjectId)?.name}</b></>}</div>
          <button className="global-search" onClick={() => setSearchOpen(true)}><Icon name="search" size={16} /><span>Search your workspace…</span><Kbd>⌘ K</Kbd></button>
          <div className="topbar-actions"><button className="icon-button topbar-search-mobile" onClick={() => setSearchOpen(true)} aria-label="Search workspace"><Icon name="search" size={17} /></button><button className="icon-button" onClick={() => { downloadBackup(data); notify('JSON backup downloaded.'); }} aria-label="Export JSON backup" title="Export JSON backup"><Icon name="download" size={17} /></button><button className="icon-button" onClick={() => setDataOpen(true)} aria-label="Workspace and data settings" title="Workspace and data settings"><Icon name="data" size={17} /></button><button className="icon-button theme-topbar" onClick={() => setTheme(data.settings.theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle color theme"><Icon name={data.settings.theme === 'dark' ? 'sun' : 'moon'} size={17} /></button><button className="button primary capture-topbar" onClick={quickCapture}><Icon name="plus" size={16} /><span>Quick capture</span><Kbd>N</Kbd></button></div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {view === 'dashboard' && <Dashboard onNavigate={navigate} onOpenProject={openProject} onOpenLaunch={openLaunch} onNewProject={newProject} onQuickCapture={quickCapture} onOpenData={() => setDataOpen(true)} notify={notify} />}
          {view === 'projects' && <ProjectsView selectedProjectId={selectedProjectId} onSelectProject={setSelectedProjectId} onNewProject={newProject} onEditProject={(id) => setProjectEditor({ open: true, projectId: id })} onOpenLaunch={openLaunch} notify={notify} />}
          {view === 'ideas' && <IdeasView onOpenProject={openProject} onQuickCapture={quickCapture} notify={notify} />}
          {view === 'time' && <TimeTracker selectedProjectId={selectedProjectId} onSelectProject={setSelectedProjectId} onNewProject={newProject} onOpenProject={openProject} notify={notify} />}
          {view === 'launch' && <LaunchChecklist selectedProjectId={selectedProjectId} onSelectProject={setSelectedProjectId} onNewProject={newProject} notify={notify} />}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">{NAV_ITEMS.map((item) => <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => navigate(item.id)}><span><Icon name={item.icon} size={19} />{item.id === 'ideas' && openIdeas > 0 && <i>{openIdeas}</i>}</span><small>{item.id === 'dashboard' ? 'Home' : item.id === 'projects' ? 'Projects' : item.id === 'ideas' ? 'Inbox' : item.id === 'time' ? 'Time' : 'Launch'}</small></button>)}</nav>
      {running && <button className="mobile-running-pill" onClick={() => navigate('time')}><span className="live-dot" /><b>{formatTimer(now.getTime() - Date.parse(running.startedAt))}</b><span>{runningProject?.name}</span></button>}
      <QuickCapture open={captureOpen} onClose={() => setCaptureOpen(false)} onOpenInbox={() => navigate('ideas')} notify={notify} />
      <ProjectForm open={projectEditor.open} projectId={projectEditor.projectId} onClose={() => setProjectEditor({ open: false, projectId: null })} onCreated={openProject} notify={notify} />
      <DataManager open={dataOpen} onClose={() => setDataOpen(false)} notify={notify} />
      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} onOpenProject={openProject} onNavigate={navigate} />
      <Shortcuts open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      {toast && <Toast key={toast.id} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

function SearchPalette({ open, onClose, onOpenProject, onNavigate }: { open: boolean; onClose: () => void; onOpenProject: (id: string) => void; onNavigate: (view: AppView) => void }) {
  const { data } = useHub();
  const [query, setQuery] = useState('');
  useEffect(() => { if (open) setQuery(''); }, [open]);
  const normalized = query.trim().toLowerCase();
  const results = normalized ? [
    ...data.projects.filter((project) => `${project.name} ${project.description} ${project.tags.join(' ')}`.toLowerCase().includes(normalized)).map((project) => ({ id: `project-${project.id}`, kind: 'Project', title: project.name, detail: `${project.status} · ${project.tags.join(', ') || 'No stack tags'}`, icon: 'projects' as IconName, action: () => onOpenProject(project.id) })),
    ...data.tasks.filter((task) => `${task.title} ${task.notes}`.toLowerCase().includes(normalized)).map((task) => ({ id: `task-${task.id}`, kind: 'Task', title: task.title, detail: `${data.projects.find((project) => project.id === task.projectId)?.name ?? 'Unknown'} · ${task.status}`, icon: 'check-circle' as IconName, action: () => onOpenProject(task.projectId) })),
    ...data.ideas.filter((idea) => idea.text.toLowerCase().includes(normalized)).map((idea) => ({ id: `idea-${idea.id}`, kind: idea.kind === 'bug' ? 'Bug' : 'Idea', title: idea.text, detail: `${relativeDate(idea.createdAt)}${idea.convertedTo ? ' · converted' : ' · open'}`, icon: idea.kind === 'bug' ? 'bug' as IconName : 'ideas' as IconName, action: () => onNavigate('ideas') })),
  ].slice(0, 12) : [];
  const select = (action: () => void) => { action(); onClose(); };
  const keyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && results[0]) { event.preventDefault(); select(results[0].action); }
  };
  return <Modal open={open} onClose={onClose} title="Search your workspace" description="Projects, tasks, ideas, and bugs—one quick jump away." size="lg"><div className="palette-search"><Icon name="search" size={20} /><input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={keyDown} placeholder="Type to search…" autoFocus /><Kbd>ESC</Kbd></div>{normalized ? results.length ? <div className="search-results">{results.map((result) => <button key={result.id} onClick={() => select(result.action)}><span className="search-result-icon"><Icon name={result.icon} size={17} /></span><div><b>{result.title}</b><small>{result.detail}</small></div><span>{result.kind}</span><Icon name="arrow-right" size={14} /></button>)}</div> : <div className="palette-empty"><Icon name="search" /><p>No results for “{query}”</p><span>Try a project name, stack tag, task, or captured phrase.</span></div> : <div className="palette-jump"><span className="eyebrow">JUMP TO</span>{NAV_ITEMS.map((item) => <button key={item.id} onClick={() => select(() => onNavigate(item.id))}><Icon name={item.icon} size={17} /><span>{item.label}</span><Kbd>G</Kbd><Kbd>{item.shortcut}</Kbd></button>)}</div>}<div className="palette-footer"><span><Kbd>↵</Kbd> open first result</span><span><Kbd>Tab</Kbd> move through results</span></div></Modal>;
}

function Shortcuts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const groups = [
    { title: 'Global', shortcuts: [['N', 'Capture an idea or bug'], ['/', 'Search the workspace'], ['⌘ / Ctrl + K', 'Search from anywhere'], ['?', 'Open this shortcut guide'], ['Esc', 'Close the active dialog']] },
    { title: 'Navigate', shortcuts: [['G then D', 'Dashboard'], ['G then P', 'Projects'], ['G then I', 'Idea inbox'], ['G then T', 'Time log'], ['G then L', 'Launch checklist']] },
    { title: 'Inside views', shortcuts: [['Enter', 'Save an inbox capture'], ['Shift + Enter', 'New line while capturing'], ['Alt + ← / →', 'Move a focused task between columns'], ['Tab', 'Move through cards and controls']] },
  ];
  return <Modal open={open} onClose={onClose} title="Keep your hands on the keyboard" description="Shortcuts pause while you type or while a dialog is open." size="lg"><div className="shortcut-grid">{groups.map((group) => <section key={group.title}><h3>{group.title}</h3>{group.shortcuts.map(([keys, description]) => <div key={keys}><span>{description}</span><Kbd>{keys}</Kbd></div>)}</section>)}</div><div className="shortcut-note"><Icon name="check-circle" size={16} /><p>Every drag-and-drop task can also be moved with its arrow buttons or Alt + arrow keys.</p></div></Modal>;
}

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => { const timer = window.setTimeout(() => closeRef.current(), 3500); return () => window.clearTimeout(timer); }, []);
  return <div className="toast" role="status"><span><Icon name="check" size={15} /></span><p>{message}</p><button onClick={onClose} aria-label="Dismiss notification"><Icon name="close" size={14} /></button></div>;
}
