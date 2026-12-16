import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Icon } from '../components/Icon';
import { Badge, EmptyState, Kbd, Modal } from '../components/UI';
import { useHub } from '../lib/store';
import { cx, relativeDate } from '../lib/utils';
import type { Idea, IdeaKind } from '../types';

export function IdeasView({ onOpenProject, onQuickCapture, notify }: { onOpenProject: (id: string) => void; onQuickCapture: () => void; notify: (message: string) => void }) {
  const { data, captureIdea, removeIdea } = useHub();
  const [filter, setFilter] = useState<'open' | 'all' | 'idea' | 'bug' | 'converted'>('open');
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [kind, setKind] = useState<IdeaKind>('idea');
  const [projectId, setProjectId] = useState('');
  const [converting, setConverting] = useState<Idea | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const projects = data.projects.filter((project) => !project.archived);
  const filtered = useMemo(() => data.ideas.filter((idea) => {
    if (filter === 'open' && idea.convertedTo) return false;
    if (filter === 'converted' && !idea.convertedTo) return false;
    if ((filter === 'idea' || filter === 'bug') && idea.kind !== filter) return false;
    return idea.text.toLowerCase().includes(query.toLowerCase());
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [data.ideas, filter, query]);
  const openCount = data.ideas.filter((idea) => !idea.convertedTo).length;

  const capture = (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim()) return;
    captureIdea(text, kind, projectId || null);
    notify(kind === 'bug' ? 'Bug captured.' : 'Idea captured.');
    setText('');
  };
  const captureKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); capture(); }
  };

  return (
    <div className="page ideas-page page-enter">
      <div className="page-heading"><div><span className="eyebrow">Think now, sort later</span><h1>Idea inbox <sup>{openCount} open</sup></h1><p>A low-friction landing strip for sparks, snags, and things you should not forget.</p></div><span className="shortcut-callout"><Kbd>N</Kbd> quick capture anywhere</span></div>
      <form className="inbox-composer" onSubmit={capture}>
        <div className="composer-icon"><Icon name={kind === 'idea' ? 'ideas' : 'bug'} size={22} /></div>
        <div className="composer-main"><textarea value={text} onChange={(event) => setText(event.target.value)} onKeyDown={captureKey} placeholder={kind === 'idea' ? 'Capture an idea before it fades…' : 'Describe the bug while it is fresh…'} rows={2} maxLength={1000} aria-label="New idea or bug" /><div className="composer-controls"><div className="segmented compact"><button type="button" className={kind === 'idea' ? 'active' : ''} onClick={() => setKind('idea')}><Icon name="ideas" size={14} /> Idea</button><button type="button" className={kind === 'bug' ? 'active' : ''} onClick={() => setKind('bug')}><Icon name="bug" size={14} /> Bug</button></div><select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Related project"><option value="">No project yet</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select><span className="composer-enter"><Kbd>Enter</Kbd> to capture</span></div></div>
        <button className="button primary composer-submit" type="submit" disabled={!text.trim()}><Icon name="plus" size={16} /> Capture</button>
      </form>
      <div className="toolbar inbox-toolbar"><div className="filter-pills">{(['open', 'all', 'idea', 'bug', 'converted'] as const).map((value) => <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{value === 'open' ? `Open (${openCount})` : value === 'all' ? 'Everything' : value === 'converted' ? 'Converted' : value === 'idea' ? 'Ideas' : 'Bugs'}</button>)}</div><label className="search-field compact"><Icon name="search" size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the inbox…" aria-label="Search inbox" /></label></div>
      {filtered.length ? <div className="idea-list">{filtered.map((idea, index) => {
        const project = data.projects.find((item) => item.id === idea.projectId);
        const convertedProject = idea.convertedTo?.kind === 'project' ? data.projects.find((item) => item.id === idea.convertedTo?.id) : null;
        const convertedTask = idea.convertedTo?.kind === 'task' ? data.tasks.find((item) => item.id === idea.convertedTo?.id) : null;
        return <article className={cx('idea-card stagger-item', idea.convertedTo && 'is-converted')} key={idea.id} style={{ '--delay': `${index * 35}ms` } as React.CSSProperties}>
          <div className={cx('idea-kind-icon', idea.kind)}><Icon name={idea.kind === 'idea' ? 'ideas' : 'bug'} size={19} /></div>
          <div className="idea-body"><div className="idea-meta"><Badge tone={idea.kind === 'idea' ? 'violet' : 'orange'}>{idea.kind}</Badge><span>{relativeDate(idea.createdAt)}</span>{project && <button className="project-chip" onClick={() => onOpenProject(project.id)}><i style={{ background: project.color }} />{project.name}</button>}</div><p>{idea.text}</p>{idea.convertedTo && <div className="converted-label"><Icon name="check-circle" size={14} /> Converted to {idea.convertedTo.kind}{(convertedProject || convertedTask) && <button onClick={() => onOpenProject(convertedProject?.id ?? convertedTask?.projectId ?? '')}>Open {idea.convertedTo.kind} <Icon name="arrow-right" size={12} /></button>}</div>}</div>
          <div className="idea-actions">{!idea.convertedTo ? <><button className="button secondary small" onClick={() => setConverting(idea)}><Icon name="arrow-right" size={14} /> Convert</button>{deleteId === idea.id ? <button className="button danger small" onClick={() => { removeIdea(idea.id); setDeleteId(null); notify('Inbox item deleted.'); }}>Confirm</button> : <button className="icon-button" onClick={() => { setDeleteId(idea.id); window.setTimeout(() => setDeleteId((current) => current === idea.id ? null : current), 3000); }} aria-label="Delete inbox item"><Icon name="trash" size={15} /></button>}</> : <button className="icon-button" onClick={() => setDeleteId(idea.id)} aria-label="Delete converted inbox item"><Icon name="trash" size={15} /></button>}{idea.convertedTo && deleteId === idea.id && <button className="button danger small" onClick={() => { removeIdea(idea.id); setDeleteId(null); notify('Inbox item deleted.'); }}>Confirm delete</button>}</div>
        </article>;
      })}</div> : <EmptyState icon="inbox" title={data.ideas.length ? 'Nothing in this view' : 'Your inbox is ready'} description={data.ideas.length ? 'Try another filter or search for something different.' : 'Press N from anywhere, or use the capture box above. Ideas stay unstructured until you decide what they should become.'} action={!data.ideas.length ? <button className="button secondary" onClick={onQuickCapture}><Kbd>N</Kbd> Open quick capture</button> : <button className="button secondary" onClick={() => { setFilter('all'); setQuery(''); }}>Show everything</button>} />}
      <ConvertIdea idea={converting} onClose={() => setConverting(null)} onOpenProject={onOpenProject} notify={notify} />
    </div>
  );
}

