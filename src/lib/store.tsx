import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  AppData,
  AppView,
  BackupEnvelope,
  Idea,
  IdeaKind,
  LaunchItem,
  Project,
  ProjectChecklist,
  ProjectInput,
  ProjectStatus,
  Task,
  TaskInput,
  TaskPriority,
  TaskStatus,
  Theme,
  TimeEntry,
} from '../types';
import { LAUNCH_TEMPLATE } from './launchTemplate';
import { addDays, downloadText, PROJECT_COLORS, startOfWeek } from './utils';

export const STORAGE_KEY = 'solo-dev-hub:data:v1';

export function makeId(prefix: string) {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${id}`;
}

const now = () => new Date().toISOString();

export function createEmptyData(theme: Theme = 'dark'): AppData {
  return {
    version: 1,
    projects: [],
    tasks: [],
    ideas: [],
    timeEntries: [],
    checklists: [],
    settings: { theme, weekStartsOn: 1, staleAfterDays: 14 },
  };
}

type Loose = Record<string, any>;
const asObject = (value: unknown, label: string): Loose => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} is not a valid object.`);
  return value as Loose;
};
const text = (value: unknown, fallback = '') => typeof value === 'string' ? value : fallback;
const validDate = (value: unknown, fallback: string) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : fallback;
const oneOf = <T extends string>(value: unknown, values: readonly T[], fallback: T): T => values.includes(value as T) ? value as T : fallback;

