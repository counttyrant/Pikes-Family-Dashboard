import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Candy, Gift, Lock, Mountain, Snowflake, Sparkles, TreePine, Unlock, X } from 'lucide-react';
import { db } from '../db';
import { PARENT_AUTO_LOCK_MS, PARENT_PASSCODE } from '../constants/parentControls';
import { addSantaEntry, deleteSantaEntry } from '../services/storage';
import type { FamilyMember, SantaEntryKind } from '../types';
import '../styles/santa.css';

interface EntryDraft {
  member: FamilyMember;
  kind: SantaEntryKind;
}

function EntryDialog({
  draft, saving, error, onSave, onClose,
}: {
  draft: EntryDraft;
  saving: boolean;
  error: string;
  onSave: (reason: string) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const treat = draft.kind === 'treat';

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      className="santa-dialog no-swipe"
      aria-labelledby="santa-entry-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <form onSubmit={(event) => { event.preventDefault(); onSave(reason); }}>
        <div className="flex items-start justify-between gap-4">
          <h2 id="santa-entry-title" className="text-2xl font-bold">
            {treat ? 'A treat' : 'A piece of coal'} for {draft.member.name}
          </h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cancel entry" className="santa-icon-button">
            <X size={20} />
          </button>
        </div>
        <p className="mt-2 text-sm text-emerald-100/80">
          {treat ? 'Celebrate a kind or helpful choice.' : 'A reminder to try a kinder choice next time.'}
        </p>
        <label htmlFor="santa-reason" className="mt-5 mb-2 block font-semibold">Reason (optional)</label>
        <input
          id="santa-reason"
          autoFocus
          maxLength={240}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={treat ? 'Helped tidy up without being asked' : 'What can we work on together?'}
          className="santa-input w-full"
        />
        {error && <p role="alert" className="mt-3 text-red-200">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={saving} className="santa-button santa-button-muted">Cancel</button>
          <button type="submit" disabled={saving} className="santa-button santa-button-treat">
            {saving ? 'Saving...' : treat ? 'Add treat' : 'Add coal'}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}

export default function SantaList() {
  const members = useLiveQuery(() => db.familyMembers.toArray());
  const entries = useLiveQuery(() => db.santaEntries.orderBy('createdAt').reverse().toArray());
  const [locked, setLocked] = useState(true);
  const [showUnlock, setShowUnlock] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [historyMemberId, setHistoryMemberId] = useState('');
  const autoLockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockedUntil = useRef(0);
  const busy = useRef(false);

  const lock = useCallback(() => {
    if (autoLockTimer.current) clearTimeout(autoLockTimer.current);
    unlockedUntil.current = 0;
    setLocked(true);
    setDraft(null);
    setShowUnlock(false);
    setPin('');
    setPinError('');
  }, []);

  const resetAutoLock = () => {
    if (autoLockTimer.current) clearTimeout(autoLockTimer.current);
    unlockedUntil.current = Date.now() + PARENT_AUTO_LOCK_MS;
    autoLockTimer.current = setTimeout(lock, PARENT_AUTO_LOCK_MS);
  };

  useEffect(() => {
    const onVisibilityChange = () => { if (document.hidden) lock(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (autoLockTimer.current) clearTimeout(autoLockTimer.current);
    };
  }, [lock]);

  const requireUnlocked = () => {
    if (Date.now() >= unlockedUntil.current) {
      lock();
      setError('Parent controls are locked. Unlock to make changes.');
      return false;
    }
    return true;
  };

  const unlock = (event: FormEvent) => {
    event.preventDefault();
    if (pin !== PARENT_PASSCODE) {
      setPinError('Incorrect passcode. Please try again.');
      setPin('');
      return;
    }
    setLocked(false);
    setShowUnlock(false);
    setPin('');
    setPinError('');
    setError('');
    resetAutoLock();
  };

  const openEntry = (member: FamilyMember, kind: SantaEntryKind) => {
    if (!requireUnlocked() || busy.current) return;
    resetAutoLock();
    setError('');
    setDraft({ member, kind });
  };

  const saveEntry = async (reason: string) => {
    if (!requireUnlocked() || !draft || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    resetAutoLock();
    try {
      await addSantaEntry({ memberId: draft.member.id, kind: draft.kind, reason });
      setAnnouncement(`${draft.kind === 'treat' ? 'Treat' : 'Coal'} added for ${draft.member.name}.`);
      setDraft(null);
    } catch (err) {
      console.error("Could not save Santa's list entry:", err);
      setError('Could not save the entry. Please try again.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const removeEntry = async (id: string, name: string, kind: SantaEntryKind) => {
    if (!requireUnlocked() || busy.current) return;
    if (!window.confirm(`Remove this ${kind === 'treat' ? 'treat' : 'piece of coal'} for ${name}?`)) return;
    if (!requireUnlocked()) return;
    busy.current = true;
    setSaving(true);
    setError('');
    resetAutoLock();
    try {
      await deleteSantaEntry(id);
      setAnnouncement(`Entry removed for ${name}.`);
    } catch (err) {
      console.error("Could not remove Santa's list entry:", err);
      setError('Could not remove the entry. Please try again.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const memberById = new Map((members ?? []).map((member) => [member.id, member]));
  const visibleEntries = (entries ?? []).filter((entry) =>
    memberById.has(entry.memberId) && (!historyMemberId || entry.memberId === historyMemberId),
  );
  const totals = new Map<string, { coal: number; treat: number }>();
  for (const entry of entries ?? []) {
    const total = totals.get(entry.memberId) ?? { coal: 0, treat: 0 };
    total[entry.kind]++;
    totals.set(entry.memberId, total);
  }

  return (
    <main className="santa-page min-h-screen px-4 pt-20 pb-28 sm:px-8">
      <div className="santa-garland" aria-hidden="true" />
      <div className="relative mx-auto max-w-6xl">
        <header className="text-center">
          <div className="mb-3 flex items-center justify-center gap-4 text-amber-200" aria-hidden="true">
            <Snowflake size={24} /><TreePine size={46} /><Gift size={32} /><TreePine size={46} /><Snowflake size={24} />
          </div>
          <p className="text-xs font-bold tracking-[0.3em] uppercase text-amber-200">North Pole Family Department</p>
          <h1 className="santa-title mt-3 text-3xl font-bold sm:text-5xl">Santa's List: Naughty or Nice</h1>
          <p className="mx-auto mt-3 max-w-xl text-emerald-100">
            Celebrate kind choices, learn from tricky moments. There is always time for a little more kindness.
          </p>
          <p className="mt-2 text-xs text-emerald-100/70">Running totals until entries are removed. Saved on this device.</p>
        </header>

        <div className="no-swipe my-6 flex flex-wrap items-center justify-center gap-3">
          <span className="flex items-center gap-2 text-sm text-emerald-100">
            {locked ? <Lock size={16} /> : <Unlock size={16} />}
            {locked ? 'Viewing only' : 'Parent controls unlocked'}
          </span>
          <button
            type="button"
            className="santa-button santa-button-muted"
            onClick={() => {
              if (!locked) lock();
              else { setShowUnlock(!showUnlock); setPin(''); setPinError(''); }
            }}
          >
            {locked ? showUnlock ? 'Cancel unlock' : 'Unlock parent controls' : 'Lock parent controls'}
          </button>
        </div>
        {showUnlock && (
          <form onSubmit={unlock} className="no-swipe santa-panel mx-auto mb-6 max-w-sm p-5">
            <label htmlFor="santa-pin" className="mb-2 block font-semibold">Enter the Chores passcode</label>
            <input
              id="santa-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoComplete="off"
              autoFocus
              required
              value={pin}
              onChange={(event) => { setPin(event.target.value.replace(/\D/g, '')); setPinError(''); }}
              className="santa-input w-full text-center tracking-[0.5em]"
            />
            {pinError && <p role="alert" className="mt-2 text-red-200">{pinError}</p>}
            <button type="submit" className="santa-button santa-button-treat mt-3 w-full">Unlock</button>
            <p className="mt-3 text-xs text-emerald-100/70">Locks after 3 minutes without an update.</p>
          </form>
        )}
        <p role="status" className="mb-4 text-center text-sm text-amber-200">{announcement}</p>
        {error && !draft && <p role="alert" className="mb-4 text-center text-red-200">{error}</p>}

        {!members || !entries ? (
          <p role="status" className="text-center">Checking the list...</p>
        ) : members.length === 0 ? (
          <div className="santa-panel p-8 text-center">
            <Gift className="mx-auto mb-3 text-amber-200" size={40} />
            <h2 className="text-2xl font-bold">Make room on Santa's list</h2>
            <p className="mt-2 text-emerald-100">Add children in Settings under Family Members to get started.</p>
          </div>
        ) : (
          <>
            <section aria-label="Children's coal and treat totals" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {members.map((member) => {
                const total = totals.get(member.id) ?? { coal: 0, treat: 0 };
                return (
                  <article key={member.id} aria-label={`${member.name}'s list`} className="santa-panel overflow-hidden">
                    <div className="santa-card-ribbon" aria-hidden="true" />
                    <div className="p-5">
                      <div className="mb-5 flex items-center gap-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-amber-200 text-xl font-bold" style={{ backgroundColor: member.color }}>
                          {member.avatar ? <img src={member.avatar} alt="" className="h-full w-full object-cover" /> : member.name.slice(0, 2).toUpperCase()}
                        </div>
                        <h2 className="min-w-0 break-words text-2xl font-bold">{member.name}</h2>
                        <Sparkles className="ml-auto shrink-0 text-amber-200" aria-hidden="true" size={22} />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="santa-total bg-emerald-950/60">
                          <Candy className="mx-auto text-amber-200" size={30} aria-hidden="true" />
                          <p className="my-1 text-4xl font-bold text-amber-100">{total.treat}</p>
                          <p className="text-sm">Treats</p>
                        </div>
                        <div className="santa-total bg-slate-950/50">
                          <Mountain className="mx-auto text-slate-300" size={30} aria-hidden="true" />
                          <p className="my-1 text-4xl font-bold">{total.coal}</p>
                          <p className="text-sm">Coal</p>
                        </div>
                      </div>
                      <p className="mt-4 text-center text-sm text-emerald-100">
                        {total.coal + total.treat === 0 ? 'A fresh page of Christmas possibilities.' : 'Every kind choice makes a difference.'}
                      </p>
                      {!locked && (
                        <div className="no-swipe mt-4 grid grid-cols-2 gap-3">
                          <button type="button" disabled={saving} onClick={() => openEntry(member, 'treat')} className="santa-button santa-button-treat" aria-label={`Add treat for ${member.name}`}>Add treat</button>
                          <button type="button" disabled={saving} onClick={() => openEntry(member, 'coal')} className="santa-button santa-button-coal" aria-label={`Add coal for ${member.name}`}>Add coal</button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>

            <section className="santa-panel mt-8 p-5 sm:p-6" aria-labelledby="santa-history-title">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 id="santa-history-title" className="flex items-center gap-2 text-2xl font-bold"><Gift className="text-amber-200" aria-hidden="true" /> Santa's notebook</h2>
                <label className="no-swipe flex items-center gap-2 text-sm">
                  Show
                  <select value={historyMemberId} onChange={(event) => setHistoryMemberId(event.target.value)} className="santa-input max-w-52">
                    <option value="">Everyone</option>
                    {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                  </select>
                </label>
              </div>
              {visibleEntries.length === 0 ? (
                <p className="py-4 text-center text-emerald-100">No entries yet. The next kind choice could be a treat!</p>
              ) : (
                <ul className="divide-y divide-emerald-100/15">
                  {visibleEntries.map((entry) => {
                    const member = memberById.get(entry.memberId)!;
                    return (
                      <li key={entry.id} className="flex items-start gap-3 py-4">
                        {entry.kind === 'treat' ? <Candy className="mt-1 shrink-0 text-amber-200" aria-hidden="true" /> : <Mountain className="mt-1 shrink-0 text-slate-300" aria-hidden="true" />}
                        <div className="min-w-0 flex-1">
                          <p className="break-words font-semibold">{member.name} <span className="font-normal text-emerald-100">received {entry.kind === 'treat' ? 'a treat' : 'a piece of coal'}</span></p>
                          {entry.reason && <p className="mt-1 break-words text-sm text-emerald-50">{entry.reason}</p>}
                          <time dateTime={entry.createdAt.toISOString()} className="mt-1 block text-xs text-emerald-100/70">
                            {entry.createdAt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                          </time>
                        </div>
                        {!locked && <button type="button" disabled={saving} onClick={() => removeEntry(entry.id, member.name, entry.kind)} className="no-swipe santa-icon-button shrink-0" aria-label={`Remove ${entry.kind} entry for ${member.name}`} title="Remove entry"><X size={20} /></button>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
        {draft && <EntryDialog draft={draft} saving={saving} error={error} onSave={saveEntry} onClose={() => { setDraft(null); setError(''); }} />}
      </div>
    </main>
  );
}
