import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { Badge, EmptyState, ProgressBar } from '../components/UI';
import { LAUNCH_TEMPLATE } from '../lib/launchTemplate';
import { useHub } from '../lib/store';
import { cx, relativeDate, safeUrl } from '../lib/utils';

export function LaunchChecklist({ selectedProjectId, onSelectProject, onNewProject, notify }: { selectedProjectId: string | null; onSelectProject: (id: string) => void; onNewProject: () => void; notify: (message: string) => void }) {
  const { data, attachChecklist, toggleChecklistItem, resetChecklist, detachChecklist } = useHub();
  const projects = data.projects.filter((project) => !project.archived);
  const selected = projects.find((project) => project.id === selectedProjectId) ?? projects[0];
  const checklist = data.checklists.find((list) => list.projectId === selected?.id);
  const [customOpen, setCustomOpen] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [detachArmed, setDetachArmed] = useState(false);
  const done = checklist?.items.filter((item) => item.done).length ?? 0;
  const progress = checklist ? Math.round(done / Math.max(1, checklist.items.length) * 100) : 0;
  const groups = useMemo(() => ['Foundation', 'Trust', 'Operations', 'Custom'] as const, []);

  if (!projects.length) return <div className="page page-enter"><div className="page-heading"><div><span className="eyebrow">Launch checklist</span><h1>Ship with confidence</h1></div></div><EmptyState icon="launch" title="A launch needs a project" description="Create a project, then attach the reusable pre-flight template. Your progress is saved independently for every project." action={<button className="button primary" onClick={onNewProject}><Icon name="plus" size={16} /> Create a project</button>} /></div>;

  return (
    <div className="page launch-page page-enter">
      <div className="page-heading"><div><span className="eyebrow">Reusable pre-flight system</span><h1>Launch checklist</h1><p>The unglamorous details that make a launch feel solid. Attach once, reuse everywhere.</p></div><Badge tone="lime"><Icon name="check-circle" size={13} /> {LAUNCH_TEMPLATE.length} proven checks</Badge></div>
      <div className="launch-layout">
        <aside className="launch-projects"><div className="launch-projects-heading"><span>PROJECTS</span><b>{data.checklists.filter((list) => projects.some((project) => project.id === list.projectId)).length} attached</b></div>{projects.map((project) => { const list = data.checklists.find((item) => item.projectId === project.id); const complete = list?.items.filter((item) => item.done).length ?? 0; const percent = list ? Math.round(complete / Math.max(1, list.items.length) * 100) : 0; return <button key={project.id} className={cx(selected?.id === project.id && 'active')} onClick={() => { onSelectProject(project.id); setResetArmed(false); setDetachArmed(false); }}><i style={{ background: project.color }} /><div><b>{project.name}</b><span>{list ? `${complete}/${list.items.length} complete` : 'No checklist'}</span>{list && <ProgressBar value={percent} color={project.color} />}</div>{list ? <span className="launch-percent">{percent}%</span> : <Icon name="plus" size={14} />}</button>; })}</aside>
        <main className="launch-workspace">
          {!checklist || !selected ? <div className="attach-checklist"><div className="attach-visual"><Icon name="launch" size={35} /><span /><span /></div><span className="eyebrow">{selected?.name}</span><h2>Your launch, minus the mental tabs</h2><p>Attach the shared template to create an independent checklist for this project. Checking something here will not change it anywhere else.</p><div className="template-preview">{LAUNCH_TEMPLATE.slice(0, 6).map((item) => <div key={item.id}><Icon name="check-circle" size={15} /><span>{item.label}</span><Badge>{item.group}</Badge></div>)}<div className="template-more">+ {LAUNCH_TEMPLATE.length - 6} more operational checks</div></div><button className="button primary large" onClick={() => { if (selected) { attachChecklist(selected.id); notify(`Launch checklist attached to ${selected.name}.`); } }}><Icon name="plus" size={17} /> Attach template to {selected?.name}</button></div> : <>
            <header className="checklist-header" style={{ '--project-color': selected.color } as React.CSSProperties}><div className="checklist-progress-ring" style={{ '--progress': `${progress * 3.6}deg` } as React.CSSProperties}><div><b>{progress}<small>%</small></b><span>READY</span></div></div><div className="checklist-title"><span className="eyebrow">PRE-FLIGHT / {selected.status.toUpperCase()}</span><h2>{selected.name}</h2><p>{done === checklist.items.length ? 'Every check is complete. You are clear for takeoff.' : `${checklist.items.length - done} check${checklist.items.length - done === 1 ? '' : 's'} between here and a confident launch.`}</p><ProgressBar value={progress} color={selected.color} /></div><div className="checklist-header-actions">{safeUrl(selected.liveUrl) && <a className="button secondary small" href={safeUrl(selected.liveUrl)} target="_blank" rel="noreferrer"><Icon name="external" size={14} /> Live site</a>}<button className="button secondary small" onClick={() => setCustomOpen(!customOpen)}><Icon name="plus" size={14} /> Custom step</button></div></header>
            {progress === 100 && <div className="launch-complete-banner"><div><Icon name="spark" size={22} /><span><b>Clear for takeoff.</b><p>The checklist is complete. Keep it attached as your post-launch operations reference.</p></span></div><Icon name="check-circle" size={25} /></div>}
            {customOpen && <CustomStep projectId={selected.id} onClose={() => setCustomOpen(false)} notify={notify} />}
            <div className="checklist-groups">{groups.map((group) => { const items = checklist.items.filter((item) => item.group === group); if (!items.length) return null; const groupDone = items.filter((item) => item.done).length; return <section className="checklist-group" key={group}><div className="checklist-group-heading"><div><h3>{group}</h3><span>{group === 'Foundation' ? 'The public-facing essentials' : group === 'Trust' ? 'Clarity for the people using it' : group === 'Operations' ? 'For the day something goes wrong' : 'Specific to this launch'}</span></div><Badge tone={groupDone === items.length ? 'teal' : 'neutral'}>{groupDone}/{items.length}</Badge></div><div className="checklist-items">{items.map((item) => <div className={cx('checklist-item', item.done && 'done')} key={item.id}><label><input type="checkbox" checked={item.done} onChange={() => toggleChecklistItem(selected.id, item.id)} /><span className="custom-checkbox"><Icon name="check" size={14} /></span><span className="checklist-item-copy"><b>{item.label}</b><p>{item.description}</p>{item.completedAt && <small>Completed {relativeDate(item.completedAt)}</small>}</span></label>{item.group === 'Custom' && <CustomItemDelete projectId={selected.id} itemId={item.id} />}</div>)}</div></section>; })}</div>
            <footer className="checklist-footer"><span>Attached {relativeDate(checklist.attachedAt)} · Updated {relativeDate(checklist.updatedAt)}</span><div>{resetArmed ? <button className="text-button danger-text" onClick={() => { resetChecklist(selected.id); setResetArmed(false); notify('Checklist reset. All steps are open again.'); }}>Confirm reset all</button> : <button className="text-button" onClick={() => setResetArmed(true)}><Icon name="reset" size={13} /> Reset progress</button>}{detachArmed ? <button className="text-button danger-text" onClick={() => { detachChecklist(selected.id); setDetachArmed(false); notify('Checklist detached. Template progress was removed for this project.'); }}>Confirm detach</button> : <button className="text-button" onClick={() => setDetachArmed(true)}><Icon name="trash" size={13} /> Detach</button>}</div></footer>
          </>}
        </main>
      </div>
    </div>
  );
}