function ConvertIdea({ idea, onClose, onOpenProject, notify }: { idea: Idea | null; onClose: () => void; onOpenProject: (id: string) => void; notify: (message: string) => void }) {
  const { data, convertIdeaToTask, convertIdeaToProject } = useHub();
  const [mode, setMode] = useState<'task' | 'project'>('task');
  const [projectId, setProjectId] = useState('');
  const projects = data.projects.filter((project) => !project.archived);
  useEffect(() => {
    setMode('task');
    setProjectId('');
  }, [idea?.id]);
  const selectedProject = projectId || idea?.projectId || projects[0]?.id || '';
  const convert = () => {
    if (!idea) return;
    if (mode === 'task') {
      const task = convertIdeaToTask(idea.id, selectedProject);
      if (!task) return;
      notify('Inbox item converted to a Todo task.');
      onClose();
      onOpenProject(task.projectId);
    } else {
      const project = convertIdeaToProject(idea.id);
      if (!project) return;
      notify('A new Idea-stage project was created.');
      onClose();
      onOpenProject(project.id);
    }
  };
  return (
    <Modal open={!!idea} onClose={onClose} title="Give it a next step" description="Conversion keeps the original capture linked, so no context gets lost." size="md">
      {idea && <div className="convert-content"><blockquote className="convert-quote"><Icon name={idea.kind === 'idea' ? 'ideas' : 'bug'} size={18} /><p>{idea.text}</p></blockquote><div className="conversion-options" role="group" aria-label="Conversion type"><button className={cx(mode === 'task' && 'selected')} onClick={() => setMode('task')}><Icon name="check-circle" /><span><b>Task</b><small>Add it to an existing project board</small></span><i>{mode === 'task' && <Icon name="check" size={13} />}</i></button><button className={cx(mode === 'project' && 'selected')} onClick={() => setMode('project')}><Icon name="projects" /><span><b>Project</b><small>Start a new Idea-stage side project</small></span><i>{mode === 'project' && <Icon name="check" size={13} />}</i></button></div>{mode === 'task' && <label className="field"><span>Destination project</span><select value={selectedProject} onChange={(event) => setProjectId(event.target.value)} disabled={!projects.length}><option value="" disabled>{projects.length ? 'Choose a project' : 'Create a project first'}</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>}{mode === 'project' && <div className="conversion-note"><Icon name="spark" size={16} /><p>The capture becomes the project name and brief. You can edit both, add a stack, and build its board next.</p></div>}<div className="modal-actions"><button className="button secondary" onClick={onClose}>Not yet</button><button className="button primary" onClick={convert} disabled={mode === 'task' && !selectedProject}>Convert to {mode} <Icon name="arrow-right" size={15} /></button></div></div>}
    </Modal>
  );
}
