import { useEffect, useRef, useState } from 'react';
import { downloadBackup, parseBackup, useHub } from '../lib/store';
import type { AppData } from '../types';
import { Icon } from './Icon';
import { Modal } from './UI';

export function DataManager({ open, onClose, notify }: { open: boolean; onClose: () => void; notify: (message: string) => void }) {
  const { data, persistence, replaceData, resetData, loadSampleData, setTheme, setWeekStartsOn, setStaleAfterDays } = useHub();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ data: AppData; filename: string } | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState<'sample' | 'reset' | null>(null);

  useEffect(() => {
    if (!open) return;
    setPending(null);
    setError('');
    setConfirming(null);
  }, [open]);

  const readFile = async (file?: File) => {
    if (!file) return;
    setError('');
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('That file is larger than 20 MB. Choose a Solo Dev Hub JSON backup.');
      const parsed = parseBackup(await file.text());
      setPending({ data: parsed, filename: file.name });
    } catch (reason) {
      setPending(null);
      setError(reason instanceof Error ? reason.message : 'The backup could not be read.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    replaceData(pending.data);
    notify(`Restored ${pending.data.projects.length} projects from ${pending.filename}.`);
    setPending(null);
    onClose();
  };

  const confirmDestructive = () => {
    if (confirming === 'sample') {
      loadSampleData();
      notify('Sample workspace loaded. Every item is editable.');
    } else if (confirming === 'reset') {
      resetData();
      notify('Workspace cleared. A fresh start.');
    }
    setConfirming(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Workspace & data" description="Your work stays in this browser. Back it up before switching devices or clearing site data." size="lg">
      <div className="settings-scroll">
        <section className="settings-section">
          <div className="settings-heading"><div><h3>Preferences</h3><p>Small adjustments to how your hub works.</p></div><Icon name="command" /></div>
          <div className="preference-row">
            <div><strong>Appearance</strong><span>Dark is the default workspace.</span></div>
            <div className="segmented compact">
              <button className={data.settings.theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')}><Icon name="moon" size={14} /> Dark</button>
              <button className={data.settings.theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')}><Icon name="sun" size={14} /> Light</button>
            </div>
          </div>
          <div className="preference-row">
            <div><strong>Week starts on</strong><span>Used by time summaries and charts.</span></div>
            <select value={data.settings.weekStartsOn} onChange={(event) => setWeekStartsOn(Number(event.target.value) as 0 | 1)} aria-label="Week starts on">
              <option value={1}>Monday</option><option value={0}>Sunday</option>
            </select>
          </div>
          <div className="preference-row">
            <div><strong>Attention threshold</strong><span>Flag projects after this many quiet days.</span></div>
            <select value={data.settings.staleAfterDays} onChange={(event) => setStaleAfterDays(Number(event.target.value))} aria-label="Project inactivity threshold">
              {[7, 14, 21, 30, 45, 60].map((days) => <option key={days} value={days}>{days} days</option>)}
            </select>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-heading"><div><h3>Portable backup</h3><p>One readable JSON file contains projects, tasks, inbox items, timers, and checklists.</p></div><Icon name="data" /></div>
          <div className="data-summary">
            <span><b>{data.projects.length}</b> projects</span><span><b>{data.tasks.length}</b> tasks</span><span><b>{data.ideas.length}</b> inbox items</span><span><b>{data.timeEntries.length}</b> time entries</span>
          </div>
          <div className="data-actions">
            <button className="button primary" onClick={() => { downloadBackup(data); notify('JSON backup downloaded.'); }}><Icon name="download" size={16} /> Export JSON</button>
            <button className="button secondary" onClick={() => fileRef.current?.click()}><Icon name="upload" size={16} /> Import JSON</button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(event) => readFile(event.target.files?.[0])} />
          </div>
          <div className={persistence === 'saved' ? 'storage-note success' : 'storage-note error'}>
            <Icon name={persistence === 'saved' ? 'check-circle' : 'warning'} size={16} />
            {persistence === 'saved' ? 'Local saving is working. Changes persist across reloads.' : 'Browser storage is unavailable. Export a backup before closing this tab.'}
          </div>
          {error && <div className="import-error" role="alert"><Icon name="warning" size={17} /><span>{error}</span></div>}
          {pending && (
            <div className="import-preview">
              <div><span className="eyebrow">Ready to restore</span><h4>{pending.filename}</h4><p>{pending.data.projects.length} projects · {pending.data.tasks.length} tasks · {pending.data.ideas.length} inbox items · {pending.data.timeEntries.length} time entries</p></div>
              <p className="warning-copy">Importing replaces the current workspace. Export first if you want to keep it.</p>
              <div className="modal-actions"><button className="button secondary" onClick={() => setPending(null)}>Cancel</button><button className="button primary" onClick={confirmImport}>Replace & restore</button></div>
            </div>
          )}
        </section>

        <section className="settings-section danger-zone">
          <div className="settings-heading"><div><h3>Start over or explore</h3><p>Sample data is optional and only loaded when you ask.</p></div><Icon name="reset" /></div>
          <div className="data-actions">
            <button className="button secondary" onClick={() => setConfirming('sample')}>Load sample workspace</button>
            <button className="button danger" onClick={() => setConfirming('reset')}><Icon name="trash" size={15} /> Clear workspace</button>
          </div>
          {confirming && <div className="confirm-strip" role="alertdialog" aria-label="Confirm workspace replacement"><p>{confirming === 'reset' ? 'Permanently clear everything in this browser?' : 'Replace your current workspace with editable sample data?'}</p><div><button className="button secondary small" onClick={() => setConfirming(null)}>Keep my data</button><button className="button danger small" onClick={confirmDestructive}>Yes, replace it</button></div></div>}
        </section>
      </div>
    </Modal>
  );
}
