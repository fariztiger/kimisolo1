export type ProjectStatus = 'idea' | 'building' | 'launched' | 'paused';
export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type IdeaKind = 'idea' | 'bug';
export type Theme = 'dark' | 'light';
export type AppView = 'dashboard' | 'projects' | 'ideas' | 'time' | 'launch';

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  repoUrl: string;
  liveUrl: string;
  tags: string[];
  color: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  sourceIdeaId?: string;
}

export interface Idea {
  id: string;
  text: string;
  kind: IdeaKind;
  projectId: string | null;
  createdAt: string;
  convertedTo: { kind: 'task' | 'project'; id: string } | null;
}

export interface TimeEntry {
  id: string;
  projectId: string;
  note: string;
  startedAt: string;
  endedAt: string | null;
}

export interface LaunchItem {
  id: string;
  label: string;
  description: string;
  group: 'Foundation' | 'Trust' | 'Operations' | 'Custom';
  done: boolean;
  completedAt: string | null;
}

export interface ProjectChecklist {
  projectId: string;
  attachedAt: string;
  updatedAt: string;
  items: LaunchItem[];
}

export interface HubSettings {
  theme: Theme;
  weekStartsOn: 0 | 1;
  staleAfterDays: number;
}

export interface AppData {
  version: 1;
  projects: Project[];
  tasks: Task[];
  ideas: Idea[];
  timeEntries: TimeEntry[];
  checklists: ProjectChecklist[];
  settings: HubSettings;
}

export interface ProjectInput {
  name: string;
  description?: string;
  status?: ProjectStatus;
  repoUrl?: string;
  liveUrl?: string;
  tags?: string[];
  color?: string;
}

export interface TaskInput {
  projectId: string;
  title: string;
  notes?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string;
  sourceIdeaId?: string;
}

export interface BackupEnvelope {
  app: 'Solo Dev Hub';
  version: 1;
  exportedAt: string;
  data: AppData;
}
