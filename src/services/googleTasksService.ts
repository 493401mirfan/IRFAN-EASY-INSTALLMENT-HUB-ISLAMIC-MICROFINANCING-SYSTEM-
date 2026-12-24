const TASKS_API_BASE = 'https://tasks.googleapis.com/tasks/v1';

export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
  selfLink?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string; // RFC 3339 timestamp e.g. 2026-12-30T00:00:00.000Z
  completed?: string;
  updated?: string;
  position?: string;
  webViewLink?: string;
}

export interface CreateGoogleTaskInput {
  title: string;
  notes?: string;
  dueDate?: string; // YYYY-MM-DD
}

export interface UpdateGoogleTaskInput {
  title?: string;
  notes?: string;
  dueDate?: string; // YYYY-MM-DD or '' to clear
  status?: 'needsAction' | 'completed';
}

export class GoogleTasksApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleTasksApiError';
    this.status = status;
  }
}

function toRfc3339Due(dateStr?: string): string | undefined {
  if (!dateStr || !dateStr.trim()) return undefined;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00.000Z`;
  }
  return trimmed;
}

async function tasksFetch<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${TASKS_API_BASE}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
  });

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    const msg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google Tasks API error (HTTP ${res.status})`;
    throw new GoogleTasksApiError(msg, res.status);
  }

  return data as T;
}

export async function listTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const data = await tasksFetch<{ items?: GoogleTaskList[] }>(
    '/users/@me/lists?maxResults=100',
    accessToken
  );
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createTaskList(
  accessToken: string,
  title: string
): Promise<GoogleTaskList> {
  return tasksFetch<GoogleTaskList>('/users/@me/lists', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title: title.trim() }),
  });
}

export async function listTasks(
  accessToken: string,
  taskListId: string
): Promise<GoogleTaskItem[]> {
  const encodedList = encodeURIComponent(taskListId);
  const data = await tasksFetch<{ items?: GoogleTaskItem[] }>(
    `/lists/${encodedList}/tasks?showCompleted=true&showHidden=true&maxResults=100`,
    accessToken
  );
  return Array.isArray(data?.items) ? data.items : [];
}

export async function createTask(
  accessToken: string,
  taskListId: string,
  input: CreateGoogleTaskInput
): Promise<GoogleTaskItem> {
  const encodedList = encodeURIComponent(taskListId);
  const body: Record<string, string> = {
    title: input.title.trim(),
    status: 'needsAction',
  };
  if (input.notes?.trim()) body.notes = input.notes.trim();
  const due = toRfc3339Due(input.dueDate);
  if (due) body.due = due;

  return tasksFetch<GoogleTaskItem>(`/lists/${encodedList}/tasks`, accessToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateTask(
  accessToken: string,
  taskListId: string,
  taskId: string,
  patch: UpdateGoogleTaskInput
): Promise<GoogleTaskItem> {
  const encodedList = encodeURIComponent(taskListId);
  const encodedTask = encodeURIComponent(taskId);
  const body: Record<string, string | null> = {};

  if (patch.title !== undefined) body.title = patch.title.trim();
  if (patch.notes !== undefined) body.notes = patch.notes.trim();
  if (patch.status !== undefined) {
    body.status = patch.status;
    body.completed = patch.status === 'completed' ? new Date().toISOString() : null;
  }
  if (patch.dueDate !== undefined) {
    body.due = patch.dueDate.trim() ? toRfc3339Due(patch.dueDate) || null : null;
  }

  return tasksFetch<GoogleTaskItem>(
    `/lists/${encodedList}/tasks/${encodedTask}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteTask(
  accessToken: string,
  taskListId: string,
  taskId: string
): Promise<void> {
  const encodedList = encodeURIComponent(taskListId);
  const encodedTask = encodeURIComponent(taskId);
  await tasksFetch<void>(`/lists/${encodedList}/tasks/${encodedTask}`, accessToken, {
    method: 'DELETE',
  });
}
