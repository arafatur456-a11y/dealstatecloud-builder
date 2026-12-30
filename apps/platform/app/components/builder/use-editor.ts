'use client';
/**
 * The builder's state: the site's config with undo and redo, saved by itself shortly after each change. Unsaved
 * work is also kept in the browser, and offered again if the tab was closed before it reached the server.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { validateSite, type Problem, type SiteConfig, type SiteContent, type TemplateManifest } from '@dsb/schema';
import type { BT } from '../../../lib/builder-i18n';
import { pathKey, setAt, type Path } from '../../../lib/builder-model';

interface History {
  config: SiteConfig;
  past: SiteConfig[];
  future: SiteConfig[];
  lastKey: string | null;
  lastAt: number;
}

type Action =
  | { type: 'change'; change: (config: SiteConfig) => SiteConfig; key: string | null; at: number }
  | { type: 'undo' }
  | { type: 'redo' };

const HISTORY = 100;
/** Typing in one field within this time is one undo step. */
const COALESCE_MS = 1200;

function reducer(state: History, action: Action): History {
  switch (action.type) {
    case 'change': {
      const config = action.change(state.config);
      if (config === state.config) return state;
      const { at } = action;
      if (action.key && action.key === state.lastKey && at - state.lastAt < COALESCE_MS)
        return { ...state, config, lastAt: at };
      return {
        config,
        past: [...state.past.slice(-(HISTORY - 1)), state.config],
        future: [],
        lastKey: action.key,
        lastAt: at,
      };
    }
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        config: previous,
        past: state.past.slice(0, -1),
        future: [state.config, ...state.future],
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { config: next, past: [...state.past, state.config], future: rest, lastKey: null, lastAt: 0 };
    }
  }
}

export type SaveState = 'saved' | 'pending' | 'saving' | 'invalid' | 'conflict' | 'error';
const SAVE_DELAY = 600;

interface Backup {
  revision: number;
  config: SiteConfig;
}

export interface Editor {
  config: SiteConfig;
  problems: Problem[];
  /** The config as it stands can be shown and saved. */
  valid: boolean;
  /** Changes the config; changes with the same key within a moment are one undo step. */
  change: (change: (config: SiteConfig) => SiteConfig, key?: string | null) => void;
  set: (path: Path, value: unknown, coalesce?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saveState: SaveState;
  /** Counts the saves; savedConfig is what the last one stored. */
  version: number;
  savedConfig: SiteConfig;
  revision: () => number;
  /** Saves now. True once everything is stored. */
  flush: () => Promise<boolean>;
  /** Unsaved work found from an earlier visit. */
  backup: SiteConfig | null;
  restore: () => void;
  discard: () => void;
}

export function useEditor(
  site: { id: string; revision: number },
  initial: SiteConfig,
  content: SiteContent,
  manifest: TemplateManifest,
  t: BT,
): Editor {
  const [history, dispatch] = useReducer(reducer, {
    config: initial,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
  });
  const { config } = history;

  const localProblems = useMemo(() => {
    const result = validateSite({ config, content }, manifest, 'draft');
    return result.ok ? [] : result.problems;
  }, [config, content, manifest]);
  const [serverProblems, setServerProblems] = useState<Problem[]>([]);

  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saved, setSaved] = useState({ config: initial, version: 0 });
  const configRef = useRef(config);
  const savedRef = useRef(initial);
  const revisionRef = useRef(site.revision);
  const inFlight = useRef<Promise<SaveState> | null>(null);
  const conflict = useRef(false);
  const opened = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const problemsRef = useRef(localProblems);
  useEffect(() => {
    configRef.current = config;
    problemsRef.current = localProblems;
  });

