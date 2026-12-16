import { useEffect, useMemo, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Badge, Kbd, ProgressBar } from '../components/UI';
import { useHub } from '../lib/store';
import { addDays, cx, entryMsInRange, formatHours, formatTimer, projectLastActivity, relativeDate, startOfWeek } from '../lib/utils';
import type { AppView } from '../types';

interface DashboardProps {
  onNavigate: (view: AppView) => void;
  onOpenProject: (id: string) => void;
  onOpenLaunch: (id: string) => void;
  onNewProject: () => void;
  onQuickCapture: () => void;
  onOpenData: () => void;
  notify: (message: string) => void;
}

export function Dashboard(props: DashboardProps) {
  const { data } = useHub();
  if (!data.projects.length) return <WelcomeScene {...props} />;
  return <CommandDashboard {...props} />;
}

function WelcomeScene({ onNewProject, onQuickCapture, onOpenData, notify }: DashboardProps) {
  const { data, loadSampleData } = useHub();
  const totallyEmpty = !data.ideas.length && !data.tasks.length && !data.timeEntries.length;
  return (
    <div className="welcome-scene">
      <div className="welcome-grid" /><div className="welcome-glow one" /><div className="welcome-glow two" />
      <div className="orbit-art" aria-hidden="true"><div className="orbit orbit-one"><i /><i /><i /></div><div className="orbit orbit-two"><i /><i /></div><div className="orbit-core"><span>S/</span></div><span className="orbit-label label-one">BUILD</span><span className="orbit-label label-two">SHIP</span><span className="orbit-label label-three">REPEAT</span></div>
      <div className="welcome-copy">
        <div className="welcome-kicker mask-reveal"><span><i /> YOUR WORKSPACE, YOUR RULES</span></div>
        <h1 aria-label="One hub. Every side quest."><span className="headline-mask"><span>One hub.</span></span><span className="headline-mask accent"><span>Every side quest.</span></span></h1>
        <p className="welcome-lead">Projects, tasks, half-formed ideas, and the hours behind them—finally in one calm place. No account. No noise. Just your next move.</p>
        <div className="welcome-actions"><button className="button primary large" onClick={onNewProject}><Icon name="plus" size={18} /> Create your first project <Icon name="arrow-right" size={17} /></button><button className="button glass large" onClick={onQuickCapture}><Kbd>N</Kbd> Capture an idea</button></div>
        <div className="welcome-secondary">{totallyEmpty && <button onClick={() => { loadSampleData(); notify('Sample workspace loaded. Make it yours.'); }}><Icon name="spark" size={14} /> Explore with sample data</button>}<button onClick={onOpenData}><Icon name="upload" size={14} /> Restore a JSON backup</button></div>
      </div>
      <div className="welcome-foot"><div><Icon name="projects" /><span><b>Project command</b><small>Boards, stacks & status</small></span></div><div><Icon name="time" /><span><b>Honest time</b><small>Persistent timers & weekly totals</small></span></div><div><Icon name="launch" /><span><b>Confident launches</b><small>A reusable pre-flight system</small></span></div><span className="local-first"><i /> LOCAL-FIRST · AUTOSAVED</span></div>
    </div>
  );
}