function normalizeData(input: unknown): AppData {
  const raw = asObject(input, 'Backup');
  const requiredArrays = ['projects', 'tasks', 'ideas', 'timeEntries', 'checklists'] as const;
  requiredArrays.forEach((key) => {
    if (!Array.isArray(raw[key])) throw new Error(`Backup is missing the “${key}” collection.`);
  });
  const timestamp = now();
  const projectStatuses: ProjectStatus[] = ['idea', 'building', 'launched', 'paused'];
  const taskStatuses: TaskStatus[] = ['todo', 'doing', 'done'];
  const priorities: TaskPriority[] = ['low', 'medium', 'high'];
  const ideaKinds: IdeaKind[] = ['idea', 'bug'];

  const projects: Project[] = raw.projects.map((value: unknown, index: number) => {
    const item = asObject(value, `Project ${index + 1}`);
    if (!text(item.id) || !text(item.name).trim()) throw new Error(`Project ${index + 1} needs an id and name.`);
    return {
      id: text(item.id),
      name: text(item.name).trim(),
      description: text(item.description),
      status: oneOf(item.status, projectStatuses, 'idea'),
      repoUrl: text(item.repoUrl),
      liveUrl: text(item.liveUrl),
      tags: Array.isArray(item.tags) ? item.tags.filter((tag: unknown): tag is string => typeof tag === 'string').slice(0, 20) : [],
      color: /^#[0-9a-f]{6}$/i.test(text(item.color)) ? text(item.color) : PROJECT_COLORS[index % PROJECT_COLORS.length],
      archived: item.archived === true,
      createdAt: validDate(item.createdAt, timestamp),
      updatedAt: validDate(item.updatedAt, timestamp),
    };
  });
  const projectIds = new Set(projects.map((project) => project.id));
  if (projectIds.size !== projects.length) throw new Error('Backup contains duplicate project ids.');

  const tasks: Task[] = raw.tasks.map((value: unknown, index: number) => {
    const item = asObject(value, `Task ${index + 1}`);
    if (!text(item.id) || !text(item.title).trim()) throw new Error(`Task ${index + 1} needs an id and title.`);
    if (!projectIds.has(text(item.projectId))) throw new Error(`Task “${text(item.title)}” points to a missing project.`);
    const status = oneOf(item.status, taskStatuses, 'todo');
    return {
      id: text(item.id),
      projectId: text(item.projectId),
      title: text(item.title).trim(),
      notes: text(item.notes),
      status,
      priority: oneOf(item.priority, priorities, 'medium'),
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(text(item.dueDate)) ? text(item.dueDate) : '',
      createdAt: validDate(item.createdAt, timestamp),
      updatedAt: validDate(item.updatedAt, timestamp),
      completedAt: status === 'done' ? validDate(item.completedAt, validDate(item.updatedAt, timestamp)) : null,
      sourceIdeaId: text(item.sourceIdeaId) || undefined,
    };
  });

  const ideas: Idea[] = raw.ideas.map((value: unknown, index: number) => {
    const item = asObject(value, `Inbox item ${index + 1}`);
    if (!text(item.id) || !text(item.text).trim()) throw new Error(`Inbox item ${index + 1} needs an id and text.`);
    const conversion = item.convertedTo && typeof item.convertedTo === 'object' ? asObject(item.convertedTo, 'Conversion') : null;
    return {
      id: text(item.id),
      text: text(item.text).trim(),
      kind: oneOf(item.kind, ideaKinds, 'idea'),
      projectId: projectIds.has(text(item.projectId)) ? text(item.projectId) : null,
      createdAt: validDate(item.createdAt, timestamp),
      convertedTo: conversion && ['task', 'project'].includes(text(conversion.kind)) && text(conversion.id)
        ? { kind: text(conversion.kind) as 'task' | 'project', id: text(conversion.id) }
        : null,
    };
  });

  const timeEntries: TimeEntry[] = raw.timeEntries.map((value: unknown, index: number) => {
    const item = asObject(value, `Time entry ${index + 1}`);
    if (!text(item.id) || !projectIds.has(text(item.projectId))) throw new Error(`Time entry ${index + 1} points to a missing project.`);
    const startedAt = validDate(item.startedAt, '');
    if (!startedAt) throw new Error(`Time entry ${index + 1} has an invalid start time.`);
    return {
      id: text(item.id) || makeId('time'),
      projectId: text(item.projectId),
      note: text(item.note),
      startedAt,
      endedAt: item.endedAt === null ? null : validDate(item.endedAt, startedAt),
    };
  }).sort((a: TimeEntry, b: TimeEntry) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  let foundRunning = false;
  for (let index = timeEntries.length - 1; index >= 0; index -= 1) {
    if (timeEntries[index].endedAt === null) {
      if (foundRunning) timeEntries[index].endedAt = timeEntries[index + 1]?.startedAt ?? timestamp;
      foundRunning = true;
    }
  }

  const checklists: ProjectChecklist[] = raw.checklists.map((value: unknown, index: number) => {
    const item = asObject(value, `Checklist ${index + 1}`);
    if (!projectIds.has(text(item.projectId))) throw new Error(`Checklist ${index + 1} points to a missing project.`);
    return {
      projectId: text(item.projectId),
      attachedAt: validDate(item.attachedAt, timestamp),
      updatedAt: validDate(item.updatedAt, timestamp),
      items: Array.isArray(item.items) ? item.items.map((entry: unknown, itemIndex: number): LaunchItem => {
        const launchItem = asObject(entry, `Checklist item ${itemIndex + 1}`);
        const done = launchItem.done === true;
        return {
          id: text(launchItem.id) || makeId('check'),
          label: text(launchItem.label, 'Untitled launch step'),
          description: text(launchItem.description),
          group: oneOf(launchItem.group, ['Foundation', 'Trust', 'Operations', 'Custom'] as const, 'Custom'),
          done,
          completedAt: done ? validDate(launchItem.completedAt, timestamp) : null,
        };
      }) : [],
    };
  });

  const settings = raw.settings && typeof raw.settings === 'object' ? asObject(raw.settings, 'Settings') : {};
  return {
    version: 1,
    projects,
    tasks,
    ideas,
    timeEntries,
    checklists,
    settings: {
      theme: oneOf(settings.theme, ['dark', 'light'] as const, 'dark'),
      weekStartsOn: settings.weekStartsOn === 0 ? 0 : 1,
      staleAfterDays: Math.min(90, Math.max(7, Number(settings.staleAfterDays) || 14)),
    },
  };
}

export function parseBackup(json: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON. Choose a Solo Dev Hub backup file.');
  }
  const object = asObject(parsed, 'Backup');
  return normalizeData(object.data ?? object);
}

export function loadData(): AppData {
  if (typeof window === 'undefined') return createEmptyData();
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return createEmptyData();
    return parseBackup(saved);
  } catch (error) {
    console.warn('Solo Dev Hub could not restore local data:', error);
    return createEmptyData();
  }
}

