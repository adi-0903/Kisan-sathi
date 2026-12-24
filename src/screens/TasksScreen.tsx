import React, { useState } from 'react';
import { Plus, Calendar, CheckCircle2, Circle, AlertCircle, Clock, Trash2 } from 'lucide-react';
import { ScreenHeader } from '../components/ScreenHeader';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSyncState } from '../lib/store';
import { createSecureId } from '../lib/id';
import { getLocalISODate, parseLocalISODate } from '../lib/date';

export type Task = {
  id: string;
  title: string;
  date: string;
  completed: boolean;
};

export function TasksScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tasks, setTasks] = useSyncState<Task[]>('ks_tasks', []);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDate, setNewTaskDate] = useState('');
  
  const [filterMode, setFilterMode] = useState<'all' | 'urgent'>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || !newTaskDate.trim()) return;
    setTasks([...tasks, { id: createSecureId('tsk'), title, date: newTaskDate, completed: false }]);
    setNewTaskTitle('');
    setNewTaskDate('');
  };

  const toggleTask = (id: string) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter(t => t.id !== id));
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const getTaskStatus = (dateStr: string) => {
    const taskDate = parseLocalISODate(dateStr);
    taskDate.setHours(0, 0, 0, 0);
    const diffTime = taskDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return 'overdue';
    if (diffDays === 0) return 'today';
    if (diffDays <= 2) return 'urgent';
    return 'upcoming';
  };

  // Generate next 14 days for visual calendar
  const calendarDays = Array.from({ length: 14 }).map((_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i - 3);
    return d;
  });

  const formatDateString = (d: Date) => getLocalISODate(d);

  // Filtering
  let displayedTasks = (tasks || []).filter(t => !t.completed);
  
  if (filterMode === 'urgent') {
    displayedTasks = displayedTasks.filter(t => {
      const status = getTaskStatus(t.date);
      return status === 'overdue' || status === 'today' || status === 'urgent';
    });
  }
  
  if (selectedDate) {
    displayedTasks = displayedTasks.filter(t => t.date === selectedDate);
  }

  const completedTasks = selectedDate 
    ? (tasks || []).filter(t => t.completed && t.date === selectedDate)
    : (tasks || []).filter(t => t.completed);

  // Group pending tasks by status for 'all' mode
  const overdueTasks = displayedTasks.filter(t => getTaskStatus(t.date) === 'overdue');
  const otherPendingTasks = displayedTasks.filter(t => getTaskStatus(t.date) !== 'overdue');

  const totalCount = (tasks || []).length;
  const doneCount = (tasks || []).filter(t => t.completed).length;

  return (
    <div className="flex flex-col min-h-screen bg-[#F7FAF3] dark:bg-[#101410]">
      <ScreenHeader
        title={t("schedule_tasks")}
        subtitle={`${doneCount}/${totalCount} completed`}
        onBack={() => { navigate(-1); }}
      />

      <div className="p-4 space-y-5 flex-1 pb-24">
        {/* View Toggles */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#ECEFE7] dark:bg-[#272B26] p-1 rounded-2xl border border-[#BFC9BD]/50 dark:border-[#404940]">
          <button
            type="button"
            onClick={() => { setFilterMode('all'); setSelectedDate(null); }}
            className={`min-h-[40px] text-xs font-bold rounded-xl transition-all ${
              filterMode === 'all' && !selectedDate
                ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#005223] dark:text-[#8ED799] shadow-xs'
                : 'text-[#404940] dark:text-[#BFC9BD]'
            }`}
          >
            {t("all_tasks")}
          </button>
          <button
            type="button"
            onClick={() => { setFilterMode('urgent'); setSelectedDate(null); }}
            className={`min-h-[40px] text-xs font-bold rounded-xl transition-all ${
              filterMode === 'urgent' && !selectedDate
                ? 'bg-[#FFFFFF] dark:bg-[#1C211C] text-[#835400] dark:text-[#FEB64D] shadow-xs'
                : 'text-[#404940] dark:text-[#BFC9BD]'
            }`}
          >
            {t("urgent_overdue")}
          </button>
        </div>

        {/* Visual Calendar Tape */}
        <div className="bg-[#FFFFFF] dark:bg-[#1C211C] rounded-2xl p-4 border border-[#BFC9BD]/80 dark:border-[#404940]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] uppercase tracking-wider">{t("calendar_view")}</h2>
            {selectedDate && (
              <button type="button" onClick={() => { setSelectedDate(null); }} className="text-xs text-[#005223] dark:text-[#8ED799] font-bold">
                {t("clear_date")}
              </button>
            )}
          </div>
          <div className="flex overflow-x-auto gap-2 pb-1 no-scrollbar">
            {calendarDays.map((date, idx) => {
              const dateStr = formatDateString(date);
              const isToday = date.getTime() === today.getTime();
              const isSelected = selectedDate === dateStr;
              const hasPending = (tasks || []).some(t => t.date === dateStr && !t.completed);
              const hasOverdue = (tasks || []).some(t => t.date === dateStr && !t.completed && getTaskStatus(t.date) === 'overdue');

              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => { setSelectedDate(isSelected ? null : dateStr); }}
                  className={`flex-shrink-0 w-13 flex flex-col items-center justify-center py-2.5 rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-[#005223] dark:bg-[#8ED799] border-[#005223] dark:border-[#8ED799] text-white dark:text-[#003916] shadow-xs'
                      : isToday
                        ? 'bg-[#236B38]/10 dark:bg-[#8ED799]/10 border-[#005223]/40 dark:border-[#8ED799]/40 text-[#005223] dark:text-[#8ED799]'
                        : 'bg-[#F1F5ED] dark:bg-[#272B26] border-transparent text-[#404940] dark:text-[#BFC9BD]'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase opacity-80 mb-0.5">
                    {date.toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                  <span className="text-base font-bold font-tabular leading-none">{date.getDate()}</span>
                  <div className="h-1.5 mt-1.5 flex items-center justify-center">
                    {hasOverdue ? (
                      <div className="w-1.5 h-1.5 rounded-full bg-[#C4841D]" />
                    ) : hasPending ? (
                      <div className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white dark:bg-[#003916]' : 'bg-[#005223] dark:bg-[#8ED799]'}`} />
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Add Task Form */}
        <form onSubmit={addTask} className="bg-[#FFFFFF] dark:bg-[#1C211C] p-4 rounded-2xl border border-[#BFC9BD]/80 dark:border-[#404940] space-y-3">
          <h2 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] uppercase tracking-wider">{t("add_new_task")}</h2>
          <input
            type="text"
            aria-label={t("add_new_task")}
            value={newTaskTitle}
            onChange={(e) => { setNewTaskTitle(e.target.value); }}
            placeholder={t("task_placeholder")}
            className="w-full min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3.5 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223]"
          />
          <div className="flex gap-2.5">
            <input
              type="date"
              aria-label="Task date"
              value={newTaskDate}
              onChange={(e) => { setNewTaskDate(e.target.value); }}
              className="flex-1 min-h-[44px] bg-[#F7FAF3] dark:bg-[#101410] border border-[#BFC9BD] dark:border-[#404940] rounded-xl px-3 text-sm text-[#181D18] dark:text-[#E0E4DC] focus:outline-none focus:ring-2 focus:ring-[#005223]/25 focus:border-[#005223] [&::-webkit-calendar-picker-indicator]:dark:invert"
            />
            <button
              type="submit"
              aria-label="Add task"
              disabled={!newTaskTitle.trim() || !newTaskDate}
              className="min-h-[44px] px-5 bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white rounded-xl font-bold text-xs inline-flex items-center gap-1 disabled:opacity-45 transition-all active:scale-95"
            >
              <Plus size={18} />
              <span>Add</span>
            </button>
          </div>
        </form>

        <div className="space-y-5">
          {overdueTasks.length > 0 && (
            <div className="bg-[#FEB64D]/15 dark:bg-[#FEB64D]/10 rounded-2xl p-3.5 border border-[#C4841D]/35">
              <h3 className="text-[11px] font-bold text-[#835400] dark:text-[#FEB64D] tracking-wider uppercase mb-2.5 flex items-center gap-1.5">
                <AlertCircle size={14} aria-hidden="true" /> {t("overdue_tasks")}
              </h3>
              <div className="space-y-2">
                {overdueTasks.map((task) => (
                  <div key={task.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] p-3.5 rounded-xl border border-[#C4841D]/30 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <button type="button" aria-label={`Mark ${task.title} complete`} onClick={() => { toggleTask(task.id); }} className="text-[#C4841D] hover:text-[#005223] transition-colors shrink-0">
                        <Circle size={22} />
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] truncate">{task.title}</p>
                        <div className="flex items-center text-xs font-tabular text-[#835400] dark:text-[#FEB64D] mt-0.5 font-medium">
                          <Calendar size={12} className="mr-1" aria-hidden="true" />
                          {task.date} • Overdue
                        </div>
                      </div>
                    </div>
                    <button type="button" aria-label={`Delete ${task.title}`} onClick={() => { deleteTask(task.id); }} className="w-9 h-9 rounded-full flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0">
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {otherPendingTasks.length > 0 && (
            <div>
              <h3 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase mb-2.5 px-1">
                {selectedDate ? `${t("tasks_on")} ${selectedDate}` : t("upcoming")}
              </h3>
              <div className="space-y-2">
                {otherPendingTasks.map((task) => {
                  const status = getTaskStatus(task.date);
                  return (
                    <div key={task.id} className="bg-[#FFFFFF] dark:bg-[#1C211C] p-3.5 rounded-xl border border-[#BFC9BD]/70 dark:border-[#404940] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <button type="button" aria-label={`Mark ${task.title} complete`} onClick={() => { toggleTask(task.id); }} className="text-[#BFC9BD] dark:text-[#404940] hover:text-[#005223] dark:hover:text-[#8ED799] transition-colors shrink-0">
                          <Circle size={22} />
                        </button>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#181D18] dark:text-[#E0E4DC] truncate">{task.title}</p>
                          <div className="flex items-center text-xs font-tabular text-[#404940] dark:text-[#BFC9BD] mt-0.5">
                            <Calendar size={12} className="mr-1" aria-hidden="true" />
                            <span className={status === 'today' ? 'text-[#005223] dark:text-[#8ED799] font-bold' : ''}>
                              {status === 'today' ? 'Today' : task.date}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button type="button" aria-label={`Delete ${task.title}`} onClick={() => { deleteTask(task.id); }} className="w-9 h-9 rounded-full flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {completedTasks.length > 0 && filterMode !== 'urgent' && (
            <div>
              <h3 className="text-[11px] font-bold text-[#404940] dark:text-[#BFC9BD] tracking-wider uppercase mb-2.5 px-1">{t("completed")}</h3>
              <div className="space-y-2 opacity-80">
                {completedTasks.map((task) => (
                  <div key={task.id} className="bg-[#F1F5ED] dark:bg-[#181D18] p-3.5 rounded-xl border border-[#BFC9BD]/50 dark:border-[#404940] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <button type="button" aria-label={`Mark ${task.title} incomplete`} onClick={() => { toggleTask(task.id); }} className="text-[#005223] dark:text-[#8ED799] shrink-0">
                        <CheckCircle2 size={22} />
                      </button>
                      <p className="text-sm font-medium text-[#404940] dark:text-[#BFC9BD] truncate line-through flex-1">{task.title}</p>
                    </div>
                    <button type="button" aria-label={`Delete ${task.title}`} onClick={() => { deleteTask(task.id); }} className="w-9 h-9 rounded-full flex items-center justify-center text-[#404940] dark:text-[#BFC9BD] hover:text-[#BA1A1A] shrink-0">
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {displayedTasks.length === 0 && completedTasks.length === 0 && (
            <div className="text-center py-10 px-6 bg-[#FFFFFF] dark:bg-[#1C211C] rounded-3xl border border-dashed border-[#BFC9BD] dark:border-[#404940]">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#236B38]/10 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799] flex items-center justify-center">
                <Clock size={24} />
              </div>
              <p className="font-display text-base text-[#181D18] dark:text-[#E0E4DC]">All caught up</p>
              <p className="text-xs text-[#404940] dark:text-[#BFC9BD] mt-1">{t("no_tasks")}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

