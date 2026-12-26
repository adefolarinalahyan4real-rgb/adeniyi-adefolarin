import { useState } from 'react';
import {
  Car,
  Globe,
  Megaphone,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { GameUpdateRecord } from '../firebase/rolesAndUpdates';
import { type UpdateCategory, VALID_UPDATE_CATEGORIES } from '../shared/roles';
import { RoleBadge } from './RoleBadge';

interface UpdatesLogModalProps {
  updates: GameUpdateRecord[];
  isOwner: boolean;
  onClose: () => void;
  onCreateUpdate: (input: {
    title: string;
    version: string;
    message: string;
    category: UpdateCategory;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUpdate: (updateId: string) => Promise<{ ok: boolean; error?: string }>;
}

const CATEGORY_META: Record<
  UpdateCategory,
  { label: string; colorClass: string; icon: typeof Sparkles }
> = {
  update: {
    label: 'Update',
    colorClass: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
    icon: Sparkles,
  },
  cars: {
    label: 'New Cars',
    colorClass: 'bg-rose-500/20 border-rose-400/50 text-rose-300',
    icon: Car,
  },
  multiplayer: {
    label: 'Multiplayer',
    colorClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
    icon: Globe,
  },
  fix: {
    label: 'Bug Fix',
    colorClass: 'bg-amber-500/20 border-amber-400/50 text-amber-300',
    icon: Wrench,
  },
  event: {
    label: 'Event',
    colorClass: 'bg-purple-500/20 border-purple-400/50 text-purple-300',
    icon: Megaphone,
  },
};

function formatDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function UpdatesLogModal({
  updates,
  isOwner,
  onClose,
  onCreateUpdate,
  onDeleteUpdate,
}: UpdatesLogModalProps) {
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState('v2.1');
  const [category, setCategory] = useState<UpdateCategory>('update');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleanTitle = title.trim();
    const cleanMsg = message.trim();
    if (cleanTitle.length < 3) {
      setError('Enter a title of at least 3 characters.');
      return;
    }
    if (cleanMsg.length < 3) {
      setError('Enter update details of at least 3 characters.');
      return;
    }
    setSubmitting(true);
    const res = await onCreateUpdate({
      title: cleanTitle,
      version: version.trim() || 'v1.0',
      message: cleanMsg,
      category,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to publish update.');
      return;
    }
    setTitle('');
    setMessage('');
    setSuccessMsg('Update published to everyone!');
    window.setTimeout(() => setSuccessMsg(null), 2600);
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    const res = await onDeleteUpdate(id);
    setDeletingId(null);
    if (!res.ok) {
      setError(res.error ?? 'Failed to delete update.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[#04070E]/92 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="updates-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] bg-[#0D1526] border border-yellow-400/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.7)] racing-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-yellow-500/15 via-rose-500/10 to-sky-500/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-yellow-500/20 border border-yellow-400/45 flex items-center justify-center text-yellow-300 shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="updates-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide truncate"
              >
                UPDATES LOG
              </h2>
              <p className="text-xs text-slate-300">
                Latest news, new cars, bug fixes & events from the Owner
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Updates Log"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto arcade-scroll flex flex-col gap-5">
          {/* Owner-only Update Composer */}
          {isOwner && (
            <form
              onSubmit={(e) => void handlePublish(e)}
              className="rounded-xl bg-[#070B14] border border-yellow-400/40 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RoleBadge role="owner" size="sm" />
                  <span className="font-display font-bold text-sm text-white">
                    Post a New Update
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">Visible to all players</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  data-testid="update-title-input"
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Update title (e.g. Creator YT-R Hypercar!)"
                  className="sm:col-span-6 px-3.5 py-2.5 rounded-lg bg-[#0D1526] border border-slate-700 focus:border-yellow-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
                <input
                  type="text"
                  maxLength={20}
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="Version (v2.1)"
                  className="sm:col-span-2 px-3 py-2.5 rounded-lg bg-[#0D1526] border border-slate-700 focus:border-yellow-400 focus:outline-none text-sm font-mono-num text-yellow-300 placeholder:text-slate-500"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as UpdateCategory)}
                  className="sm:col-span-4 px-3 py-2.5 rounded-lg bg-[#0D1526] border border-slate-700 focus:border-yellow-400 focus:outline-none text-sm text-white cursor-pointer"
                >
                  {VALID_UPDATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={3}
                data-testid="update-message-input"
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write patch notes, new cars, track updates, or events..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D1526] border border-slate-700 focus:border-yellow-400 focus:outline-none text-sm text-white placeholder:text-slate-500 resize-y"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold">
                  {error && <span className="text-rose-400">{error}</span>}
                  {successMsg && <span className="text-emerald-400">{successMsg}</span>}
                </div>
                <button
                  type="submit"
                  data-testid="publish-update-button"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-gradient-to-r from-yellow-400 to-orange-500 hover:from-yellow-300 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {submitting ? 'PUBLISHING...' : 'PUBLISH UPDATE'}
                </button>
              </div>
            </form>
          )}

          {!isOwner && error && (
            <div className="px-3.5 py-2 rounded-lg bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Updates Feed */}
          {updates.length === 0 ? (
            <div className="rounded-xl bg-[#070B14] border border-slate-800 py-14 px-6 flex flex-col items-center text-center gap-2">
              <Megaphone className="w-10 h-10 text-slate-600" />
              <div className="font-display text-lg font-bold text-slate-200">
                No Updates Posted Yet
              </div>
              <p className="text-xs text-slate-400 max-w-sm">
                {isOwner
                  ? 'Use the form above to publish your first update log entry for all racers.'
                  : 'Check back soon for new cars, events, and racing updates from the Owner.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {updates.map((upd) => {
                const cat = CATEGORY_META[upd.category] ?? CATEGORY_META.update;
                const Icon = cat.icon;
                return (
                  <article
                    key={upd.id}
                    className="rounded-xl bg-[#070B14] border border-slate-800 hover:border-slate-700 p-4 flex flex-col gap-2 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${cat.colorClass}`}
                        >
                          <Icon className="w-3 h-3" />
                          {cat.label}
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-yellow-300 bg-yellow-500/10 border border-yellow-400/25 px-1.5 py-0.5 rounded">
                          {upd.version}
                        </span>
                        <h3 className="font-display text-lg font-bold text-white leading-tight">
                          {upd.title}
                        </h3>
                      </div>

                      {isOwner && (
                        <button
                          type="button"
                          aria-label={`Delete update ${upd.title}`}
                          disabled={deletingId === upd.id}
                          onClick={() => void handleDelete(upd.id)}
                          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-950 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {upd.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-300">{upd.authorName}</span>
                      <RoleBadge role={upd.authorRole} size="xs" />
                      <span>·</span>
                      <span>{formatDate(upd.createdAtMs)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
