import { useEffect, useState, type DragEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Icon } from '../components/Icon';
import { Badge, EmptyState, Kbd, Modal, ProgressBar } from '../components/UI';
import { useHub } from '../lib/store';
import { cx, PROJECT_STATUS, projectLastActivity, relativeDate, safeUrl, startOfWeek, addDays, entryMsInRange, formatHours, TASK_COLUMNS } from '../lib/utils';
import type { Project, ProjectStatus, Task, TaskPriority, TaskStatus } from '../types';

interface ProjectsProps {
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onNewProject: () => void;
  onEditProject: (id: string) => void;
  onOpenLaunch: (id: string) => void;
  notify: (message: string) => void;
}

export function ProjectsView(props: ProjectsProps) {
  const { data } = useHub();
  const selected = data.projects.find((project) => project.id === props.selectedProjectId);
  if (selected) return <ProjectDetail {...props} project={selected} />;
  return <ProjectCollection {...props} />;
}

function ProjectCollection({ onSelectProject, onNewProject, onEditProject, onOpenLaunch, notify }: ProjectsProps) {
  const { data, archiveProject } = useHub();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | ProjectStatus>('all');
  const [showArchived, setShowArchived] = useState(false);
  const weekStart = startOfWeek(new Date(), data.settings.weekStartsOn);
  const weekEnd = addDays(weekStart, 7);
  const filtered = data.projects.filter((project) => {
    if (project.archived !== showArchived) return false;
    if (status !== 'all' && project.status !== status) return false;
    const haystack = `${project.name} ${project.description} ${project.tags.join(' ')}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  }).sort((a, b) => projectLastActivity(b, data) - projectLastActivity(a, data));

  return (
    <div className="page projects-page page-enter">
      <div className="page-heading">
        <div><span className="eyebrow">Your portfolio</span><h1>{showArchived ? 'Archived projects' : 'Projects'} <sup>{filtered.length}</sup></h1><p>{showArchived ? 'Out of the way, never deleted. Restore one whenever you are ready.' : 'Every side quest, its context, and the next useful move.'}</p></div>
        <button className="button primary" onClick={onNewProject}><Icon name="plus" size={17} /> New project</button>
      </div>
      <div className="toolbar">
        <label className="search-field"><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects or stack…" aria-label="Search projects" />{query && <button onClick={() => setQuery('')} aria-label="Clear search"><Icon name="close" size={14} /></button>}</label>
        <div className="filter-pills" role="group" aria-label="Filter by project status">
          {(['all', 'idea', 'building', 'launched', 'paused'] as const).map((value) => <button key={value} className={status === value ? 'active' : ''} onClick={() => setStatus(value)}>{value === 'all' ? 'All' : PROJECT_STATUS[value].label}</button>)}
        </div>
        <button className={cx('button secondary small archive-toggle', showArchived && 'active')} onClick={() => setShowArchived(!showArchived)}><Icon name="archive" size={15} /> {showArchived ? 'Active projects' : `Archive (${data.projects.filter((project) => project.archived).length})`}</button>
      </div>
      {filtered.length ? (
        <div className="project-grid">
          {filtered.map((project, index) => {
            const tasks = data.tasks.filter((task) => task.projectId === project.id);
            const open = tasks.filter((task) => task.status !== 'done').length;
            const done = tasks.length - open;
            const checklist = data.checklists.find((list) => list.projectId === project.id);
            const checksDone = checklist?.items.filter((item) => item.done).length ?? 0;
            const weekMs = data.timeEntries.filter((entry) => entry.projectId === project.id).reduce((total, entry) => total + entryMsInRange(entry, weekStart, weekEnd), 0);
            return (
              <article className="project-card stagger-item" key={project.id} style={{ '--project-color': project.color, '--delay': `${index * 45}ms` } as React.CSSProperties}>
                <button className="project-card-hit" onClick={() => onSelectProject(project.id)} aria-label={`Open ${project.name}`} />
                <div className="project-card-top">
                  <div className="project-mark">{project.name.slice(0, 1).toUpperCase()}</div>
                  <Badge tone={project.status === 'building' ? 'lime' : project.status === 'launched' ? 'teal' : project.status === 'idea' ? 'violet' : 'neutral'}>{PROJECT_STATUS[project.status].label}</Badge>
                  <div className="card-actions">
                    <button className="icon-button" onClick={() => onEditProject(project.id)} aria-label={`Edit ${project.name}`}><Icon name="edit" size={15} /></button>
                    <button className="icon-button" onClick={() => { archiveProject(project.id, !project.archived); notify(project.archived ? `${project.name} restored.` : `${project.name} archived.`); }} aria-label={project.archived ? `Restore ${project.name}` : `Archive ${project.name}`}><Icon name="archive" size={15} /></button>
                  </div>
                </div>
                <div className="project-card-copy"><h2>{project.name}</h2><p>{project.description || 'No project brief yet. Add one so future you has some context.'}</p></div>
                <div className="tag-row">{project.tags.slice(0, 4).map((tag) => <span key={tag}>{tag}</span>)}{!project.tags.length && <span>No stack tags</span>}</div>
                <div className="project-card-stats">
                  <div><b>{open}</b><span>open tasks</span></div><div><b>{formatHours(weekMs)}</b><span>hours this week</span></div><div><b>{checklist ? `${checksDone}/${checklist.items.length}` : '—'}</b><span>launch checks</span></div>
                </div>
                <div className="project-card-footer"><span><i className={cx('activity-dot', Date.now() - projectLastActivity(project, data) < 7 * 86400000 && 'fresh')} /> Active {relativeDate(new Date(projectLastActivity(project, data)).toISOString())}</span><span>Open board <Icon name="arrow-right" size={14} /></span></div>
                {tasks.length > 0 && <ProgressBar value={(done / tasks.length) * 100} color={project.color} label={`${project.name} task completion`} />}
                <button className="project-launch-shortcut" onClick={() => onOpenLaunch(project.id)}><Icon name="launch" size={13} /> Launch checklist</button>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState icon={showArchived ? 'archive' : 'projects'} title={query || status !== 'all' ? 'No projects match' : showArchived ? 'The archive is empty' : 'Give your next idea a home'} description={query || status !== 'all' ? 'Try a different search or clear the status filter.' : showArchived ? 'Archived projects stay available here without crowding your active workspace.' : 'Create a project to unlock its board, timer, and launch checklist.'} action={!showArchived && !query && status === 'all' ? <button className="button primary" onClick={onNewProject}><Icon name="plus" size={16} /> Create your first project</button> : <button className="button secondary" onClick={() => { setQuery(''); setStatus('all'); }}>Clear filters</button>} />
      )}
    </div>
  );
}

function ProjectDetail({ project, onSelectProject, onEditProject, onOpenLaunch, notify }: ProjectsProps & { project: Project }) {
  const { data, archiveProject, startTimer, stopTimer } = useHub();
  const activeTimer = data.timeEntries.find((entry) => !entry.endedAt && entry.projectId === project.id);
  const checklist = data.checklists.find((list) => list.projectId === project.id);
  const checksDone = checklist?.items.filter((item) => item.done).length ?? 0;
  const tasks = data.tasks.filter((task) => task.projectId === project.id);
  const done = tasks.filter((task) => task.status === 'done').length;
  const repo = safeUrl(project.repoUrl);
  const live = safeUrl(project.liveUrl);
  return (
    <div className="page project-detail page-enter" style={{ '--project-color': project.color } as React.CSSProperties}>
      <button className="back-button" onClick={() => onSelectProject(null)}><Icon name="arrow-left" size={15} /> All projects</button>
      <header className="project-detail-header">
        <div className="project-detail-title"><div className="project-mark large">{project.name.slice(0, 1).toUpperCase()}</div><div><div className="project-title-line"><h1>{project.name}</h1><Badge tone={project.status === 'building' ? 'lime' : project.status === 'launched' ? 'teal' : project.status === 'idea' ? 'violet' : 'neutral'}>{PROJECT_STATUS[project.status].label}</Badge>{project.archived && <Badge>Archived</Badge>}</div><p>{project.description || 'Add a project brief to keep the why close to the work.'}</p><div className="project-links">{repo && <a href={repo} target="_blank" rel="noreferrer"><Icon name="repo" size={14} /> Repository <Icon name="external" size={12} /></a>}{live && <a href={live} target="_blank" rel="noreferrer"><Icon name="external" size={14} /> Live site</a>}<span><Icon name="clock" size={14} /> Active {relativeDate(new Date(projectLastActivity(project, data)).toISOString())}</span></div></div></div>
        <div className="project-detail-actions">
          <button className={cx('button secondary', activeTimer && 'timer-active')} onClick={() => { if (activeTimer) { stopTimer(); notify('Timer stopped.'); } else { startTimer(project.id); notify(`Timer started for ${project.name}.`); } }} disabled={project.archived}><Icon name={activeTimer ? 'stop' : 'play'} size={15} />{activeTimer ? 'Stop timer' : 'Start timer'}</button>
          <button className="button secondary" onClick={() => onEditProject(project.id)}><Icon name="edit" size={15} /> Edit</button>
          <button className="icon-button bordered" onClick={() => { archiveProject(project.id, !project.archived); notify(project.archived ? `${project.name} restored.` : `${project.name} archived.`); if (!project.archived) onSelectProject(null); }} aria-label={project.archived ? 'Restore project' : 'Archive project'}><Icon name="archive" size={16} /></button>
        </div>
      </header>
      <div className="project-meta-strip">
        <div className="project-tags"><span className="meta-label">Stack</span><div className="tag-row">{project.tags.length ? project.tags.map((tag) => <span key={tag}>{tag}</span>) : <span>No tags yet</span>}</div></div>
        <button className="launch-mini" onClick={() => onOpenLaunch(project.id)}><Icon name="launch" size={18} /><span><b>{checklist ? `${checksDone} of ${checklist.items.length} checks complete` : 'Launch checklist not attached'}</b><small>{checklist ? `${Math.round((checksDone / Math.max(1, checklist.items.length)) * 100)}% launch ready` : 'Use the reusable pre-flight template'}</small></span><Icon name="chevron-right" size={16} /></button>
        <div className="task-completion"><span className="meta-label">Tasks shipped</span><b>{done}<small> / {tasks.length}</small></b></div>
      </div>
      <Board project={project} notify={notify} />
    </div>
  );
}

function Board({ project, notify }: { project: Project; notify: (message: string) => void }) {
  const { data, moveTask } = useHub();
  const [dragging, setDragging] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null);
  const [editor, setEditor] = useState<{ taskId?: string; status: TaskStatus } | null>(null);
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'all' | TaskPriority>('all');
  const tasks = data.tasks.filter((task) => task.projectId === project.id && task.title.toLowerCase().includes(query.toLowerCase()) && (priority === 'all' || task.priority === priority));
  const open = data.tasks.filter((task) => task.projectId === project.id && task.status !== 'done').length;

  const drop = (event: DragEvent, status: TaskStatus) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/task-id') || dragging;
    if (id) {
      const task = data.tasks.find((item) => item.id === id);
      if (task && task.status !== status) {
        moveTask(id, status);
        notify(status === 'done' ? `“${task.title}” shipped.` : `Moved to ${TASK_COLUMNS.find((column) => column.id === status)?.label}.`);
      }
    }
    setDragging(null);
    setOverColumn(null);
  };

  const moveByKeyboard = (task: Task, direction: -1 | 1) => {
    const index = TASK_COLUMNS.findIndex((column) => column.id === task.status);
    const next = TASK_COLUMNS[index + direction];
    if (next) {
      moveTask(task.id, next.id);
      notify(`Moved “${task.title}” to ${next.label}.`);
    }
  };

  return (
    <section className="board-section">
      <div className="board-heading"><div><span className="eyebrow">Execution</span><h2>Task board <sup>{open} open</sup></h2></div><button className="button primary small" onClick={() => setEditor({ status: 'todo' })} disabled={project.archived}><Icon name="plus" size={15} /> Add task</button></div>
      <div className="board-tools"><label className="search-field compact"><Icon name="search" size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter tasks…" aria-label="Filter tasks" /></label><select value={priority} onChange={(event) => setPriority(event.target.value as 'all' | TaskPriority)} aria-label="Filter tasks by priority"><option value="all">All priorities</option><option value="high">High priority</option><option value="medium">Medium priority</option><option value="low">Low priority</option></select><span className="board-key-hint"><Kbd>Alt</Kbd> + <Kbd>←</Kbd><Kbd>→</Kbd> to move</span></div>
      <div className="kanban-board">
        {TASK_COLUMNS.map((column) => {
          const columnTasks = tasks.filter((task) => task.status === column.id).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
          return (
            <div key={column.id} className={cx('kanban-column', overColumn === column.id && 'drag-over', `column-${column.id}`)} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOverColumn(column.id); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverColumn(null); }} onDrop={(event) => drop(event, column.id)}>
              <div className="column-heading"><div><i /><h3>{column.label}</h3><span>{columnTasks.length}</span></div><small>{column.hint}</small></div>
              <div className="task-list">
                {columnTasks.map((task) => <TaskCard key={task.id} task={task} dragging={dragging === task.id} onDragStart={(event) => { setDragging(task.id); event.dataTransfer.setData('text/task-id', task.id); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { setDragging(null); setOverColumn(null); }} onEdit={() => setEditor({ taskId: task.id, status: task.status })} onMove={(direction) => moveByKeyboard(task, direction)} />)}
                {!columnTasks.length && <button className="column-empty" onClick={() => setEditor({ status: column.id })} disabled={project.archived}><Icon name="plus" size={16} /><span>{query || priority !== 'all' ? 'No matching tasks' : `Add to ${column.label}`}</span><small>or drop a card here</small></button>}
              </div>
              {columnTasks.length > 0 && <button className="column-add" onClick={() => setEditor({ status: column.id })} disabled={project.archived}><Icon name="plus" size={14} /> Add task</button>}
            </div>
          );
        })}
      </div>
      <TaskEditor open={!!editor} project={project} taskId={editor?.taskId} initialStatus={editor?.status ?? 'todo'} onClose={() => setEditor(null)} notify={notify} />
    </section>
  );
}

function TaskCard({ task, dragging, onDragStart, onDragEnd, onEdit, onMove }: { task: Task; dragging: boolean; onDragStart: (event: DragEvent<HTMLElement>) => void; onDragEnd: () => void; onEdit: () => void; onMove: (direction: -1 | 1) => void }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const overdue = task.dueDate && task.status !== 'done' && new Date(`${task.dueDate}T00:00:00`) < today;
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      onMove(event.key === 'ArrowLeft' ? -1 : 1);
    }
    if (event.key === 'Enter' && event.target === event.currentTarget) onEdit();
  };
  return (
    <article className={cx('task-card', dragging && 'is-dragging')} draggable onDragStart={onDragStart} onDragEnd={onDragEnd} tabIndex={0} onKeyDown={keyDown} aria-label={`${task.title}, ${task.status}, ${task.priority} priority`}>
      <div className="task-card-top"><span className={cx('priority-marker', `priority-${task.priority}`)}>{task.priority}</span><div className="task-move-controls"><button onClick={() => onMove(-1)} disabled={task.status === 'todo'} aria-label={`Move ${task.title} left`}><Icon name="chevron-left" size={13} /></button><button onClick={() => onMove(1)} disabled={task.status === 'done'} aria-label={`Move ${task.title} right`}><Icon name="chevron-right" size={13} /></button><button onClick={onEdit} aria-label={`Edit ${task.title}`}><Icon name="more" size={15} /></button></div></div>
      <h4>{task.title}</h4>{task.notes && <p>{task.notes}</p>}
      <div className="task-card-footer"><span>{task.status === 'done' && task.completedAt ? <><Icon name="check" size={12} /> {relativeDate(task.completedAt)}</> : task.dueDate ? <span className={cx('due-label', overdue && 'overdue')}><Icon name="calendar" size={12} /> {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span> : <span className="task-updated">Updated {relativeDate(task.updatedAt)}</span>}</span><Icon name="grip" size={14} className="drag-grip" /></div>
    </article>
  );
}

function TaskEditor({ open, project, taskId, initialStatus, onClose, notify }: { open: boolean; project: Project; taskId?: string; initialStatus: TaskStatus; onClose: () => void; notify: (message: string) => void }) {
  const { data, addTask, updateTask, deleteTask } = useHub();
  const task = data.tasks.find((item) => item.id === taskId);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<TaskStatus>(initialStatus);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [deleteArmed, setDeleteArmed] = useState(false);
  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? '');
    setNotes(task?.notes ?? '');
    setStatus(task?.status ?? initialStatus);
    setPriority(task?.priority ?? 'medium');
    setDueDate(task?.dueDate ?? '');
    setError('');
    setDeleteArmed(false);
  }, [open, taskId, initialStatus]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError('A task needs a clear next action.'); return; }
    if (task) {
      updateTask(task.id, { title: title.trim(), notes: notes.trim(), status, priority, dueDate });
      notify('Task updated.');
    } else {
      addTask({ projectId: project.id, title, notes, status, priority, dueDate });
      notify('Task added to the board.');
    }
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={task ? 'Edit task' : 'Add a task'} description={task ? `On the ${project.name} board` : `Make the next move in ${project.name} small and clear.`} size="md">
      <form className="form-stack" onSubmit={submit}>
        <label className="field"><span>Task <b>*</b></span><input value={title} onChange={(event) => { setTitle(event.target.value); setError(''); }} placeholder="e.g. Ship the onboarding empty state" maxLength={240} /></label>
        <label className="field"><span>Notes <small>Context, links, or acceptance criteria</small></span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="What does done look like?" maxLength={2000} /></label>
        <div className="form-grid three"><label className="field"><span>Column</span><select value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)}>{TASK_COLUMNS.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}</select></label><label className="field"><span>Priority</span><select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label><label className="field"><span>Due date</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions spread"><div>{task && (deleteArmed ? <button type="button" className="button danger small" onClick={() => { deleteTask(task.id); notify('Task deleted.'); onClose(); }}>Confirm delete</button> : <button type="button" className="text-button danger-text" onClick={() => setDeleteArmed(true)}><Icon name="trash" size={14} /> Delete task</button>)}</div><div className="action-group"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button type="submit" className="button primary">{task ? 'Save task' : 'Add task'}</button></div></div>
      </form>
    </Modal>
  );
}