function CommandDashboard({ onNavigate, onOpenProject, onOpenLaunch, onNewProject, onQuickCapture, notify }: DashboardProps) {
  const { data, startTimer, stopTimer } = useHub();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  const activeProjects = data.projects.filter((project) => !project.archived);
  const running = data.timeEntries.find((entry) => !entry.endedAt);
  const runningProject = data.projects.find((project) => project.id === running?.projectId);
  const weekStart = startOfWeek(now, data.settings.weekStartsOn);
  const weekEnd = addDays(weekStart, 7);
  const previousStart = addDays(weekStart, -7);
  const weekly = activeProjects.map((project) => {
    const entries = data.timeEntries.filter((entry) => entry.projectId === project.id);
    return { project, ms: entries.reduce((sum, entry) => sum + entryMsInRange(entry, weekStart, weekEnd, now), 0), previousMs: entries.reduce((sum, entry) => sum + entryMsInRange(entry, previousStart, weekStart, now), 0) };
  }).sort((a, b) => b.ms - a.ms);
  const weekMs = weekly.reduce((sum, item) => sum + item.ms, 0);
  const previousMs = weekly.reduce((sum, item) => sum + item.previousMs, 0);
  const maxHours = Math.max(...weekly.map((item) => item.ms), 1);
  const openTasks = data.tasks.filter((task) => task.status !== 'done' && activeProjects.some((project) => project.id === task.projectId));
  const threshold = data.settings.staleAfterDays * 86400000;
  const attention = activeProjects.map((project) => ({ project, lastActivity: projectLastActivity(project, data), open: openTasks.filter((task) => task.projectId === project.id).length })).filter((item) => now.getTime() - item.lastActivity >= threshold).sort((a, b) => a.lastActivity - b.lastActivity);
  const inbox = data.ideas.filter((idea) => !idea.convertedTo).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateLabel = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const dayTotals = Array.from({ length: 7 }, (_, index) => {
    const start = addDays(weekStart, index); const end = addDays(start, 1);
    return data.timeEntries.reduce((sum, entry) => sum + entryMsInRange(entry, start, end, now), 0);
  });
  const maxDay = Math.max(...dayTotals, 1);
  const recent = useMemo(() => {
    const items: Array<{ id: string; at: string; projectId?: string; icon: IconName; text: string; detail: string }> = [];
    data.tasks.forEach((task) => {
      const project = data.projects.find((item) => item.id === task.projectId);
      if (project && !project.archived) items.push({ id: `task-${task.id}-${task.updatedAt}`, at: task.updatedAt, projectId: project.id, icon: task.status === 'done' ? 'check-circle' : 'projects', text: task.status === 'done' ? 'Task completed' : task.createdAt === task.updatedAt ? 'Task captured' : `Task moved to ${task.status}`, detail: task.title });
    });
    data.timeEntries.forEach((entry) => {
      const project = data.projects.find((item) => item.id === entry.projectId);
      if (project && !project.archived) items.push({ id: `time-${entry.id}`, at: entry.endedAt ?? entry.startedAt, projectId: project.id, icon: 'time', text: entry.endedAt ? 'Focus session logged' : 'Timer running', detail: entry.note || project.name });
    });
    data.ideas.forEach((idea) => items.push({ id: `idea-${idea.id}`, at: idea.createdAt, projectId: idea.projectId ?? undefined, icon: idea.kind === 'bug' ? 'bug' : 'ideas', text: idea.kind === 'bug' ? 'Bug captured' : 'Idea captured', detail: idea.text }));
    data.checklists.forEach((list) => {
      const project = data.projects.find((item) => item.id === list.projectId);
      if (project && !project.archived) items.push({ id: `check-${list.projectId}-${list.updatedAt}`, at: list.updatedAt, projectId: project.id, icon: 'launch', text: 'Launch checklist updated', detail: `${list.items.filter((item) => item.done).length} of ${list.items.length} checks complete` });
    });
    return items.filter((item) => Number.isFinite(Date.parse(item.at))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 7);
  }, [data.tasks, data.timeEntries, data.ideas, data.checklists, data.projects]);
  const sortedProjects = [...activeProjects].sort((a, b) => projectLastActivity(b, data) - projectLastActivity(a, data));

  return (
    <div className="dashboard-page page-enter">
      <section className="command-hero">
        <div className="hero-grid" /><div className="hero-noise" /><div className="hero-orb" />
        <div className="command-copy"><div className="command-date"><i />{dateLabel}<span>LOCAL WORKSPACE</span></div><h1><span>{greeting},</span><strong>maker.</strong></h1><p>{attention.length ? `${attention.length} project${attention.length === 1 ? ' has' : 's have'} gone quiet.` : 'Everything has a pulse.'} {openTasks.length ? `${openTasks.length} open task${openTasks.length === 1 ? ' is' : 's are'} waiting for a next move.` : 'Your task boards are clear.'}</p><div className="command-actions"><button className="button primary" onClick={onNewProject}><Icon name="plus" size={16} /> New project</button><button className="button glass" onClick={onQuickCapture}><Kbd>N</Kbd> Quick capture</button></div></div>
        <div className="command-visual">
          <div className="week-visual-heading"><span>THIS WEEK</span><b>{formatHours(weekMs)}<small> hrs</small></b><em className={weekMs >= previousMs ? 'positive' : ''}>{previousMs ? `${weekMs >= previousMs ? '↑' : '↓'} ${formatHours(Math.abs(weekMs - previousMs))}h vs last` : 'Start your first session'}</em></div>
          <div className="hero-day-bars">{dayTotals.map((ms, index) => <div key={index} className={cx(addDays(weekStart, index).toDateString() === now.toDateString() && 'today')}><span className="bar-value">{ms ? formatHours(ms) : ''}</span><div><i style={{ height: `${Math.max(ms ? 5 : 1, (ms / maxDay) * 100)}%` }} /></div><small>{addDays(weekStart, index).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</small></div>)}</div>
          <button className={cx('hero-timer', running && 'running')} onClick={() => { if (running) { stopTimer(); notify('Timer stopped and saved.'); } else onNavigate('time'); }}><span className="hero-timer-icon"><Icon name={running ? 'stop' : 'play'} size={17} /></span><span><small>{running ? 'CURRENT SESSION' : 'TIME TRACKER'}</small><b>{running ? runningProject?.name : 'Ready to focus?'}</b></span><strong>{running ? formatTimer(now.getTime() - Date.parse(running.startedAt)) : 'Start'} </strong><Icon name="arrow-right" size={15} /></button>
        </div>
        <div className="hero-scroll-cue"><span>SCROLL FOR YOUR BRIEFING</span><i /></div>
      </section>
      <div className="dashboard-content">
        <section className="metric-grid" aria-label="Workspace summary">
          <button className="metric-card" onClick={() => onNavigate('time')}><span className="metric-icon lime"><Icon name="time" /></span><div><small>This week</small><b>{formatHours(weekMs)}<em> hrs</em></b><span>{previousMs ? `${weekMs >= previousMs ? '+' : '−'}${formatHours(Math.abs(weekMs - previousMs))}h from last week` : 'Across all active projects'}</span></div></button>
          <button className="metric-card" onClick={() => onNavigate('projects')}><span className="metric-icon violet"><Icon name="check-circle" /></span><div><small>Open tasks</small><b>{openTasks.length}</b><span>{data.tasks.filter((task) => task.status === 'doing').length} currently in motion</span></div></button>
          <button className={cx('metric-card', attention.length > 0 && 'needs-attention')} onClick={() => document.getElementById('attention-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><span className="metric-icon orange"><Icon name="warning" /></span><div><small>Needs attention</small><b>{attention.length}</b><span>Quiet for {data.settings.staleAfterDays}+ days</span></div></button>
          <button className="metric-card" onClick={() => onNavigate('projects')}><span className="metric-icon teal"><Icon name="projects" /></span><div><small>Active projects</small><b>{activeProjects.length}</b><span>{activeProjects.filter((project) => project.status === 'building').length} building · {activeProjects.filter((project) => project.status === 'launched').length} launched</span></div></button>
        </section>
        <div className="dashboard-grid">
          <section className="dash-panel attention-panel" id="attention-panel"><div className="dash-panel-heading"><div><span className="eyebrow">A gentle nudge</span><h2>Needs your attention</h2></div><Badge tone={attention.length ? 'orange' : 'teal'}>{attention.length ? `${attention.length} quiet` : 'All active'}</Badge></div>{attention.length ? <div className="attention-list">{attention.slice(0, 5).map(({ project, lastActivity, open }) => <button key={project.id} onClick={() => onOpenProject(project.id)}><div className="attention-project-mark" style={{ '--project-color': project.color } as React.CSSProperties}>{project.name.slice(0, 1)}</div><div><b>{project.name}</b><p>Last activity {relativeDate(new Date(lastActivity).toISOString(), now)} · {open} open task{open === 1 ? '' : 's'}</p></div><span>{Math.floor((now.getTime() - lastActivity) / 86400000)}d<small>quiet</small></span><Icon name="chevron-right" size={16} /></button>)}</div> : <div className="all-clear"><span><Icon name="check" size={22} /></span><div><b>Everything has a pulse.</b><p>No active project has been quiet for {data.settings.staleAfterDays} days. Keep the momentum kind, not frantic.</p></div></div>}</section>
          <section className="dash-panel week-panel"><div className="dash-panel-heading"><div><span className="eyebrow">Distribution</span><h2>Hours by project</h2></div><button className="text-button" onClick={() => onNavigate('time')}>Full time log <Icon name="arrow-right" size={13} /></button></div>{weekMs ? <div className="dashboard-week-list">{weekly.filter((item) => item.ms > 0).slice(0, 5).map(({ project, ms }) => <button key={project.id} onClick={() => onOpenProject(project.id)}><div><span><i style={{ background: project.color }} />{project.name}</span><b>{formatHours(ms)}h</b></div><div className="dashboard-bar"><i style={{ width: `${(ms / maxHours) * 100}%`, background: project.color }} /></div></button>)}</div> : <div className="panel-empty compact"><Icon name="time" /><p>No hours this week yet.</p><button className="text-button" onClick={() => onNavigate('time')}>Start a focus session</button></div>}</section>
          <section className="dash-panel projects-pulse"><div className="dash-panel-heading"><div><span className="eyebrow">Portfolio pulse</span><h2>Your active projects</h2></div><button className="text-button" onClick={() => onNavigate('projects')}>View all <Icon name="arrow-right" size={13} /></button></div><div className="pulse-list">{sortedProjects.slice(0, 5).map((project) => { const tasks = data.tasks.filter((task) => task.projectId === project.id); const done = tasks.filter((task) => task.status === 'done').length; const isRunning = running?.projectId === project.id; return <div className="pulse-project" key={project.id}><button className="pulse-main" onClick={() => onOpenProject(project.id)}><i className="pulse-color" style={{ background: project.color }} /><div><span><b>{project.name}</b><Badge tone={project.status === 'building' ? 'lime' : project.status === 'launched' ? 'teal' : project.status === 'idea' ? 'violet' : 'neutral'}>{project.status}</Badge></span><p>{tasks.length ? `${done}/${tasks.length} tasks shipped` : 'No tasks yet'} · Active {relativeDate(new Date(projectLastActivity(project, data)).toISOString(), now)}</p><ProgressBar value={tasks.length ? done / tasks.length * 100 : 0} color={project.color} /></div></button><button className={cx('pulse-timer', isRunning && 'active')} onClick={() => { if (isRunning) stopTimer(); else startTimer(project.id); notify(isRunning ? 'Timer stopped.' : `Timer started for ${project.name}.`); }} aria-label={isRunning ? `Stop ${project.name} timer` : `Start ${project.name} timer`}><Icon name={isRunning ? 'stop' : 'play'} size={14} /></button></div>; })}</div></section>
          <section className="dash-panel inbox-panel"><div className="dash-panel-heading"><div><span className="eyebrow">Loose threads</span><h2>Idea inbox</h2></div><button className="icon-button" onClick={onQuickCapture} aria-label="Quick capture"><Icon name="plus" size={16} /></button></div>{inbox.length ? <div className="dashboard-inbox-list">{inbox.slice(0, 4).map((idea) => <button key={idea.id} onClick={() => onNavigate('ideas')}><Icon name={idea.kind === 'bug' ? 'bug' : 'ideas'} size={16} /><span><b>{idea.text}</b><small>{relativeDate(idea.createdAt, now)} · {idea.kind}</small></span></button>)}</div> : <div className="panel-empty compact"><Icon name="inbox" /><p>Inbox zero. Enjoy the quiet.</p><button className="text-button" onClick={onQuickCapture}>Capture a new thought</button></div>}<button className="panel-footer-link" onClick={() => onNavigate('ideas')}>{inbox.length ? `${inbox.length} unprocessed item${inbox.length === 1 ? '' : 's'}` : 'Open inbox'}<Icon name="arrow-right" size={13} /></button></section>
          <section className="dash-panel launch-panel"><div className="dash-panel-heading"><div><span className="eyebrow">Pre-flight</span><h2>Launch readiness</h2></div><button className="text-button" onClick={() => onNavigate('launch')}>All checklists <Icon name="arrow-right" size={13} /></button></div>{data.checklists.filter((list) => activeProjects.some((project) => project.id === list.projectId)).length ? <div className="dashboard-launch-list">{data.checklists.filter((list) => activeProjects.some((project) => project.id === list.projectId)).slice(0, 4).map((list) => { const project = data.projects.find((item) => item.id === list.projectId)!; const done = list.items.filter((item) => item.done).length; const progress = Math.round(done / Math.max(1, list.items.length) * 100); return <button key={list.projectId} onClick={() => onOpenLaunch(project.id)}><div className="launch-progress-ring" style={{ '--progress': `${progress * 3.6}deg`, '--project-color': project.color } as React.CSSProperties}><span>{progress}</span></div><div><b>{project.name}</b><p>{done} of {list.items.length} checks · {list.items.length - done} remaining</p></div><Icon name="chevron-right" size={15} /></button>; })}</div> : <div className="panel-empty"><Icon name="launch" /><p>Turn launch anxiety into a sequence.</p><button className="button secondary small" onClick={() => onNavigate('launch')}>Attach a checklist</button></div>}</section>
          <section className="dash-panel activity-panel"><div className="dash-panel-heading"><div><span className="eyebrow">The trail</span><h2>Recent activity</h2></div><span className="live-label"><i /> LIVE</span></div>{recent.length ? <div className="activity-feed">{recent.map((item) => <button key={item.id} onClick={() => item.projectId ? onOpenProject(item.projectId) : onNavigate('ideas')}><span className="activity-icon"><Icon name={item.icon} size={15} /></span><div><b>{item.text}</b><p>{item.detail}</p></div><time>{relativeDate(item.at, now)}</time></button>)}</div> : <div className="panel-empty compact"><p>Your next action will start the trail.</p></div>}</section>
        </div>
      </div>
    </div>
  );
}
