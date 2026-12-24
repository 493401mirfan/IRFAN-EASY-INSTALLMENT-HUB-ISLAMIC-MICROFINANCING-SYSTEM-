import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  Edit3,
  FolderPlus,
  ListTodo,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  createTask,
  createTaskList,
  deleteTask,
  GoogleTaskItem,
  GoogleTaskList,
  GoogleTasksApiError,
  listTaskLists,
  listTasks,
  updateTask,
} from '../../services/googleTasksService';
import { InstallmentStatus } from '../../types/erp';
import { formatPKR, formatShortDate } from '../../utils/formatters';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

type PendingMutation =
  | { kind: 'toggle'; task: GoogleTaskItem; nextStatus: 'needsAction' | 'completed' }
  | { kind: 'edit'; task: GoogleTaskItem; title: string; notes: string; dueDate: string }
  | { kind: 'delete'; task: GoogleTaskItem };

function isoDueToDateInput(due?: string): string {
  if (!due) return '';
  return due.slice(0, 10);
}

export const GoogleTasksView: React.FC = () => {
  const { data, googleAccessToken, authorizeGoogleTasks, clearGoogleTasksSession, notify } = useERP();

  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const [lists, setLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);

  const [filter, setFilter] = useState<'all' | 'needsAction' | 'completed'>('all');
  const [search, setSearch] = useState('');

  // Create task list modal
  const [newListOpen, setNewListOpen] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  const [creatingList, setCreatingList] = useState(false);

  // Create task modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createNotes, setCreateNotes] = useState('');
  const [createDue, setCreateDue] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  // Edit task form modal (submits into confirmation modal)
  const [editingTask, setEditingTask] = useState<GoogleTaskItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDue, setEditDue] = useState('');

  // Mandatory explicit confirmation modal for any update/delete mutation
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [mutating, setMutating] = useState(false);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof GoogleTasksApiError && (err.status === 401 || err.status === 403)) {
        setNeedsReauth(true);
        if (err.status === 401) {
          clearGoogleTasksSession();
        }
        setApiError(
          err.status === 401
            ? 'Your Google Tasks session expired. Please reconnect with Google to continue.'
            : 'Google Tasks permission was denied. Please reconnect and grant Tasks access.'
        );
        return;
      }
      setApiError(err instanceof Error ? err.message : fallback);
    },
    [clearGoogleTasksSession]
  );

  const loadLists = useCallback(
    async (token: string) => {
      setLoadingLists(true);
      setApiError(null);
      setNeedsReauth(false);
      try {
        const fetched = await listTaskLists(token);
        setLists(fetched);
        if (fetched.length > 0) {
          setSelectedListId((prev) => (fetched.some((l) => l.id === prev) ? prev : fetched[0].id));
        } else {
          setSelectedListId('');
          setTasks([]);
        }
      } catch (err) {
        handleApiError(err, 'Failed to load Google Task lists.');
      } finally {
        setLoadingLists(false);
      }
    },
    [handleApiError]
  );

  const loadTasksForList = useCallback(
    async (token: string, listId: string) => {
      if (!listId) {
        setTasks([]);
        return;
      }
      setLoadingTasks(true);
      setApiError(null);
      try {
        const fetched = await listTasks(token, listId);
        setTasks(fetched);
      } catch (err) {
        handleApiError(err, 'Failed to load tasks from Google Tasks.');
      } finally {
        setLoadingTasks(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (googleAccessToken) {
      loadLists(googleAccessToken);
    } else {
      setLists([]);
      setTasks([]);
      setSelectedListId('');
    }
  }, [googleAccessToken, loadLists]);

  useEffect(() => {
    if (googleAccessToken && selectedListId) {
      loadTasksForList(googleAccessToken, selectedListId);
    }
  }, [googleAccessToken, selectedListId, loadTasksForList]);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError(null);
    setApiError(null);
    setNeedsReauth(false);
    try {
      await authorizeGoogleTasks();
      notify('success', 'Connected to Google Tasks.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.';
      setConnectError(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAccessToken || !newListTitle.trim()) return;
    setCreatingList(true);
    try {
      const created = await createTaskList(googleAccessToken, newListTitle.trim());
      setLists((prev) => [...prev, created]);
      setSelectedListId(created.id);
      setNewListTitle('');
      setNewListOpen(false);
      notify('success', `Created Google Task list "${created.title}".`);
    } catch (err) {
      handleApiError(err, 'Could not create Google Task list.');
    } finally {
      setCreatingList(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAccessToken || !selectedListId || !createTitle.trim()) return;
    setCreatingTask(true);
    try {
      const created = await createTask(googleAccessToken, selectedListId, {
        title: createTitle.trim(),
        notes: createNotes.trim(),
        dueDate: createDue,
      });
      setTasks((prev) => [created, ...prev]);
      setCreateTitle('');
      setCreateNotes('');
      setCreateDue('');
      setCreateOpen(false);
      notify('success', `Added "${created.title}" to Google Tasks.`);
    } catch (err) {
      handleApiError(err, 'Could not create task.');
    } finally {
      setCreatingTask(false);
    }
  };

  const openEditModal = (task: GoogleTaskItem) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditNotes(task.notes || '');
    setEditDue(isoDueToDateInput(task.due));
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editTitle.trim()) return;
    setPendingMutation({
      kind: 'edit',
      task: editingTask,
      title: editTitle.trim(),
      notes: editNotes.trim(),
      dueDate: editDue,
    });
    setEditingTask(null);
  };

  const executeConfirmedMutation = async () => {
    if (!pendingMutation || !googleAccessToken || !selectedListId) return;
    setMutating(true);
    try {
      if (pendingMutation.kind === 'toggle') {
        const updated = await updateTask(googleAccessToken, selectedListId, pendingMutation.task.id, {
          status: pendingMutation.nextStatus,
        });
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        notify(
          'success',
          pendingMutation.nextStatus === 'completed'
            ? `Marked "${updated.title}" completed.`
            : `Reopened "${updated.title}".`
        );
      } else if (pendingMutation.kind === 'edit') {
        const updated = await updateTask(googleAccessToken, selectedListId, pendingMutation.task.id, {
          title: pendingMutation.title,
          notes: pendingMutation.notes,
          dueDate: pendingMutation.dueDate,
        });
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        notify('success', `Updated "${updated.title}" in Google Tasks.`);
      } else if (pendingMutation.kind === 'delete') {
        await deleteTask(googleAccessToken, selectedListId, pendingMutation.task.id);
        setTasks((prev) => prev.filter((t) => t.id !== pendingMutation.task.id));
        notify('success', `Deleted "${pendingMutation.task.title}" from Google Tasks.`);
      }
      setPendingMutation(null);
    } catch (err) {
      handleApiError(err, 'Failed to apply change in Google Tasks.');
      setPendingMutation(null);
    } finally {
      setMutating(false);
    }
  };

  // Real ERP due installments that staff can prepare as Google Tasks follow-ups
  const dueFollowUps = useMemo(() => {
    const items: {
      key: string;
      customerName: string;
      agreementNo: string;
      installmentNo: number;
      dueDate: string;
      amountDue: number;
      status: InstallmentStatus;
      phone: string;
    }[] = [];
    for (const agr of data.agreements) {
      const cust = data.customers.find((c) => c.id === agr.customerId);
      for (const row of agr.schedule) {
        if (row.status === InstallmentStatus.Overdue || row.status === InstallmentStatus.DueToday) {
          items.push({
            key: `${agr.id}-${row.id}`,
            customerName: agr.customerName,
            agreementNo: agr.agreementNo,
            installmentNo: row.installmentNo,
            dueDate: row.dueDate,
            amountDue: Math.max(0, row.amountDueManual - row.amountPaid),
            status: row.status,
            phone: cust?.whatsapp || cust?.phone || '',
          });
        }
      }
    }
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 6);
  }, [data.agreements, data.customers]);

  const prepareFollowUpTask = (item: (typeof dueFollowUps)[number]) => {
    setCreateTitle(`Follow up: ${item.customerName} (${item.agreementNo} #${item.installmentNo})`);
    setCreateDue(item.dueDate);
    setCreateNotes(
      `Installment follow-up for ${item.customerName}\nAgreement: ${item.agreementNo} (#${item.installmentNo})\nRemaining Due (Manual): ${formatPKR(item.amountDue)}\nPhone/WhatsApp: ${item.phone || 'N/A'}\nState: ${item.status}`
    );
    setCreateOpen(true);
  };

  const activeList = lists.find((l) => l.id === selectedListId) || null;

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter !== 'all' && t.status !== filter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, filter, search]);

  const pendingCount = tasks.filter((t) => t.status === 'needsAction').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  // Signed-out / No live access token UX (never show fake/mock Google Tasks!)
  if (!googleAccessToken) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">Google Tasks</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Connect your Google account to view and manage live task lists alongside your ERP collection workflow
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 max-w-2xl mx-auto text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#EEF2F9] border border-[#0A2A66]/15 flex items-center justify-center mx-auto">
            <ListTodo className="w-6 h-6 text-[#0A2A66]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-display font-bold text-[#0A2A66]">
              Connect Google Tasks
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
              With your permission, connecting <strong>Google Tasks</strong> lets you view your task lists, create follow-up tasks from due installments, mark items complete, update notes, and remove finished tasks directly inside this ERP.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 max-w-md mx-auto">
            Access tokens stay strictly in browser memory for security and are cleared automatically when you sign out or refresh the page.
          </div>

          {(connectError || apiError) && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 max-w-md mx-auto">
              {connectError || apiError}
            </div>
          )}

          <div className="pt-1 flex justify-center">
            <GoogleSignInButton
              onClick={handleConnect}
              disabled={connecting}
              label={connecting ? 'Connecting Google Tasks...' : 'Sign in with Google'}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">Google Tasks</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live task lists synced from your Google account · Explicit confirmation required for updates and deletions
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingLists || loadingTasks}
            onClick={() => loadLists(googleAccessToken)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLists || loadingTasks ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setNewListOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New List
          </button>
          <button
            type="button"
            disabled={!selectedListId}
            onClick={() => {
              setCreateTitle('');
              setCreateNotes('');
              setCreateDue('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-45 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Task
          </button>
        </div>
      </div>

      {/* Inline API Error / Re-Auth Prompt */}
      {apiError && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{apiError}</span>
          </div>
          <div className="flex items-center gap-2">
            {needsReauth ? (
              <button
                type="button"
                onClick={handleConnect}
                className="px-3 py-1.5 rounded-md bg-[#0A2A66] text-white font-semibold cursor-pointer"
              >
                Reconnect Google
              </button>
            ) : (
              <button
                type="button"
                onClick={() => loadLists(googleAccessToken)}
                className="px-3 py-1.5 rounded-md border border-red-300 bg-white font-semibold cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar: Task Lists */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xs font-display font-bold text-[#0A2A66] uppercase tracking-wider">
                Task Lists
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {lists.length}
              </span>
            </div>

            {loadingLists ? (
              <div className="p-4 space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-9 rounded-lg bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : lists.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No Google Task lists found in this account. Create one to get started.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {lists.map((list) => {
                  const active = list.id === selectedListId;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      onClick={() => setSelectedListId(list.id)}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#EEF2F9] text-[#0A2A66] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{list.title}</span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick-prepare from live ERP Due/Overdue Installments */}
          {dueFollowUps.length > 0 && selectedListId && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h2 className="text-xs font-display font-bold text-[#0A2A66] uppercase tracking-wider">
                  Add Follow-Up from Due Installments
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {dueFollowUps.map((item) => (
                  <div key={item.key} className="p-3.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.customerName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {item.agreementNo} · #{item.installmentNo} · {formatShortDate(item.dueDate)}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusText
                          label={item.status}
                          tone={item.status === InstallmentStatus.Overdue ? 'crimson' : 'amber'}
                        />
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700">
                          {formatPKR(item.amountDue)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => prepareFollowUpTask(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-[11px] font-semibold text-[#0A2A66] hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Panel: Tasks */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[480px] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-bold text-[#0A2A66]">
                  {activeList ? activeList.title : 'Select a Task List'}
                </h2>
                {activeList && (
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                    {pendingCount} open · {completedCount} completed
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {([
                  ['all', 'All'],
                  ['needsAction', 'Open'],
                  ['completed', 'Completed'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      filter === key ? 'bg-white text-[#0A2A66] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks by title or notes..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>
          </div>

          {loadingTasks ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : !activeList ? (
            <div className="p-12 text-center text-xs text-slate-500 my-auto">
              Select or create a Google Task list to view your tasks.
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-12 text-center space-y-2 my-auto">
              <ListTodo className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-700">
                {tasks.length === 0 ? 'This task list is empty.' : 'No tasks match your filter.'}
              </div>
              <p className="text-xs text-slate-500">
                Click &ldquo;New Task&rdquo; or add a follow-up from due installments to create a task in Google Tasks.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredTasks.map((task) => {
                const isDone = task.status === 'completed';
                const dueDate = isoDueToDateInput(task.due);
                return (
                  <div
                    key={task.id}
                    className="px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50/60"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingMutation({
                            kind: 'toggle',
                            task,
                            nextStatus: isDone ? 'needsAction' : 'completed',
                          })
                        }
                        aria-label={isDone ? 'Mark task open' : 'Mark task completed'}
                        className="mt-0.5 text-[#0A2A66] hover:text-[#0B7A3E] cursor-pointer shrink-0"
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-5 h-5 text-[#0B7A3E]" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div
                          className={`text-sm font-medium ${
                            isDone ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </div>
                        {task.notes && (
                          <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                            {task.notes}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          {dueDate && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Calendar className="w-3 h-3" />
                              Due {formatShortDate(dueDate)}
                            </span>
                          )}
                          <StatusText
                            label={isDone ? 'Completed' : 'Needs Action'}
                            tone={isDone ? 'emerald' : 'royal'}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        aria-label="Edit task"
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0A2A66] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingMutation({ kind: 'delete', task })}
                        aria-label="Delete task"
                        className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Task List Modal */}
      <Modal
        open={newListOpen}
        onClose={() => setNewListOpen(false)}
        title="New Google Task List"
        subtitle="Creates a real task list in your connected Google account"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateList} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">List Name</label>
            <input
              type="text"
              required
              value={newListTitle}
              onChange={(e) => setNewListTitle(e.target.value)}
              placeholder="e.g., Installment Follow-Ups"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewListOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingList || !newListTitle.trim()}
              className="px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-50 cursor-pointer"
            >
              {creatingList ? 'Creating...' : 'Create List'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Google Task"
        subtitle={activeList ? `Adding to "${activeList.title}"` : undefined}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Task Title</label>
            <input
              type="text"
              required
              value={createTitle}
              onChange={(e) => setCreateTitle(e.target.value)}
              placeholder="e.g., Call customer about KYC verification"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Due Date (Optional)</label>
            <input
              type="date"
              value={createDue}
              onChange={(e) => setCreateDue(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Notes (Optional)</label>
            <textarea
              rows={4}
              value={createNotes}
              onChange={(e) => setCreateNotes(e.target.value)}
              placeholder="Details, agreement number, contact phone..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingTask || !createTitle.trim()}
              className="px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-50 cursor-pointer"
            >
              {creatingTask ? 'Saving...' : 'Add to Google Tasks'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Task Modal */}
      <Modal
        open={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        title="Edit Google Task"
        subtitle="Review changes before confirming the update in Google Tasks"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Task Title</label>
            <input
              type="text"
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Due Date (Optional)</label>
            <input
              type="date"
              value={editDue}
              onChange={(e) => setEditDue(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Notes</label>
            <textarea
              rows={4}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingTask(null)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!editTitle.trim()}
              className="px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-50 cursor-pointer"
            >
              Continue to Confirm
            </button>
          </div>
        </form>
      </Modal>

      {/* Mandatory Explicit Confirmation Modal for Update / Delete */}
      <Modal
        open={Boolean(pendingMutation)}
        onClose={() => !mutating && setPendingMutation(null)}
        title={
          pendingMutation?.kind === 'delete'
            ? 'Confirm Task Deletion'
            : pendingMutation?.kind === 'edit'
            ? 'Confirm Task Update'
            : 'Confirm Status Change'
        }
        subtitle="Explicit confirmation required before modifying Google Tasks data"
        maxWidth="max-w-md"
      >
        {pendingMutation && (
          <div className="space-y-4">
            <p className="text-xs text-slate-700 leading-relaxed">
              {pendingMutation.kind === 'delete' && (
                <>
                  Permanently delete <strong>&ldquo;{pendingMutation.task.title}&rdquo;</strong> from Google Tasks? This action cannot be undone.
                </>
              )}
              {pendingMutation.kind === 'edit' && (
                <>
                  Update <strong>&ldquo;{pendingMutation.task.title}&rdquo;</strong> to{' '}
                  <strong>&ldquo;{pendingMutation.title}&rdquo;</strong> in Google Tasks with your edited notes and due date?
                </>
              )}
              {pendingMutation.kind === 'toggle' && (
                <>
                  Mark <strong>&ldquo;{pendingMutation.task.title}&rdquo;</strong> as{' '}
                  <strong>
                    {pendingMutation.nextStatus === 'completed' ? 'Completed' : 'Needs Action'}
                  </strong>{' '}
                  in Google Tasks?
                </>
              )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingMutation(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={executeConfirmedMutation}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                  pendingMutation.kind === 'delete'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#0A2A66] hover:bg-[#071E4A]'
                }`}
              >
                {mutating
                  ? 'Applying...'
                  : pendingMutation.kind === 'delete'
                  ? 'Delete Task'
                  : 'Confirm'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