export function saveData(data: AppData) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function downloadBackup(data: AppData) {
  const envelope: BackupEnvelope = { app: 'Solo Dev Hub', version: 1, exportedAt: now(), data };
  const date = new Date().toISOString().slice(0, 10);
  downloadText(`solo-dev-hub-${date}.json`, JSON.stringify(envelope, null, 2));
}

export function createSampleData(theme: Theme = 'dark'): AppData {
  const data = createEmptyData(theme);
  const current = new Date();
  const ago = (days: number, hour = 10) => {
    const date = new Date(current);
    date.setDate(date.getDate() - days);
    date.setHours(hour, 20, 0, 0);
    return date.toISOString();
  };
  const project = (name: string, status: ProjectStatus, color: string, description: string, tags: string[], updatedDays: number): Project => {
    const id = makeId('project');
    return {
      id, name, status, color, description, tags, archived: false,
      repoUrl: `https://github.com/solo-dev/${name.toLowerCase().replace(/\s+/g, '-')}`,
      liveUrl: status === 'launched' ? `https://${name.toLowerCase().replace(/\s+/g, '-')}.example.com` : '',
      createdAt: ago(45 + updatedDays), updatedAt: ago(updatedDays),
    };
  };
  const drift = project('Driftnote', 'building', '#c8f56a', 'A calm, local-first journal for tracking decisions and the context behind them.', ['React', 'TypeScript', 'IndexedDB'], 1);
  const relay = project('Relay', 'idea', '#a78bfa', 'A lightweight status page that turns uptime checks into a useful public incident timeline.', ['Hono', 'SQLite', 'Cron'], 19);
  const formfelt = project('Formfelt', 'launched', '#5eead4', 'Form endpoints for tiny sites, with sensible spam controls and email routing.', ['SvelteKit', 'Postgres', 'Resend'], 5);
  const quiet = project('Quiet Hours', 'paused', '#fb923c', 'A menu-bar focus companion that protects deep-work blocks across calendars.', ['Tauri', 'Rust', 'React'], 28);
  data.projects = [drift, relay, formfelt, quiet];

  const task = (projectId: string, title: string, status: TaskStatus, priority: TaskPriority, days: number, notes = ''): Task => ({
    id: makeId('task'), projectId, title, status, priority, notes, dueDate: '',
    createdAt: ago(days + 2), updatedAt: ago(days), completedAt: status === 'done' ? ago(days) : null,
  });
  data.tasks = [
    task(drift.id, 'Design the empty journal state', 'done', 'medium', 1),
    task(drift.id, 'Add full-text search across entries', 'doing', 'high', 0, 'Keep indexing local and debounce the index rebuild.'),
    task(drift.id, 'Export a decision as Markdown', 'todo', 'medium', 0),
    task(drift.id, 'Test import with a 10 MB journal', 'todo', 'low', 2),
    task(relay.id, 'Compare hosted uptime providers', 'todo', 'medium', 18),
    task(relay.id, 'Sketch the incident timeline model', 'todo', 'high', 19),
    task(formfelt.id, 'Publish the spam-filter postmortem', 'doing', 'medium', 3),
    task(formfelt.id, 'Add custom redirect after submit', 'done', 'high', 5),
    task(formfelt.id, 'Set up quarterly backup restore drill', 'todo', 'high', 8),
    task(quiet.id, 'Revisit calendar API scope', 'todo', 'low', 28),
  ];
  data.ideas = [
    { id: makeId('idea'), text: 'Weekly review that surfaces decisions I keep reopening', kind: 'idea', projectId: drift.id, createdAt: ago(0, 8), convertedTo: null },
    { id: makeId('idea'), text: 'Firefox loses the selected tag after importing a backup', kind: 'bug', projectId: drift.id, createdAt: ago(1, 18), convertedTo: null },
    { id: makeId('idea'), text: 'A tiny redirect service with signed expiring links', kind: 'idea', projectId: null, createdAt: ago(3), convertedTo: null },
    { id: makeId('idea'), text: 'Webhook deliveries need an exponential backoff schedule', kind: 'bug', projectId: formfelt.id, createdAt: ago(6), convertedTo: null },
  ];
  const monday = startOfWeek(current, 1);
  const entry = (projectId: string, day: number, hour: number, minutes: number, note: string, weekOffset = 0): TimeEntry => {
    const start = addDays(monday, day + weekOffset * 7);
    start.setHours(hour, 0, 0, 0);
    const end = new Date(start.getTime() + minutes * 60000);
    return { id: makeId('time'), projectId, note, startedAt: start.toISOString(), endedAt: end.toISOString() };
  };
  data.timeEntries = [
    entry(drift.id, 0, 9, 95, 'Search index prototype'),
    entry(drift.id, 2, 20, 70, 'Markdown export'),
    entry(formfelt.id, 1, 18, 50, 'Postmortem outline'),
    entry(drift.id, 3, 8, 45, 'Weekly review flow'),
    entry(relay.id, 1, 11, 85, 'Provider research', -1),
    entry(formfelt.id, 4, 16, 120, 'Redirect rule engine', -1),
  ];
  const checklist = (projectId: string, completed: number): ProjectChecklist => ({
    projectId, attachedAt: ago(20), updatedAt: ago(2),
    items: LAUNCH_TEMPLATE.map((item, index) => ({ ...item, done: index < completed, completedAt: index < completed ? ago(10 - index) : null })),
  });
  data.checklists = [checklist(drift.id, 4), checklist(formfelt.id, 8)];
  return data;
}

