import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { EmptyState, Modal } from '../components/UI';
import { useHub } from '../lib/store';
import { addDays, cx, downloadText, entryMsInRange, formatDuration, formatHours, formatTimer, startOfWeek } from '../lib/utils';

function useClock(active: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    if (!active) return;
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, [active]);
  return now;
}

function localInputValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function TimeTracker({ selectedProjectId, onSelectProject, onNewProject, onOpenProject, notify }: { selectedProjectId: string | null; onSelectProject: (id: string) => void; onNewProject: () => void; onOpenProject: (id: string) => void; notify: (message: string) => void }) {
  const { data, startTimer, stopTimer } = useHub();
  const running = data.timeEntries.find((entry) => !entry.endedAt);
  const now = useClock(!!running);
  const [note, setNote] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all');
  const projects = data.projects.filter((project) => !project.archived);
  const selected = projects.some((project) => project.id === selectedProjectId) ? selectedProjectId! : running?.projectId ?? projects[0]?.id ?? '';
  const runningProject = data.projects.find((project) => project.id === running?.projectId);
  const weekStart = startOfWeek(now, data.settings.weekStartsOn);
  const weekEnd = addDays(weekStart, 7);
  const previousStart = addDays(weekStart, -7);
  const weekly = useMemo(() => data.projects.map((project) => {
    const entries = data.timeEntries.filter((entry) => entry.projectId === project.id);
    const ms = entries.reduce((total, entry) => total + entryMsInRange(entry, weekStart, weekEnd, now), 0);
    const previousMs = entries.reduce((total, entry) => total + entryMsInRange(entry, previousStart, weekStart, now), 0);
    return { project, ms, previousMs };
  }).filter((item) => item.ms > 0 || item.previousMs > 0).sort((a, b) => b.ms - a.ms), [data.projects, data.timeEntries, weekStart.getTime(), now.getTime() - (now.getTime() % 1000)]);
  const totalMs = weekly.reduce((total, item) => total + item.ms, 0);
  const previousTotal = weekly.reduce((total, item) => total + item.previousMs, 0);
  const maxMs = Math.max(...weekly.map((item) => item.ms), 1);
  const dayTotals = Array.from({ length: 7 }, (_, index) => {
    const dayStart = addDays(weekStart, index);
    const dayEnd = addDays(dayStart, 1);
    return data.timeEntries.reduce((total, entry) => total + entryMsInRange(entry, dayStart, dayEnd, now), 0);
  });
  const maxDay = Math.max(...dayTotals, 1);
  const entries = data.timeEntries.filter((entry) => historyFilter === 'all' || entry.projectId === historyFilter).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, 60);

  const timerAction = () => {
    if (running) {
      stopTimer();
      notify(`Timer stopped · ${formatTimer(now.getTime() - Date.parse(running.startedAt))} logged.`);
    } else if (selected) {
      startTimer(selected, note);
      notify(`Timer started for ${projects.find((project) => project.id === selected)?.name}.`);
      setNote('');
    }
  };

  const exportCsv = () => {
    const rows = [['Project', 'Started', 'Ended', 'Minutes', 'Note'], ...[...data.timeEntries].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)).map((entry) => {
      const project = data.projects.find((item) => item.id === entry.projectId)?.name ?? 'Unknown';
      const end = entry.endedAt ?? now.toISOString();
      return [project, entry.startedAt, entry.endedAt ?? 'Running', String(Math.round((Date.parse(end) - Date.parse(entry.startedAt)) / 60000)), entry.note];
    })];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadText(`solo-dev-time-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv');
    notify('Time log exported as CSV.');
  };

  if (!projects.length && !data.timeEntries.length) return <div className="page page-enter"><div className="page-heading"><div><span className="eyebrow">Time log</span><h1>Know where the hours go</h1></div></div><EmptyState icon="time" title="A timer needs a project" description="Create a project first. Then start a timer here or from its board, and your weekly summary will build itself." action={<button className="button primary" onClick={onNewProject}><Icon name="plus" size={16} /> Create a project</button>} /></div>;

  return (
    <div className="page time-page page-enter">
      <div className="page-heading"><div><span className="eyebrow">Time log</span><h1>Make the invisible work visible</h1><p>One running timer, honest weekly totals, and enough context to remember what happened.</p></div><div className="heading-actions"><button className="button secondary" onClick={() => setManualOpen(true)}><Icon name="plus" size={16} /> Log time manually</button><button className="icon-button bordered" onClick={exportCsv} title="Export time log as CSV" aria-label="Export time log as CSV"><Icon name="download" size={16} /></button></div></div>
      <section className={cx('timer-console', running && 'is-running')}>
        <div className="timer-glow" />
        <div className="timer-status"><span className="live-dot" />{running ? 'SESSION IN PROGRESS' : 'READY WHEN YOU ARE'}</div>
        <div className="timer-main"><div className="timer-readout">{running ? formatTimer(now.getTime() - Date.parse(running.startedAt)) : '00:00:00'}<span>{running ? runningProject?.name : 'No active session'}</span></div><button className={cx('timer-button', running && 'stop')} onClick={timerAction} disabled={!running && !selected} aria-label={running ? 'Stop timer' : 'Start timer'}><Icon name={running ? 'stop' : 'play'} size={25} /><span>{running ? 'Stop session' : 'Start focusing'}</span></button></div>
        <div className="timer-controls"><label className="field"><span>Project</span><select value={running?.projectId ?? selected} onChange={(event) => onSelectProject(event.target.value)} disabled={!!running}><option value="" disabled>Choose a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className="field timer-note"><span>Session note <small>Optional</small></span><input value={running?.note ?? note} onChange={(event) => setNote(event.target.value)} disabled={!!running} placeholder="What are you working on?" /></label><div className="timer-rule"><Icon name="check-circle" size={15} /><span>{running ? 'Your session persists if you reload or leave this page.' : 'Starting another project automatically stops the current timer.'}</span></div></div>
      </section>
      <section className="weekly-panel">
        <div className="section-title"><div><span className="eyebrow">{weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} — {addDays(weekStart, 6).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span><h2>This week <sup>{formatHours(totalMs)} hours</sup></h2><p>{previousTotal ? `${totalMs >= previousTotal ? '+' : '−'}${formatHours(Math.abs(totalMs - previousTotal))}h versus last week` : 'Your first tracked week starts here.'}</p></div><div className="week-day-chart" aria-label="Hours by weekday">{dayTotals.map((ms, index) => <div key={index} className={cx(addDays(weekStart, index).toDateString() === now.toDateString() && 'today')}><div><span style={{ height: `${Math.max(ms ? 8 : 2, (ms / maxDay) * 100)}%` }} title={`${formatHours(ms)} hours`} /></div><small>{addDays(weekStart, index).toLocaleDateString(undefined, { weekday: 'narrow' })}</small></div>)}</div></div>
        {weekly.length ? <div className="weekly-projects">{weekly.map(({ project, ms, previousMs }) => <button className="weekly-project-row" key={project.id} onClick={() => { onSelectProject(project.id); onOpenProject(project.id); }}><div className="weekly-project-name"><i style={{ background: project.color }} /><span>{project.name}</span><small>{ms ? `${formatDuration(ms, true)} this week` : 'No time this week'}</small></div><div className="weekly-bar"><span style={{ width: `${(ms / maxMs) * 100}%`, background: project.color }} /><i style={{ left: `${(previousMs / maxMs) * 100}%` }} title={`Last week: ${formatHours(previousMs)}h`} /></div><b>{formatHours(ms)}<small>h</small></b><Icon name="chevron-right" size={15} /></button>)}</div> : <div className="week-empty"><Icon name="time" /><p>No time logged this week yet. Start the timer above or add a past session.</p></div>}
      </section>
      <section className="time-history"><div className="section-title"><div><span className="eyebrow">Sessions</span><h2>Recent time entries</h2></div><select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)} aria-label="Filter time entries by project"><option value="all">All projects</option>{data.projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select></div>{entries.length ? <div className="time-table" role="table" aria-label="Recent time entries"><div className="time-table-head" role="row"><span>Project / session</span><span>Date</span><span>Duration</span><span /></div>{entries.map((entry) => { const project = data.projects.find((item) => item.id === entry.projectId); const end = entry.endedAt ? new Date(entry.endedAt) : now; return <div className="time-table-row" role="row" key={entry.id}><div><span className="time-project"><i style={{ background: project?.color }} />{project?.name ?? 'Unknown'}{!entry.endedAt && <b>LIVE</b>}</span><p>{entry.note || 'Focus session'}</p></div><span>{new Date(entry.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}<small>{new Date(entry.startedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</small></span><b>{formatDuration(end.getTime() - Date.parse(entry.startedAt), true)}</b><TimeEntryDelete id={entry.id} notify={notify} /></div>; })}</div> : <EmptyState icon="clock" title="No sessions in this view" description="Choose another project filter or log your first focus session." />}</section>
      <ManualTimeEntry open={manualOpen} onClose={() => setManualOpen(false)} defaultProjectId={selected} notify={notify} />
    </div>
  );
}

function TimeEntryDelete({ id, notify }: { id: string; notify: (message: string) => void }) {
  const { deleteTimeEntry } = useHub();
  const [armed, setArmed] = useState(false);
  return armed ? <button className="text-button danger-text" onClick={() => deleteTimeEntry(id)} onBlur={() => setArmed(false)}>Confirm</button> : <button className="icon-button" onClick={() => { setArmed(true); notify('Select Confirm to remove this time entry.'); }} aria-label="Delete time entry"><Icon name="trash" size={14} /></button>;
}

function ManualTimeEntry({ open, onClose, defaultProjectId, notify }: { open: boolean; onClose: () => void; defaultProjectId: string; notify: (message: string) => void }) {
  const { data, addTimeEntry } = useHub();
  const projects = data.projects.filter((project) => !project.archived);
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 3600000);
    setProjectId(defaultProjectId || projects[0]?.id || '');
    setStart(localInputValue(startDate));
    setEnd(localInputValue(endDate));
    setNote('');
    setError('');
  }, [open, defaultProjectId]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const startDate = new Date(start); const endDate = new Date(end);
    if (!projectId || !start || !end || endDate <= startDate) { setError('Choose a project and an end time after the start time.'); return; }
    const entry = addTimeEntry(projectId, startDate.toISOString(), endDate.toISOString(), note);
    if (!entry) { setError('Those dates could not be saved. Check the session times.'); return; }
    notify('Manual time entry added.'); onClose();
  };
  return <Modal open={open} onClose={onClose} title="Log a past session" description="Backfill focused work without starting a live timer." size="md"><form className="form-stack" onSubmit={submit}><label className="field"><span>Project</span><select value={projectId} onChange={(event) => setProjectId(event.target.value)}>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><div className="form-grid two"><label className="field"><span>Started</span><input type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} /></label><label className="field"><span>Ended</span><input type="datetime-local" value={end} onChange={(event) => setEnd(event.target.value)} /></label></div><label className="field"><span>Session note</span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="What did you move forward?" /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" type="submit">Add time entry</button></div></form></Modal>;
}
