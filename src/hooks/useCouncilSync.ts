import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';
import {
  calcGap,
  calcMediaFinal,
  calcNovaNotaEF,
  clampNumber,
  COUNCIL_ROOM_ID,
  sanitizeText,
  toDocId,
} from '../utils/grades';
import type {
  CouncilRecordOverride,
  DecisionStatus,
  PendenteRecord,
  ResolvedPendente,
  SessionBackup,
  StudentOverride,
  TabId,
  TeacherPresence,
} from '../types/council';
import type { ImportCandidate } from '../utils/excelImport';

const LOCAL_STORAGE_KEY = 'fleming_conselho_2026_local_v2';
const ADMIN_EMAIL = 'jbruno.klock@gmail.com';
const PRESENCE_STALE_MS = 90_000;

export interface GradeEditPayload {
  recordId: string;
  s1: number;
  s2: number;
  mp: number;
  ef: number;
  faltas: number;
  pres: number | null;
  alsoRemove: boolean;
  removeReason?: string;
}

export interface StudentEditPayload {
  matricula: string;
  nome: string;
  turma: string;
  pv: string;
  nota_geral: string;
}

interface LocalSnapshot {
  recordOverrides: Record<string, CouncilRecordOverride>;
  studentOverrides: Record<string, StudentOverride>;
  resolvedPendentes: Record<string, ResolvedPendente>;
}

function readTimestampMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

function loadLocalState(): LocalSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return { recordOverrides: {}, studentOverrides: {}, resolvedPendentes: {} };
    }
    const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
    return {
      recordOverrides: parsed.recordOverrides || {},
      studentOverrides: parsed.studentOverrides || {},
      resolvedPendentes: parsed.resolvedPendentes || {},
    };
  } catch {
    return { recordOverrides: {}, studentOverrides: {}, resolvedPendentes: {} };
  }
}

function saveLocalState(snap: LocalSnapshot): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors in restricted iframe modes
  }
}