interface HubContextValue {
  data: AppData;
  persistence: 'saved' | 'error';
  addProject: (input: ProjectInput) => Project;
  updateProject: (id: string, patch: Partial<ProjectInput>) => void;
  archiveProject: (id: string, archived: boolean) => void;
  addTask: (input: TaskInput) => Task;
  updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'projectId' | 'createdAt'>>) => void;
  moveTask: (id: string, status: TaskStatus) => void;
  deleteTask: (id: string) => void;
  captureIdea: (textValue: string, kind: IdeaKind, projectId?: string | null) => Idea;
  convertIdeaToTask: (ideaId: string, projectId: string) => Task | null;
  convertIdeaToProject: (ideaId: string) => Project | null;
  removeIdea: (id: string) => void;
  startTimer: (projectId: string, note?: string) => void;
  stopTimer: () => void;
  addTimeEntry: (projectId: string, startedAt: string, endedAt: string, note?: string) => TimeEntry | null;
  deleteTimeEntry: (id: string) => void;
  attachChecklist: (projectId: string) => void;
  toggleChecklistItem: (projectId: string, itemId: string) => void;
  addChecklistItem: (projectId: string, label: string, description?: string) => void;
  removeChecklistItem: (projectId: string, itemId: string) => void;
  resetChecklist: (projectId: string) => void;
  detachChecklist: (projectId: string) => void;
  setTheme: (theme: Theme) => void;
  setWeekStartsOn: (weekStartsOn: 0 | 1) => void;
  setStaleAfterDays: (days: number) => void;
  replaceData: (data: AppData) => void;
  resetData: () => void;
  loadSampleData: () => void;
}

const HubContext = createContext<HubContextValue | null>(null);

