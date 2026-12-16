import type { AppData, Project, ProjectStatus, TaskStatus, TimeEntry } from '../types';

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; color: string }> = {
  idea: { label: 'Idea', color: '#a78bfa' },
  building: { label: 'Building', color: '#c8f56a' },
  launched: { label: 'Launched', color: '#5eead4' },
  paused: { label: 'Paused', color: '#94a3b8' },
};

export const TASK_COLUMNS: Array<{ id: TaskStatus; label: string; hint: string }> = [
  { id: 'todo', label: 'Todo', hint: 'Up next' },
  { id: 'doing', label: 'Doing', hint: 'In motion' },
  { id: 'done', label: 'Done', hint: 'Shipped' },
];

export const PROJECT_COLORS = ['#c8f56a', '#5eead4', '#a78bfa', '#fb923c', '#60a5fa', '#f472b6'];

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function startOfWeek(date: Date, weekStartsOn: 0 | 1 = 1) {
  const result = new Date(date);
  const shift = weekStartsOn === 1 ? (result.getDay() + 6) % 7 : result.getDay();
  result.setDate(result.getDate() - shift);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function entryMsInRange(entry: TimeEntry, start: Date, end: Date, now = new Date()) {
  const entryStart = new Date(entry.startedAt).getTime();
  const rawEnd = entry.endedAt ? new Date(entry.endedAt).getTime() : now.getTime();
  if (!Number.isFinite(entryStart) || !Number.isFinite(rawEnd)) return 0;
  const entryEnd = Math.min(rawEnd, now.getTime());
  return Math.max(0, Math.min(entryEnd, end.getTime()) - Math.max(entryStart, start.getTime()));
}

export function formatDuration(ms: number, compact = false) {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (compact) return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatTimer(ms: number) {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatHours(ms: number) {
  return (Math.max(0, ms) / 3600000).toFixed(1);
}

export function relativeDate(iso: string, now = new Date()) {
  const then = new Date(iso);
  const diff = now.getTime() - then.getTime();
  const future = diff < 0;
  const abs = Math.abs(diff);
  const minutes = Math.floor(abs / 60000);
  if (minutes < 1) return future ? 'in a moment' : 'just now';
  if (minutes < 60) return future ? `in ${minutes}m` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return future ? `in ${hours}h` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return future ? `in ${days}d` : `${days}d ago`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: then.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

export function projectLastActivity(project: Project, data: AppData) {
  const timestamps = [project.createdAt, project.updatedAt];
  data.tasks.forEach((task) => {
    if (task.projectId === project.id) timestamps.push(task.createdAt, task.updatedAt);
  });
  data.timeEntries.forEach((entry) => {
    if (entry.projectId === project.id) timestamps.push(entry.startedAt, entry.endedAt ?? entry.startedAt);
  });
  data.ideas.forEach((idea) => {
    if (idea.projectId === project.id) timestamps.push(idea.createdAt);
  });
  data.checklists.forEach((checklist) => {
    if (checklist.projectId === project.id) timestamps.push(checklist.attachedAt, checklist.updatedAt);
  });
  return timestamps.reduce((latest, value) => {
    const time = new Date(value).getTime();
    return Number.isFinite(time) && time > latest ? time : latest;
  }, 0);
}

export function safeUrl(url: string) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function downloadText(filename: string, contents: string, type = 'application/json') {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'P';
}