function CustomStep({ projectId, onClose, notify }: { projectId: string; onClose: () => void; notify: (message: string) => void }) {
  const { addChecklistItem } = useHub();
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!label.trim()) return;
    addChecklistItem(projectId, label, description);
    setLabel(''); setDescription(''); onClose(); notify('Custom launch step added.');
  };
  return <form className="custom-step-form" onSubmit={submit}><div><span className="eyebrow">Project-specific</span><h3>Add a custom launch step</h3></div><label className="field"><span>Step</span><input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. Migrate the early-access list" autoFocus /></label><label className="field"><span>Helpful detail <small>Optional</small></span><input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What should future you remember?" /></label><div><button type="button" className="button secondary small" onClick={onClose}>Cancel</button><button className="button primary small" type="submit" disabled={!label.trim()}>Add step</button></div></form>;
}

function CustomItemDelete({ projectId, itemId }: { projectId: string; itemId: string }) {
  const { removeChecklistItem } = useHub();
  const [armed, setArmed] = useState(false);
  return armed ? <button className="text-button danger-text" onClick={() => removeChecklistItem(projectId, itemId)}>Confirm</button> : <button className="icon-button" onClick={() => setArmed(true)} aria-label="Remove custom step"><Icon name="trash" size={14} /></button>;
}