export function useCouncilSync(
  user: User | null,
  demoMode: boolean,
  activeTab: TabId,
  onToast: (msg: string) => void
) {
  const isLive = Boolean(user && !demoMode);
  const isAdmin = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
  );

  const [recordOverrides, setRecordOverrides] = useState<Record<string, CouncilRecordOverride>>(() =>
    demoMode ? loadLocalState().recordOverrides : {}
  );
  const [studentOverrides, setStudentOverrides] = useState<Record<string, StudentOverride>>(() =>
    demoMode ? loadLocalState().studentOverrides : {}
  );
  const [resolvedPendentes, setResolvedPendentes] = useState<Record<string, ResolvedPendente>>(() =>
    demoMode ? loadLocalState().resolvedPendentes : {}
  );
  const [onlineTeachers, setOnlineTeachers] = useState<TeacherPresence[]>([]);
  const [syncLoading, setSyncLoading] = useState<boolean>(isLive);
  const [syncConnected, setSyncConnected] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const localHydratedRef = useRef<boolean>(demoMode);
  const skipNextSaveRef = useRef<boolean>(false);
  const writeQueuesRef = useRef<Map<string, Promise<void>>>(new Map());

  const recordOverridesRef = useRef(recordOverrides);
  recordOverridesRef.current = recordOverrides;
  const studentOverridesRef = useRef(studentOverrides);
  studentOverridesRef.current = studentOverrides;
  const resolvedPendentesRef = useRef(resolvedPendentes);
  resolvedPendentesRef.current = resolvedPendentes;

  const actorUid = user?.uid || 'local-demo';
  const actorName =
    sanitizeText(
      user?.displayName || user?.email?.split('@')[0] || 'Professor (Local)',
      100
    ) || 'Professor';

  // Hydrate local state when entering Modo Local so previous local edits are never overwritten with {}
  useEffect(() => {
    if (!demoMode) {
      localHydratedRef.current = false;
      return;
    }
    if (!localHydratedRef.current) {
      const saved = loadLocalState();
      setRecordOverrides(saved.recordOverrides);
      setStudentOverrides(saved.studentOverrides);
      setResolvedPendentes(saved.resolvedPendentes);
      localHydratedRef.current = true;
      skipNextSaveRef.current = true;
    }
  }, [demoMode]);

  // Persist local mode state only after local state has been hydrated
  useEffect(() => {
    if (!demoMode || !localHydratedRef.current) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveLocalState({ recordOverrides, studentOverrides, resolvedPendentes });
  }, [demoMode, recordOverrides, studentOverrides, resolvedPendentes]);

  // Serialized per-document upsert (create vs update) with concurrent first-write fallback
  const upsertDocument = useCallback(
    async (
      collectionName: 'council_records' | 'student_overrides' | 'resolved_pendentes',
      docId: string,
      createData: Record<string, unknown>,
      updateData: Record<string, unknown>
    ): Promise<void> => {
      const path = `${collectionName}/${docId}`;
      const prevTask = writeQueuesRef.current.get(path) ?? Promise.resolve();
      const nextTask = prevTask
        .catch(() => undefined)
        .then(async () => {
          const ref = doc(db, collectionName, docId);
          const snap = await getDoc(ref);
          if (!snap.exists()) {
            try {
              await setDoc(ref, createData);
            } catch (createErr) {
              // If another teacher created this exact doc milliseconds earlier, retry as update
              const retrySnap = await getDoc(ref);
              if (retrySnap.exists()) {
                await updateDoc(ref, updateData);
              } else {
                throw createErr;
              }
            }
          } else {
            await updateDoc(ref, updateData);
          }
        });
      writeQueuesRef.current.set(path, nextTask);
      try {
        await nextTask;
      } finally {
        if (writeQueuesRef.current.get(path) === nextTask) {
          writeQueuesRef.current.delete(path);
        }
      }
    },
    []
  );

  const reportWriteError = useCallback(
    (error: unknown, operationType: OperationType, path: string, rollback?: () => void) => {
      if (rollback) rollback();
      try {
        handleFirestoreError(error, operationType, path);
      } catch (wrapped) {
        onToast('Erro ao salvar alteração na nuvem. Tente novamente.');
        console.error(wrapped);
      }
    },
    [onToast]
  );

  // Provision private user profile on live login
  useEffect(() => {
    if (!isLive || !user) return;
    let cancelled = false;
    const ensureProfile = async () => {
      const path = `users/${user.uid}`;
      try {
        const ref = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        if (cancelled) return;
        const safeName =
          sanitizeText(user.displayName || user.email || 'Professor', 100) || 'Professor';
        if (!snap.exists()) {
          await setDoc(ref, {
            uid: user.uid,
            displayName: safeName,
            email: sanitizeText(user.email || '', 160),
            role: isAdmin ? 'admin' : 'teacher',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            displayName: safeName,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, path);
        } catch (err) {
          if (!cancelled && err instanceof Error) setFatalError(err);
        }
      }
    };
    void ensureProfile();
    return () => {
      cancelled = true;
    };
  }, [isLive, user, isAdmin]);

  // Real-time Firestore listeners (only attached when authenticated & live)
  useEffect(() => {
    if (!isLive || !user) {
      setSyncLoading(false);
      setSyncConnected(false);
      setOnlineTeachers(
        demoMode
          ? [
              {
                uid: 'local-demo',
                roomId: COUNCIL_ROOM_ID,
                displayName: 'Você (Modo Local)',
                activeTab,
                lastSeenMs: Date.now(),
              },
            ]
          : []
      );
      return;
    }

    setSyncLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      setSyncConnected(true);
      setLastSyncedAt(Date.now());
      if (readyCount >= 3) setSyncLoading(false);
    };

    const qRecords = query(
      collection(db, 'council_records'),
      where('roomId', '==', COUNCIL_ROOM_ID)
    );
    const unsubRecords = onSnapshot(
      qRecords,
      (snap) => {
        const next: Record<string, CouncilRecordOverride> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data() as CouncilRecordOverride;
          next[docSnap.id] = {
            ...d,
            updatedAtMs: readTimestampMs(d.updatedAt),
          };
        });
        setRecordOverrides(next);
        markReady();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'council_records');
        } catch (err) {
          if (err instanceof Error) setFatalError(err);
        }
      }
    );

    const qStudents = query(
      collection(db, 'student_overrides'),
      where('roomId', '==', COUNCIL_ROOM_ID)
    );
    const unsubStudents = onSnapshot(
      qStudents,
      (snap) => {
        const next: Record<string, StudentOverride> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data() as StudentOverride;
          next[docSnap.id] = {
            ...d,
            updatedAtMs: readTimestampMs(d.updatedAt),
          };
        });
        setStudentOverrides(next);
        markReady();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'student_overrides');
        } catch (err) {
          if (err instanceof Error) setFatalError(err);
        }
      }
    );

    const qPend = query(
      collection(db, 'resolved_pendentes'),
      where('roomId', '==', COUNCIL_ROOM_ID)
    );
    const unsubPend = onSnapshot(
      qPend,
      (snap) => {
        const next: Record<string, ResolvedPendente> = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data() as ResolvedPendente;
          next[docSnap.id] = {
            ...d,
            updatedAtMs: readTimestampMs(d.updatedAt),
          };
        });
        setResolvedPendentes(next);
        markReady();
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'resolved_pendentes');
        } catch (err) {
          if (err instanceof Error) setFatalError(err);
        }
      }
    );

    const qPresence = query(
      collection(db, 'presence'),
      where('roomId', '==', COUNCIL_ROOM_ID)
    );
    const unsubPresence = onSnapshot(
      qPresence,
      (snap) => {
        const now = Date.now();
        const active: TeacherPresence[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as {
            uid: string;
            roomId: string;
            displayName: string;
            activeTab: TabId;
            lastSeen?: unknown;
          };
          const ms = readTimestampMs(d.lastSeen);
          if (now - ms <= PRESENCE_STALE_MS || d.uid === user.uid) {
            active.push({
              uid: d.uid,
              roomId: d.roomId,
              displayName: d.displayName,
              activeTab: d.activeTab,
              lastSeenMs: ms,
            });
          }
        });
        active.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setOnlineTeachers(active);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'presence');
        } catch (err) {
          if (err instanceof Error) setFatalError(err);
        }
      }
    );

    return () => {
      unsubRecords();
      unsubStudents();
      unsubPend();
      unsubPresence();
    };
  }, [isLive, user, demoMode]);

  // Live teacher presence heartbeat
  useEffect(() => {
    if (!isLive || !user) return;
    const presenceRef = doc(db, 'presence', user.uid);
    const sendHeartbeat = async () => {
      try {
        await setDoc(presenceRef, {
          uid: user.uid,
          roomId: COUNCIL_ROOM_ID,
          displayName: actorName,
          activeTab,
          lastSeen: serverTimestamp(),
        });
      } catch (error) {
        console.warn('Presence heartbeat warning:', error);
      }
    };

    void sendHeartbeat();
    const timer = window.setInterval(() => {
      void sendHeartbeat();
    }, 25_000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isLive, user, actorName, activeTab]);

  // Throw fatal Firestore errors into ErrorBoundary on next render
  if (fatalError) {
    throw fatalError;
  }

  // ==================== MUTATIONS ====================

  const saveDecision = useCallback(
    async (recordId: string, status: DecisionStatus, obs: string) => {
      const docId = toDocId(recordId);
      const safeObs = sanitizeText(obs, 500);
      const existing = recordOverridesRef.current[docId];

      const optimistic: CouncilRecordOverride = existing
        ? {
            ...existing,
            status,
            obs: safeObs,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAtMs: Date.now(),
          }
        : {
            recordId: sanitizeText(recordId, 140),
            roomId: COUNCIL_ROOM_ID,
            status,
            obs: safeObs,
            isRemoved: false,
            removedReason: '',
            hasGradeEdit: false,
            isAddedFromPendente: false,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAtMs: Date.now(),
          };

      setRecordOverrides((prev) => ({ ...prev, [docId]: optimistic }));

      if (!isLive) {
        onToast('Deliberação registrada.');
        return;
      }

      const path = `council_records/${docId}`;
      const previous = existing;
      try {
        await upsertDocument(
          'council_records',
          docId,
          {
            recordId: optimistic.recordId,
            roomId: COUNCIL_ROOM_ID,
            status,
            obs: safeObs,
            isRemoved: false,
            removedReason: '',
            hasGradeEdit: false,
            isAddedFromPendente: false,
            updatedByUid: actorUid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            status,
            obs: safeObs,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          }
        );
        onToast('Deliberação sincronizada em tempo real.');
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, path, () => {
          setRecordOverrides((prev) => {
            const next = { ...prev };
            if (previous) next[docId] = previous;
            else delete next[docId];
            return next;
          });
        });
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const saveGradeEdit = useCallback(
    async (payload: GradeEditPayload) => {
      const docId = toDocId(payload.recordId);
      const s1 = clampNumber(payload.s1, 0, 10);
      const s2 = clampNumber(payload.s2, 0, 10);
      const mp = clampNumber(payload.mp, 0, 10);
      const ef = clampNumber(payload.ef, 0, 10);
      const nec = calcNovaNotaEF(mp);
      const mf = calcMediaFinal(mp, ef);
      const gap = calcGap(mf);
      const faltas = clampNumber(Math.round(payload.faltas), 0, 500);
      const pres = payload.pres !== null ? clampNumber(payload.pres, 0, 100) : undefined;
      const isRemoved = payload.alsoRemove;
      const removedReason = payload.alsoRemove
        ? sanitizeText(payload.removeReason || `Ajustado p/ MF ${mf.toFixed(1).replace('.', ',')} (≥ 5,0)`, 200)
        : '';

      const existing = recordOverridesRef.current[docId];
      const optimistic: CouncilRecordOverride = {
        ...(existing || {
          recordId: sanitizeText(payload.recordId, 140),
          roomId: COUNCIL_ROOM_ID,
          status: 'pendente' as DecisionStatus,
          obs: '',
          isAddedFromPendente: false,
        }),
        hasGradeEdit: true,
        s1,
        s2,
        mp,
        ef,
        nec,
        mf,
        gap,
        faltas,
        ...(pres !== undefined ? { pres } : {}),
        isRemoved: payload.alsoRemove ? true : existing?.isRemoved || false,
        removedReason: payload.alsoRemove ? removedReason : existing?.removedReason || '',
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAtMs: Date.now(),
      };

      setRecordOverrides((prev) => ({ ...prev, [docId]: optimistic }));

      if (!isLive) {
        onToast(
          payload.alsoRemove
            ? 'Nota atualizada e disciplina retirada do Conselho!'
            : 'Nota atualizada com sucesso!'
        );
        return;
      }

      const path = `council_records/${docId}`;
      const previous = existing;
      try {
        const gradeFields: Record<string, unknown> = {
          hasGradeEdit: true,
          s1,
          s2,
          mp,
          ef,
          nec,
          mf,
          gap,
          faltas,
          ...(pres !== undefined ? { pres } : {}),
          isRemoved: optimistic.isRemoved,
          removedReason: optimistic.removedReason,
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        };

        await upsertDocument(
          'council_records',
          docId,
          {
            recordId: optimistic.recordId,
            roomId: COUNCIL_ROOM_ID,
            status: 'pendente',
            obs: '',
            isAddedFromPendente: false,
            ...gradeFields,
            createdAt: serverTimestamp(),
          },
          gradeFields
        );
        onToast(
          isRemoved
            ? 'Nota sincronizada e disciplina retirada do Conselho!'
            : 'Nota atualizada e sincronizada!'
        );
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, path, () => {
          setRecordOverrides((prev) => {
            const next = { ...prev };
            if (previous) next[docId] = previous;
            else delete next[docId];
            return next;
          });
        });
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const setRecordRemoved = useCallback(
    async (recordId: string, isRemoved: boolean, reason = '') => {
      const docId = toDocId(recordId);
      const safeReason = sanitizeText(reason, 200);
      const existing = recordOverridesRef.current[docId];

      const optimistic: CouncilRecordOverride = {
        ...(existing || {
          recordId: sanitizeText(recordId, 140),
          roomId: COUNCIL_ROOM_ID,
          status: 'pendente' as DecisionStatus,
          obs: '',
          hasGradeEdit: false,
          isAddedFromPendente: false,
        }),
        isRemoved,
        removedReason: isRemoved ? safeReason : '',
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAtMs: Date.now(),
      };

      setRecordOverrides((prev) => ({ ...prev, [docId]: optimistic }));

      if (!isLive) {
        onToast(isRemoved ? 'Disciplina retirada da relação.' : 'Disciplina restaurada para o Conselho.');
        return;
      }

      const path = `council_records/${docId}`;
      const previous = existing;
      try {
        await upsertDocument(
          'council_records',
          docId,
          {
            recordId: optimistic.recordId,
            roomId: COUNCIL_ROOM_ID,
            status: 'pendente',
            obs: '',
            isRemoved,
            removedReason: isRemoved ? safeReason : '',
            hasGradeEdit: false,
            isAddedFromPendente: false,
            updatedByUid: actorUid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            isRemoved,
            removedReason: isRemoved ? safeReason : '',
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          }
        );
        onToast(isRemoved ? 'Disciplina retirada e sincronizada.' : 'Disciplina restaurada e sincronizada.');
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, path, () => {
          setRecordOverrides((prev) => {
            const next = { ...prev };
            if (previous) next[docId] = previous;
            else delete next[docId];
            return next;
          });
        });
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const saveStudentEdit = useCallback(
    async (payload: StudentEditPayload) => {
      const matId = String(payload.matricula).replace(/[^0-9]/g, '').slice(0, 32);
      if (!matId) return;
      const existing = studentOverridesRef.current[matId];
      const safeNome = sanitizeText(payload.nome, 140);
      const safeTurma = sanitizeText(payload.turma, 32);
      const safePv = sanitizeText(payload.pv, 16);
      const safeNota = sanitizeText(payload.nota_geral, 600);

      const optimistic: StudentOverride = {
        matricula: matId,
        roomId: COUNCIL_ROOM_ID,
        nome: safeNome,
        turma: safeTurma,
        pv: safePv,
        nota_geral: safeNota,
        isRemoved: existing?.isRemoved || false,
        removedReason: existing?.removedReason || '',
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAtMs: Date.now(),
      };

      setStudentOverrides((prev) => ({ ...prev, [matId]: optimistic }));

      if (!isLive) {
        onToast('Informações do estudante atualizadas!');
        return;
      }

      const path = `student_overrides/${matId}`;
      const previous = existing;
      try {
        await upsertDocument(
          'student_overrides',
          matId,
          {
            matricula: matId,
            roomId: COUNCIL_ROOM_ID,
            nome: safeNome,
            turma: safeTurma,
            pv: safePv,
            nota_geral: safeNota,
            isRemoved: false,
            removedReason: '',
            updatedByUid: actorUid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            nome: safeNome,
            turma: safeTurma,
            pv: safePv,
            nota_geral: safeNota,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          }
        );
        onToast('Informações do estudante sincronizadas!');
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, path, () => {
          setStudentOverrides((prev) => {
            const next = { ...prev };
            if (previous) next[matId] = previous;
            else delete next[matId];
            return next;
          });
        });
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const setStudentRemoved = useCallback(
    async (
      matricula: string,
      isRemoved: boolean,
      defaults: { nome: string; turma: string; pv: string },
      reason = ''
    ) => {
      const matId = String(matricula).replace(/[^0-9]/g, '').slice(0, 32);
      if (!matId) return;
      const existing = studentOverridesRef.current[matId];
      const safeReason = sanitizeText(reason, 200);

      const optimistic: StudentOverride = {
        matricula: matId,
        roomId: COUNCIL_ROOM_ID,
        nome: existing?.nome || sanitizeText(defaults.nome, 140),
        turma: existing?.turma || sanitizeText(defaults.turma, 32),
        pv: existing?.pv || sanitizeText(defaults.pv, 16),
        nota_geral: existing?.nota_geral || '',
        isRemoved,
        removedReason: isRemoved ? safeReason : '',
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAtMs: Date.now(),
      };

      setStudentOverrides((prev) => ({ ...prev, [matId]: optimistic }));

      if (!isLive) {
        onToast(
          isRemoved
            ? `${optimistic.nome} removido da relação.`
            : 'Estudante restaurado para o Conselho.'
        );
        return;
      }

      const path = `student_overrides/${matId}`;
      const previous = existing;
      try {
        await upsertDocument(
          'student_overrides',
          matId,
          {
            matricula: matId,
            roomId: COUNCIL_ROOM_ID,
            nome: optimistic.nome,
            turma: optimistic.turma,
            pv: optimistic.pv,
            nota_geral: '',
            isRemoved,
            removedReason: isRemoved ? safeReason : '',
            updatedByUid: actorUid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            isRemoved,
            removedReason: isRemoved ? safeReason : '',
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          }
        );
        onToast(
          isRemoved
            ? `${optimistic.nome} removido e sincronizado.`
            : 'Estudante restaurado e sincronizado.'
        );
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, path, () => {
          setStudentOverrides((prev) => {
            const next = { ...prev };
            if (previous) next[matId] = previous;
            else delete next[matId];
            return next;
          });
        });
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const launchPendenteEF = useCallback(
    async (pend: PendenteRecord, efInput: number) => {
      const ef = clampNumber(efInput, 0, 10);
      const mf = calcMediaFinal(pend.mp, ef);
      const docId = toDocId(pend.id);
      const gap = calcGap(mf);

      const resolvedObj: ResolvedPendente = {
        pendId: sanitizeText(pend.id, 140),
        roomId: COUNCIL_ROOM_ID,
        ef,
        mf,
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAtMs: Date.now(),
      };

      setResolvedPendentes((prev) => ({ ...prev, [docId]: resolvedObj }));

      let promotedRecord: CouncilRecordOverride | null = null;
      if (mf < 5.0) {
        promotedRecord = {
          recordId: sanitizeText(pend.id, 140),
          roomId: COUNCIL_ROOM_ID,
          status: 'pendente',
          obs: '',
          isRemoved: false,
          removedReason: '',
          hasGradeEdit: true,
          s1: clampNumber(pend.s1 ?? 0, 0, 10),
          s2: clampNumber(pend.s2 ?? 0, 0, 10),
          mp: clampNumber(pend.mp, 0, 10),
          ef,
          nec: clampNumber(pend.nec, 0, 10),
          mf,
          gap,
          faltas: clampNumber(Math.round(pend.faltas), 0, 500),
          ...(pend.pres !== null ? { pres: clampNumber(pend.pres, 0, 100) } : {}),
          isAddedFromPendente: true,
          turma: sanitizeText(pend.turma, 32),
          num: clampNumber(Math.round(pend.num), 0, 999),
          matricula: clampNumber(Math.round(pend.matricula), 0, 999999999),
          nome: sanitizeText(pend.nome, 140),
          pv: sanitizeText(pend.pv || '—', 16),
          disciplina: sanitizeText(pend.disciplina, 80),
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAtMs: Date.now(),
        };
        setRecordOverrides((prev) => ({ ...prev, [docId]: promotedRecord! }));
      }

      if (!isLive) {
        onToast(
          mf >= 5.0
            ? `EF ${ef.toFixed(1).replace('.', ',')} lançado — Aprovado com MF ${mf.toFixed(1).replace('.', ',')}!`
            : `EF ${ef.toFixed(1).replace('.', ',')} lançado — Adicionado ao Conselho (MF ${mf.toFixed(1).replace('.', ',')}).`
        );
        return;
      }

      const prevPend = resolvedPendentesRef.current[docId];
      const prevRec = recordOverridesRef.current[docId];
      try {
        await upsertDocument(
          'resolved_pendentes',
          docId,
          {
            pendId: resolvedObj.pendId,
            roomId: COUNCIL_ROOM_ID,
            ef,
            mf,
            updatedByUid: actorUid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          {
            ef,
            mf,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          }
        );

        if (promotedRecord) {
          const { updatedAtMs: _ignore, ...cleanData } = promotedRecord;
          await upsertDocument(
            'council_records',
            docId,
            {
              ...cleanData,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            {
              hasGradeEdit: true,
              s1: promotedRecord.s1,
              s2: promotedRecord.s2,
              mp: promotedRecord.mp,
              ef,
              nec: promotedRecord.nec,
              mf,
              gap,
              faltas: promotedRecord.faltas,
              ...(promotedRecord.pres !== undefined ? { pres: promotedRecord.pres } : {}),
              isRemoved: false,
              removedReason: '',
              updatedByUid: actorUid,
              updatedByName: actorName,
              updatedAt: serverTimestamp(),
            }
          );
        }

        onToast(
          mf >= 5.0
            ? `EF ${ef.toFixed(1).replace('.', ',')} sincronizado — Aprovado com MF ${mf.toFixed(1).replace('.', ',')}!`
            : `EF ${ef.toFixed(1).replace('.', ',')} sincronizado — Adicionado ao Conselho (MF ${mf.toFixed(1).replace('.', ',')}).`
        );
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, `resolved_pendentes/${docId}`, () => {
          setResolvedPendentes((prev) => {
            const next = { ...prev };
            if (prevPend) next[docId] = prevPend;
            else delete next[docId];
            return next;
          });
          if (promotedRecord) {
            setRecordOverrides((prev) => {
              const next = { ...prev };
              if (prevRec) next[docId] = prevRec;
              else delete next[docId];
              return next;
            });
          }
        });
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const restoreAllRemoved = useCallback(async () => {
    const recIds = Object.entries(recordOverridesRef.current)
      .filter(([, ov]) => ov.isRemoved)
      .map(([docId]) => docId);
    const stuIds = Object.entries(studentOverridesRef.current)
      .filter(([, ov]) => ov.isRemoved)
      .map(([matId]) => matId);

    setRecordOverrides((prev) => {
      const next = { ...prev };
      for (const id of recIds) {
        next[id] = {
          ...next[id],
          isRemoved: false,
          removedReason: '',
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAtMs: Date.now(),
        };
      }
      return next;
    });

    setStudentOverrides((prev) => {
      const next = { ...prev };
      for (const id of stuIds) {
        next[id] = {
          ...next[id],
          isRemoved: false,
          removedReason: '',
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAtMs: Date.now(),
        };
      }
      return next;
    });

    if (!isLive) {
      onToast('Todos os registros removidos foram restaurados.');
      return;
    }

    try {
      const batch = writeBatch(db);
      for (const id of recIds) {
        batch.update(doc(db, 'council_records', id), {
          isRemoved: false,
          removedReason: '',
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        });
      }
      for (const id of stuIds) {
        batch.update(doc(db, 'student_overrides', id), {
          isRemoved: false,
          removedReason: '',
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      onToast('Todos os registros removidos foram restaurados em tempo real.');
    } catch (error) {
      reportWriteError(error, OperationType.UPDATE, 'council_records');
    }
  }, [isLive, actorUid, actorName, onToast, reportWriteError]);

  const resetAllEdits = useCallback(async () => {
    if (!isLive) {
      setRecordOverrides({});
      setStudentOverrides({});
      setResolvedPendentes({});
      saveLocalState({ recordOverrides: {}, studentOverrides: {}, resolvedPendentes: {} });
      onToast('Alterações locais resetadas para a planilha original.');
      return;
    }

    if (!isAdmin) {
      onToast('Apenas a coordenação administradora pode resetar a sala inteira.');
      return;
    }

    try {
      const recKeys = Object.keys(recordOverridesRef.current);
      const stuKeys = Object.keys(studentOverridesRef.current);
      const pendKeys = Object.keys(resolvedPendentesRef.current);
      await Promise.all([
        ...recKeys.map((k) => deleteDoc(doc(db, 'council_records', k))),
        ...stuKeys.map((k) => deleteDoc(doc(db, 'student_overrides', k))),
        ...pendKeys.map((k) => deleteDoc(doc(db, 'resolved_pendentes', k))),
      ]);
      onToast('Sala do Conselho resetada para os dados originais.');
    } catch (error) {
      reportWriteError(error, OperationType.DELETE, 'council_records');
    }
  }, [isLive, isAdmin, onToast, reportWriteError]);

  const importBackup = useCallback(
    async (backup: SessionBackup) => {
      if (!backup || typeof backup !== 'object') return;
      const nextRec = backup.recordOverrides || {};
      const nextStu = backup.studentOverrides || {};
      const nextPend = backup.resolvedPendentes || {};

      if (!isLive) {
        setRecordOverrides(nextRec);
        setStudentOverrides(nextStu);
        setResolvedPendentes(nextPend);
        onToast('Backup carregado no modo local!');
        return;
      }

      if (!isAdmin) {
        onToast('Apenas a coordenação administradora pode importar backups na sala ao vivo.');
        return;
      }

      try {
        for (const [docId, ov] of Object.entries(nextRec)) {
          const safeId = toDocId(docId);
          const baseFields: Record<string, unknown> = {
            recordId: sanitizeText(ov.recordId, 140),
            roomId: COUNCIL_ROOM_ID,
            status: ov.status,
            obs: sanitizeText(ov.obs || '', 500),
            isRemoved: Boolean(ov.isRemoved),
            removedReason: sanitizeText(ov.removedReason || '', 200),
            hasGradeEdit: Boolean(ov.hasGradeEdit),
            isAddedFromPendente: Boolean(ov.isAddedFromPendente),
            ...(ov.s1 !== undefined ? { s1: clampNumber(ov.s1, 0, 10) } : {}),
            ...(ov.s2 !== undefined ? { s2: clampNumber(ov.s2, 0, 10) } : {}),
            ...(ov.mp !== undefined ? { mp: clampNumber(ov.mp, 0, 10) } : {}),
            ...(ov.ef !== undefined ? { ef: clampNumber(ov.ef, 0, 10) } : {}),
            ...(ov.nec !== undefined ? { nec: clampNumber(ov.nec, 0, 10) } : {}),
            ...(ov.mf !== undefined ? { mf: clampNumber(ov.mf, 0, 10) } : {}),
            ...(ov.gap !== undefined ? { gap: clampNumber(ov.gap, 0, 10) } : {}),
            ...(ov.faltas !== undefined ? { faltas: clampNumber(ov.faltas, 0, 500) } : {}),
            ...(ov.pres !== undefined ? { pres: clampNumber(ov.pres, 0, 100) } : {}),
            ...(ov.turma ? { turma: sanitizeText(ov.turma, 32) } : {}),
            ...(ov.num !== undefined ? { num: clampNumber(ov.num, 0, 999) } : {}),
            ...(ov.matricula !== undefined ? { matricula: clampNumber(ov.matricula, 0, 999999999) } : {}),
            ...(ov.nome ? { nome: sanitizeText(ov.nome, 140) } : {}),
            ...(ov.pv ? { pv: sanitizeText(ov.pv, 16) } : {}),
            ...(ov.disciplina ? { disciplina: sanitizeText(ov.disciplina, 80) } : {}),
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          };
          await upsertDocument(
            'council_records',
            safeId,
            { ...baseFields, createdAt: serverTimestamp() },
            baseFields
          );
        }
        onToast('Backup sincronizado na sala ao vivo!');
      } catch (error) {
        reportWriteError(error, OperationType.WRITE, 'council_records');
      }
    },
    [isLive, isAdmin, actorUid, actorName, onToast, upsertDocument, reportWriteError]
  );

  const applyExcelImport = useCallback(
    async (items: ImportCandidate[]): Promise<{ updated: number; added: number; resolved: number }> => {
      const actionable = items.filter(
        (i) => i.action === 'update' || i.action === 'resolve_pendente' || i.action === 'add_new'
      );
      if (!actionable.length) return { updated: 0, added: 0, resolved: 0 };

      let updated = 0;
      let added = 0;
      let resolved = 0;

      const nextRecordMap: Record<string, CouncilRecordOverride> = { ...recordOverridesRef.current };
      const nextPendMap: Record<string, ResolvedPendente> = { ...resolvedPendentesRef.current };
      const nextStudentMap: Record<string, StudentOverride> = { ...studentOverridesRef.current };

      const recordWrites: { docId: string; isNewDocHint: boolean; createData: Record<string, unknown>; updateData: Record<string, unknown> }[] = [];
      const pendWrites: { docId: string; createData: Record<string, unknown>; updateData: Record<string, unknown> }[] = [];
      const stuWrites: { matId: string; createData: Record<string, unknown>; updateData: Record<string, unknown> }[] = [];

      for (const item of actionable) {
        const s1 = clampNumber(item.s1, 0, 10);
        const s2 = clampNumber(item.s2, 0, 10);
        const mp = clampNumber(item.mp, 0, 10);
        const ef = clampNumber(item.ef, 0, 10);
        const nec = clampNumber(item.nec, 0, 10);
        const mf = clampNumber(item.mf, 0, 10);
        const gap = clampNumber(item.gap, 0, 10);
        const faltas = clampNumber(Math.round(item.faltas), 0, 500);
        const pres = item.pres !== null ? clampNumber(item.pres, 0, 100) : undefined;

        if (item.action === 'resolve_pendente' && item.matchedPendente) {
          resolved += 1;
          const pendId = sanitizeText(item.matchedPendente.id, 140);
          const docId = toDocId(pendId);

          nextPendMap[docId] = {
            pendId,
            roomId: COUNCIL_ROOM_ID,
            ef,
            mf,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAtMs: Date.now(),
          };

          pendWrites.push({
            docId,
            createData: {
              pendId,
              roomId: COUNCIL_ROOM_ID,
              ef,
              mf,
              updatedByUid: actorUid,
              updatedByName: actorName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            updateData: {
              ef,
              mf,
              updatedByUid: actorUid,
              updatedByName: actorName,
              updatedAt: serverTimestamp(),
            },
          });

          if (item.willEnterConselho) {
            const existingRec = nextRecordMap[docId];
            const status = item.status ?? existingRec?.status ?? 'pendente';
            const obs = sanitizeText(item.obs ?? existingRec?.obs ?? '', 500);
            const recObj: CouncilRecordOverride = {
              recordId: pendId,
              roomId: COUNCIL_ROOM_ID,
              status,
              obs,
              isRemoved: false,
              removedReason: '',
              hasGradeEdit: true,
              s1,
              s2,
              mp,
              ef,
              nec,
              mf,
              gap,
              faltas,
              ...(pres !== undefined ? { pres } : {}),
              isAddedFromPendente: true,
              turma: sanitizeText(item.turma, 32),
              num: clampNumber(Math.round(item.num), 0, 999),
              matricula: clampNumber(Math.round(item.matricula), 0, 999999999),
              nome: sanitizeText(item.nome, 140),
              pv: sanitizeText(item.pv || '—', 16),
              disciplina: sanitizeText(item.disciplina, 80),
              updatedByUid: actorUid,
              updatedByName: actorName,
              updatedAtMs: Date.now(),
            };
            nextRecordMap[docId] = recObj;

            const { updatedAtMs: _ignore, ...cleanRec } = recObj;
            recordWrites.push({
              docId,
              isNewDocHint: !existingRec,
              createData: {
                ...cleanRec,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
              updateData: {
                status,
                obs,
                hasGradeEdit: true,
                s1,
                s2,
                mp,
                ef,
                nec,
                mf,
                gap,
                faltas,
                ...(pres !== undefined ? { pres } : {}),
                isRemoved: false,
                removedReason: '',
                updatedByUid: actorUid,
                updatedByName: actorName,
                updatedAt: serverTimestamp(),
              },
            });
          }
          continue;
        }

        if (item.action === 'update' && item.matchedRecordId) {
          updated += 1;
          const recordId = sanitizeText(item.matchedRecordId, 140);
          const docId = toDocId(recordId);
          const existingRec = nextRecordMap[docId];
          const status = item.status ?? existingRec?.status ?? 'pendente';
          const obs = sanitizeText(item.obs ?? existingRec?.obs ?? '', 500);
          const isRemoved = item.willAutoRemove ? true : existingRec?.isRemoved ?? false;
          const removedReason = item.willAutoRemove
            ? sanitizeText(`Ajustado via Excel p/ MF ${mf.toFixed(1).replace('.', ',')} (≥ 5,0)`, 200)
            : existingRec?.removedReason ?? '';

          const recObj: CouncilRecordOverride = {
            ...(existingRec || {
              recordId,
              roomId: COUNCIL_ROOM_ID,
              isAddedFromPendente: false,
            }),
            status,
            obs,
            isRemoved,
            removedReason,
            hasGradeEdit: true,
            s1,
            s2,
            mp,
            ef,
            nec,
            mf,
            gap,
            faltas,
            ...(pres !== undefined ? { pres } : {}),
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAtMs: Date.now(),
          };
          nextRecordMap[docId] = recObj;

          const updatePayload: Record<string, unknown> = {
            status,
            obs,
            hasGradeEdit: true,
            s1,
            s2,
            mp,
            ef,
            nec,
            mf,
            gap,
            faltas,
            ...(pres !== undefined ? { pres } : {}),
            isRemoved,
            removedReason,
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          };

          recordWrites.push({
            docId,
            isNewDocHint: !existingRec,
            createData: {
              recordId,
              roomId: COUNCIL_ROOM_ID,
              isAddedFromPendente: false,
              ...updatePayload,
              createdAt: serverTimestamp(),
            },
            updateData: updatePayload,
          });

          if (item.nota_geral) {
            const matId = String(item.matricula).replace(/[^0-9]/g, '').slice(0, 32);
            if (matId) {
              const existingStu = nextStudentMap[matId];
              const safeNota = sanitizeText(item.nota_geral, 600);
              const safeNome = existingStu?.nome || sanitizeText(item.nome, 140);
              const safeTurma = existingStu?.turma || sanitizeText(item.turma, 32);
              const safePv = existingStu?.pv || sanitizeText(item.pv || '—', 16);
              nextStudentMap[matId] = {
                matricula: matId,
                roomId: COUNCIL_ROOM_ID,
                nome: safeNome,
                turma: safeTurma,
                pv: safePv,
                nota_geral: safeNota,
                isRemoved: existingStu?.isRemoved || false,
                removedReason: existingStu?.removedReason || '',
                updatedByUid: actorUid,
                updatedByName: actorName,
                updatedAtMs: Date.now(),
              };
              stuWrites.push({
                matId,
                createData: {
                  matricula: matId,
                  roomId: COUNCIL_ROOM_ID,
                  nome: safeNome,
                  turma: safeTurma,
                  pv: safePv,
                  nota_geral: safeNota,
                  isRemoved: false,
                  removedReason: '',
                  updatedByUid: actorUid,
                  updatedByName: actorName,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
                updateData: {
                  nome: safeNome,
                  turma: safeTurma,
                  pv: safePv,
                  nota_geral: safeNota,
                  updatedByUid: actorUid,
                  updatedByName: actorName,
                  updatedAt: serverTimestamp(),
                },
              });
            }
          }
          continue;
        }

        if (item.action === 'add_new') {
          added += 1;
          const recordId = sanitizeText(`${item.matricula}_${item.disciplina}`, 140);
          const docId = toDocId(recordId);
          const existingRec = nextRecordMap[docId];
          const status = item.status ?? 'pendente';
          const obs = sanitizeText(item.obs ?? '', 500);

          const recObj: CouncilRecordOverride = {
            recordId,
            roomId: COUNCIL_ROOM_ID,
            status,
            obs,
            isRemoved: false,
            removedReason: '',
            hasGradeEdit: true,
            s1,
            s2,
            mp,
            ef,
            nec,
            mf,
            gap,
            faltas,
            ...(pres !== undefined ? { pres } : {}),
            isAddedFromPendente: true,
            turma: sanitizeText(item.turma || '301 - FLN', 32) || '301 - FLN',
            num: clampNumber(Math.round(item.num), 0, 999),
            matricula: clampNumber(Math.round(item.matricula), 0, 999999999),
            nome: sanitizeText(item.nome || `Aluno ${item.matricula}`, 140) || 'Estudante',
            pv: sanitizeText(item.pv || '—', 16),
            disciplina: sanitizeText(item.disciplina, 80) || 'Disciplina',
            updatedByUid: actorUid,
            updatedByName: actorName,
            updatedAtMs: Date.now(),
          };
          nextRecordMap[docId] = recObj;

          const { updatedAtMs: _ignore, ...cleanRec } = recObj;
          recordWrites.push({
            docId,
            isNewDocHint: !existingRec,
            createData: {
              ...cleanRec,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            updateData: {
              status,
              obs,
              hasGradeEdit: true,
              s1,
              s2,
              mp,
              ef,
              nec,
              mf,
              gap,
              faltas,
              ...(pres !== undefined ? { pres } : {}),
              isRemoved: false,
              removedReason: '',
              updatedByUid: actorUid,
              updatedByName: actorName,
              updatedAt: serverTimestamp(),
            },
          });
        }
      }

      const prevRecordsSnapshot = recordOverridesRef.current;
      const prevPendSnapshot = resolvedPendentesRef.current;
      const prevStudentsSnapshot = studentOverridesRef.current;

      // Apply optimistic state immediately
      setRecordOverrides(nextRecordMap);
      setResolvedPendentes(nextPendMap);
      setStudentOverrides(nextStudentMap);

      if (!isLive) {
        onToast(
          `Importação concluída: ${updated} atualizada(s), ${added} nova(s), ${resolved} pendência(s) resolvida(s).`
        );
        return { updated, added, resolved };
      }

      try {
        // Persist in parallel chunks of 10 using serialized per-doc upserts
        const tasks: (() => Promise<void>)[] = [
          ...pendWrites.map(
            (w) => () => upsertDocument('resolved_pendentes', w.docId, w.createData, w.updateData)
          ),
          ...recordWrites.map(
            (w) => () => upsertDocument('council_records', w.docId, w.createData, w.updateData)
          ),
          ...stuWrites.map(
            (w) => () => upsertDocument('student_overrides', w.matId, w.createData, w.updateData)
          ),
        ];

        const CHUNK_SIZE = 10;
        for (let i = 0; i < tasks.length; i += CHUNK_SIZE) {
          await Promise.all(tasks.slice(i, i + CHUNK_SIZE).map((run) => run()));
        }

        onToast(
          `Planilha sincronizada em tempo real: ${updated} atualizada(s), ${added} nova(s), ${resolved} pendência(s).`
        );
        return { updated, added, resolved };
      } catch (error) {
        setRecordOverrides(prevRecordsSnapshot);
        setResolvedPendentes(prevPendSnapshot);
        setStudentOverrides(prevStudentsSnapshot);
        onToast('Erro ao salvar planilha na nuvem. Nenhuma alteração foi perdida localmente; tente novamente.');
        handleFirestoreError(error, OperationType.WRITE, 'council_records');
      }
    },
    [isLive, actorUid, actorName, onToast, upsertDocument]
  );

  return {
    isLive,
    isAdmin,
    recordOverrides,
    studentOverrides,
    resolvedPendentes,
    onlineTeachers,
    syncLoading,
    syncConnected,
    lastSyncedAt,
    saveDecision,
    saveGradeEdit,
    setRecordRemoved,
    saveStudentEdit,
    setStudentRemoved,
    launchPendenteEF,
    restoreAllRemoved,
    resetAllEdits,
    importBackup,
    applyExcelImport,
  };
}
