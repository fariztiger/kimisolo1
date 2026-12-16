import { useEffect, useState, type FormEvent } from 'react';
import { useHub } from '../lib/store';
import { PROJECT_COLORS, PROJECT_STATUS, cx } from '../lib/utils';
import type { ProjectStatus } from '../types';
import { Modal } from './UI';

function normalizeUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
    return url.toString();
  } catch {
    return null;
  }
}

export function ProjectForm({
  open,
  projectId,
  onClose,
  onCreated,
  notify,
}: {
  open: boolean;
  projectId?: string | null;
  onClose: () => void;
  onCreated?: (id: string) => void;
  notify: (message: string) => void;
}) {
  const { data, addProject, updateProject } = useHub();
  const project = data.projects.find((item) => item.id === projectId);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('idea');
  const [repoUrl, setRepoUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [tags, setTags] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? '');
    setDescription(project?.description ?? '');
    setStatus(project?.status ?? 'idea');
    setRepoUrl(project?.repoUrl ?? '');
    setLiveUrl(project?.liveUrl ?? '');
    setTags(project?.tags.join(', ') ?? '');
    setColor(project?.color ?? PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length]);
    setError('');
  }, [open, projectId]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Give this project a name.');
      return;
    }
    const repo = normalizeUrl(repoUrl);
    const live = normalizeUrl(liveUrl);
    if (repo === null || live === null) {
      setError('Use valid web addresses for repository and live URLs.');
      return;
    }
    const input = {
      name,
      description,
      status,
      repoUrl: repo,
      liveUrl: live,
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      color,
    };
    if (project) {
      updateProject(project.id, input);
      notify('Project details saved.');
      onClose();
    } else {
      const created = addProject(input);
      notify(`${created.name} added to your workspace.`);
      onCreated?.(created.id);
      onClose();
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={project ? 'Edit project' : 'New project'} description={project ? 'Keep the project context useful at a glance.' : 'Start with just a name. You can shape the rest as it grows.'} size="lg">
      <form onSubmit={submit} className="form-stack">
        <div className="form-grid two">
          <label className="field field-span">
            <span>Project name <b>*</b></span>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Driftnote" maxLength={80} autoComplete="off" />
          </label>
          <label className="field field-span">
            <span>What are you making?</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A short brief for your future self…" rows={3} maxLength={500} />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as ProjectStatus)}>
              {(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((value) => <option value={value} key={value}>{PROJECT_STATUS[value].label}</option>)}
            </select>
          </label>
          <div className="field">
            <span>Accent color</span>
            <div className="color-picker" role="group" aria-label="Project accent color">
              {PROJECT_COLORS.map((value) => (
                <button type="button" key={value} className={cx('color-swatch', color === value && 'selected')} style={{ '--swatch': value } as React.CSSProperties} onClick={() => setColor(value)} aria-label={`Use ${value} accent`} aria-pressed={color === value} />
              ))}
            </div>
          </div>
          <label className="field">
            <span>Repository URL</span>
            <input value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)} placeholder="github.com/you/project" inputMode="url" />
          </label>
          <label className="field">
            <span>Live URL</span>
            <input value={liveUrl} onChange={(event) => setLiveUrl(event.target.value)} placeholder="project.example.com" inputMode="url" />
          </label>
          <label className="field field-span">
            <span>Tech stack <small>Separate tags with commas</small></span>
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="React, TypeScript, SQLite" />
          </label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary">{project ? 'Save changes' : 'Create project'}</button>
        </div>
      </form>
    </Modal>
  );
}
