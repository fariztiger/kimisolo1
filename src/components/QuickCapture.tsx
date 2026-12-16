import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useHub } from '../lib/store';
import { cx } from '../lib/utils';
import type { IdeaKind } from '../types';
import { Icon } from './Icon';
import { Kbd, Modal } from './UI';

export function QuickCapture({ open, onClose, onOpenInbox, notify }: { open: boolean; onClose: () => void; onOpenInbox: () => void; notify: (message: string) => void }) {
  const { data, captureIdea } = useHub();
  const [value, setValue] = useState('');
  const [kind, setKind] = useState<IdeaKind>('idea');
  const [projectId, setProjectId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setValue('');
    setKind('idea');
    setProjectId('');
    setError('');
  }, [open]);

  const save = () => {
    if (!value.trim()) {
      setError('Capture a thought before saving.');
      return;
    }
    captureIdea(value, kind, projectId || null);
    notify(kind === 'bug' ? 'Bug captured in your inbox.' : 'Idea captured in your inbox.');
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      save();
    }
  };

  const projects = data.projects.filter((project) => !project.archived);
  return (
    <Modal open={open} onClose={onClose} title="Capture before it disappears" description="No ceremony. Sort it into a task or project later." size="md">
      <form onSubmit={submit} className="capture-form">
        <div className="segmented" role="group" aria-label="Capture type">
          <button type="button" className={cx(kind === 'idea' && 'active')} onClick={() => setKind('idea')} aria-pressed={kind === 'idea'}><Icon name="ideas" size={16} /> Idea</button>
          <button type="button" className={cx(kind === 'bug' && 'active')} onClick={() => setKind('bug')} aria-pressed={kind === 'bug'}><Icon name="bug" size={16} /> Bug</button>
        </div>
        <label className="capture-input">
          <span className="sr-only">Idea or bug</span>
          <textarea value={value} onChange={(event) => { setValue(event.target.value); setError(''); }} onKeyDown={onKeyDown} placeholder={kind === 'idea' ? 'What if…' : 'What broke, and where?'} rows={5} maxLength={1000} autoFocus />
          <small>{value.length}/1000</small>
        </label>
        <label className="field">
          <span>Related project <small>Optional</small></span>
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Unassigned — decide later</option>
            {projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}
          </select>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="capture-footer">
          <span><Kbd>Enter</Kbd> to save · <Kbd>Shift</Kbd> + <Kbd>Enter</Kbd> for a new line</span>
          <button className="button primary" type="submit"><Icon name="plus" size={16} /> Capture</button>
        </div>
        <button type="button" className="text-button capture-inbox-link" onClick={() => { onClose(); onOpenInbox(); }}>Open idea inbox <Icon name="arrow-right" size={14} /></button>
      </form>
    </Modal>
  );
}