  /* --- the copy in the browser --- */
  const backupKey = `dsb:draft:${site.id}`;
  const [backup, setBackup] = useState<SiteConfig | null>(null);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(backupKey) ?? 'null') as Backup | null;
      if (!stored) return;
      const fits =
        stored.revision === site.revision &&
        JSON.stringify(stored.config) !== JSON.stringify(initial) &&
        validateSite({ config: stored.config, content }, manifest, 'draft').ok;
      if (fits) setBackup(stored.config);
      else localStorage.removeItem(backupKey);
    } catch {
      // No storage (private window): nothing to restore.
    }
    // once, for what an earlier visit left
  }, []);
  const store = useCallback(
    (value: SiteConfig | null) => {
      try {
        if (value) localStorage.setItem(backupKey, JSON.stringify({ revision: revisionRef.current, config: value }));
        else localStorage.removeItem(backupKey);
      } catch {
        // Full or blocked storage: autosave still works.
      }
    },
    [backupKey],
  );

  /* --- autosave --- */
  const send = useCallback(async (): Promise<SaveState> => {
    const sending = configRef.current;
    if (conflict.current) return 'conflict';
    if (sending === savedRef.current) return 'saved';
    if (problemsRef.current.length) return 'invalid';
    setSaveState('saving');
    try {
      const res = await fetch(`/api/sites/${site.id}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: revisionRef.current, config: sending }),
      });
      const body = (await res.json().catch(() => ({}))) as { revision?: number; problems?: Problem[] };
      if (res.ok && typeof body.revision === 'number') {
        revisionRef.current = body.revision;
        savedRef.current = sending;
        setServerProblems([]);
        setSaved((s) => ({ config: sending, version: s.version + 1 }));
        if (configRef.current !== sending) return 'pending';
        store(null);
        return 'saved';
      }
      if (res.status === 409) {
        conflict.current = true;
        return 'conflict';
      }
      if (res.status === 422) {
        setServerProblems(body.problems ?? []);
        return 'invalid';
      }
      if (res.status === 401) window.location.href = '/sign-in';
    } catch {
      // Offline: tried again below.
    }
    return 'error';
  }, [site.id, store]);

  const save = useCallback(async (): Promise<SaveState> => {
    if (inFlight.current) return inFlight.current;
    clearTimeout(timer.current);
    inFlight.current = send();
    const next = await inFlight.current;
    inFlight.current = null;
    setSaveState(next);
    if (next === 'pending') timer.current = setTimeout(save, SAVE_DELAY);
    if (next === 'error') timer.current = setTimeout(save, 3000);
    return next;
  }, [send]);

  const flush = useCallback(async () => {
    // A save under way may have started before the latest change.
    for (let turn = 0; turn < 3; turn++) {
      const state = await save();
      if (state === 'saved') return true;
      if (state !== 'pending') return false;
    }
    return false;
  }, [save]);

  useEffect(() => {
    if (conflict.current) return;
    clearTimeout(timer.current);
    if (config === savedRef.current) {
      if (!inFlight.current) {
        setSaveState('saved');
        // Not on opening: work found from an earlier visit stays until it is restored or discarded.
        if (opened.current) store(null);
      }
      opened.current = true;
      return;
    }
    if (!inFlight.current) setSaveState(localProblems.length ? 'invalid' : 'pending');
    store(config);
    timer.current = setTimeout(save, SAVE_DELAY);
    return () => clearTimeout(timer.current);
    // runs on every edit
  }, [config]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (configRef.current !== savedRef.current && !conflict.current) {
        e.preventDefault();
        e.returnValue = t('save.leave');
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [t]);

  const change = useCallback<Editor['change']>(
    (fn, key = null) => dispatch({ type: 'change', change: fn, key, at: Date.now() }),
    [],
  );
  const set = useCallback<Editor['set']>(
    (path, value, coalesce = true) => change((c) => setAt(c, path, value), coalesce ? pathKey(path) : null),
    [change],
  );

  return {
    config,
    problems: localProblems.length ? localProblems : serverProblems,
    valid: localProblems.length === 0,
    change,
    set,
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    saveState,
    version: saved.version,
    savedConfig: saved.config,
    revision: useCallback(() => revisionRef.current, []),
    flush,
    backup,
    restore: () => {
      if (backup) change(() => backup);
      setBackup(null);
    },
    discard: () => {
      store(null);
      setBackup(null);
    },
  };
}