export function HubProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(loadData);
  const [persistence, setPersistence] = useState<'saved' | 'error'>('saved');

  useEffect(() => {
    try {
      saveData(data);
      setPersistence('saved');
    } catch (error) {
      console.error('Solo Dev Hub could not save locally:', error);
      setPersistence('error');
    }
    document.documentElement.dataset.theme = data.settings.theme;
    document.documentElement.style.colorScheme = data.settings.theme;
  }, [data]);

  const value = useMemo<HubContextValue>(() => ({
    data,
    persistence,
    addProject(input) {
      const timestamp = now();
      const project: Project = {
        id: makeId('project'),
        name: input.name.trim(),
        description: input.description?.trim() ?? '',
        status: input.status ?? 'idea',
        repoUrl: input.repoUrl?.trim() ?? '',
        liveUrl: input.liveUrl?.trim() ?? '',
        tags: [...new Set((input.tags ?? []).map((tag) => tag.trim()).filter(Boolean))].slice(0, 20),
        color: input.color ?? PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length],
        archived: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      setData((previous) => ({ ...previous, projects: [project, ...previous.projects] }));
      return project;
    },
    updateProject(id, patch) {
      setData((previous) => ({
        ...previous,
        projects: previous.projects.map((project) => project.id === id ? {
          ...project,
          ...patch,
          name: patch.name === undefined ? project.name : patch.name.trim(),
          tags: patch.tags ? [...new Set(patch.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 20) : project.tags,
          updatedAt: now(),
        } : project),
      }));
    },
    archiveProject(id, archived) {
      const timestamp = now();
      setData((previous) => ({
        ...previous,
        projects: previous.projects.map((project) => project.id === id ? { ...project, archived, updatedAt: timestamp } : project),
        timeEntries: previous.timeEntries.map((entry) => entry.projectId === id && archived && !entry.endedAt ? { ...entry, endedAt: timestamp } : entry),
      }));
    },
    addTask(input) {
      const timestamp = now();
      const status = input.status ?? 'todo';
      const task: Task = {
        id: makeId('task'),
        projectId: input.projectId,
        title: input.title.trim(),
        notes: input.notes?.trim() ?? '',
        status,
        priority: input.priority ?? 'medium',
        dueDate: input.dueDate ?? '',
        createdAt: timestamp,
        updatedAt: timestamp,
        completedAt: status === 'done' ? timestamp : null,
        sourceIdeaId: input.sourceIdeaId,
      };
      setData((previous) => ({ ...previous, tasks: [task, ...previous.tasks] }));
      return task;
    },
    updateTask(id, patch) {
      setData((previous) => ({
        ...previous,
        tasks: previous.tasks.map((task) => {
          if (task.id !== id) return task;
          const status = patch.status ?? task.status;
          return { ...task, ...patch, status, updatedAt: now(), completedAt: status === 'done' ? (task.completedAt ?? now()) : null };
        }),
      }));
    },
    moveTask(id, status) {
      setData((previous) => ({
        ...previous,
        tasks: previous.tasks.map((task) => task.id === id && task.status !== status
          ? { ...task, status, updatedAt: now(), completedAt: status === 'done' ? now() : null }
          : task),
      }));
    },
    deleteTask(id) {
      setData((previous) => ({ ...previous, tasks: previous.tasks.filter((task) => task.id !== id) }));
    },
    captureIdea(textValue, kind, projectId = null) {
      const idea: Idea = { id: makeId('idea'), text: textValue.trim(), kind, projectId: projectId || null, createdAt: now(), convertedTo: null };
      setData((previous) => ({ ...previous, ideas: [idea, ...previous.ideas] }));
      return idea;
    },
    convertIdeaToTask(ideaId, projectId) {
      const idea = data.ideas.find((item) => item.id === ideaId);
      if (!idea || idea.convertedTo || !data.projects.some((project) => project.id === projectId)) return null;
      const timestamp = now();
      const task: Task = {
        id: makeId('task'), projectId, title: idea.text, notes: `Captured in the ${idea.kind} inbox.`, status: 'todo',
        priority: idea.kind === 'bug' ? 'high' : 'medium', dueDate: '', createdAt: timestamp, updatedAt: timestamp,
        completedAt: null, sourceIdeaId: idea.id,
      };
      setData((previous) => ({
        ...previous,
        tasks: [task, ...previous.tasks],
        ideas: previous.ideas.map((item) => item.id === ideaId ? { ...item, projectId, convertedTo: { kind: 'task', id: task.id } } : item),
      }));
      return task;
    },
    convertIdeaToProject(ideaId) {
      const idea = data.ideas.find((item) => item.id === ideaId);
      if (!idea || idea.convertedTo) return null;
      const timestamp = now();
      const project: Project = {
        id: makeId('project'), name: idea.text.slice(0, 80), description: idea.text, status: 'idea', repoUrl: '', liveUrl: '', tags: [],
        color: PROJECT_COLORS[data.projects.length % PROJECT_COLORS.length], archived: false, createdAt: timestamp, updatedAt: timestamp,
      };
      setData((previous) => ({
        ...previous,
        projects: [project, ...previous.projects],
        ideas: previous.ideas.map((item) => item.id === ideaId ? { ...item, convertedTo: { kind: 'project', id: project.id } } : item),
      }));
      return project;
    },
    removeIdea(id) {
      setData((previous) => ({ ...previous, ideas: previous.ideas.filter((idea) => idea.id !== id) }));
    },
    startTimer(projectId, note = '') {
      const timestamp = now();
      setData((previous) => {
        const current = previous.timeEntries.find((entry) => !entry.endedAt);
        if (current?.projectId === projectId) return previous;
        const entry: TimeEntry = { id: makeId('time'), projectId, note: note.trim(), startedAt: timestamp, endedAt: null };
        return {
          ...previous,
          timeEntries: [...previous.timeEntries.map((item) => !item.endedAt ? { ...item, endedAt: timestamp } : item), entry],
        };
      });
    },
    stopTimer() {
      const timestamp = now();
      setData((previous) => ({ ...previous, timeEntries: previous.timeEntries.map((entry) => !entry.endedAt ? { ...entry, endedAt: timestamp } : entry) }));
    },
    addTimeEntry(projectId, startedAt, endedAt, note = '') {
      if (!projectId || !Number.isFinite(Date.parse(startedAt)) || !Number.isFinite(Date.parse(endedAt)) || Date.parse(endedAt) <= Date.parse(startedAt)) return null;
      const entry: TimeEntry = { id: makeId('time'), projectId, note: note.trim(), startedAt, endedAt };
      setData((previous) => ({ ...previous, timeEntries: [...previous.timeEntries, entry] }));
      return entry;
    },
    deleteTimeEntry(id) {
      setData((previous) => ({ ...previous, timeEntries: previous.timeEntries.filter((entry) => entry.id !== id) }));
    },
    attachChecklist(projectId) {
      const timestamp = now();
      setData((previous) => previous.checklists.some((list) => list.projectId === projectId) ? previous : {
        ...previous,
        checklists: [...previous.checklists, {
          projectId, attachedAt: timestamp, updatedAt: timestamp,
          items: LAUNCH_TEMPLATE.map((item) => ({ ...item, done: false, completedAt: null })),
        }],
      });
    },
    toggleChecklistItem(projectId, itemId) {
      const timestamp = now();
      setData((previous) => ({
        ...previous,
        checklists: previous.checklists.map((list) => list.projectId === projectId ? {
          ...list, updatedAt: timestamp,
          items: list.items.map((item) => item.id === itemId ? { ...item, done: !item.done, completedAt: !item.done ? timestamp : null } : item),
        } : list),
      }));
    },
    addChecklistItem(projectId, label, description = '') {
      if (!label.trim()) return;
      const timestamp = now();
      setData((previous) => ({
        ...previous,
        checklists: previous.checklists.map((list) => list.projectId === projectId ? {
          ...list, updatedAt: timestamp,
          items: [...list.items, { id: makeId('check'), label: label.trim(), description: description.trim(), group: 'Custom', done: false, completedAt: null }],
        } : list),
      }));
    },
    removeChecklistItem(projectId, itemId) {
      setData((previous) => ({
        ...previous,
        checklists: previous.checklists.map((list) => list.projectId === projectId ? { ...list, updatedAt: now(), items: list.items.filter((item) => item.id !== itemId) } : list),
      }));
    },
    resetChecklist(projectId) {
      setData((previous) => ({
        ...previous,
        checklists: previous.checklists.map((list) => list.projectId === projectId ? { ...list, updatedAt: now(), items: list.items.map((item) => ({ ...item, done: false, completedAt: null })) } : list),
      }));
    },
    detachChecklist(projectId) {
      setData((previous) => ({ ...previous, checklists: previous.checklists.filter((list) => list.projectId !== projectId) }));
    },
    setTheme(theme) {
      setData((previous) => ({ ...previous, settings: { ...previous.settings, theme } }));
    },
    setWeekStartsOn(weekStartsOn) {
      setData((previous) => ({ ...previous, settings: { ...previous.settings, weekStartsOn } }));
    },
    setStaleAfterDays(days) {
      setData((previous) => ({ ...previous, settings: { ...previous.settings, staleAfterDays: Math.min(90, Math.max(7, days)) } }));
    },
    replaceData(next) {
      setData(next);
    },
    resetData() {
      setData((previous) => createEmptyData(previous.settings.theme));
    },
    loadSampleData() {
      setData((previous) => createSampleData(previous.settings.theme));
    },
  }), [data, persistence]);

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}

export function useHub() {
  const context = useContext(HubContext);
  if (!context) throw new Error('useHub must be used inside HubProvider');
  return context;
}

export type { AppView };
