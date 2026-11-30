import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { CONSELHO_DATA } from './data/conselhoData';
import { PENDENTES_DATA } from './data/pendentesData';
import { useCouncilSync } from './hooks/useCouncilSync';
import {
  computeKPIs,
  filterConselhoRecords,
  filterPendentes,
  getActiveConselhoRecords,
  getRemovedSummary,
  mergeConselhoRecords,
} from './utils/grades';
import { exportBackupJSON, exportCouncilCSV, exportCouncilExcel } from './utils/exports';
import { canAccessRestrictedTabs } from './utils/accessControl';
import type {
  FilterState,
  MergedConselhoRecord,
  PendenteRecord,
  PendTipoFilter,
  TabId,
} from './types/council';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { TopBar } from './components/TopBar';
import { KpiGrid } from './components/KpiGrid';
import { FilterBar } from './components/FilterBar';
import { StudentsTab } from './components/StudentsTab';
import { DisciplinesTab } from './components/DisciplinesTab';
import { MatrixTab } from './components/MatrixTab';
import { PendentesTab } from './components/PendentesTab';
import { RemovidosTab } from './components/RemovidosTab';
import {
  ConfirmDialog,
  EditGradeModal,
  EditStudentModal,
  LaunchEfModal,
  PhotoModal,
  TeamSyncModal,
} from './components/Modals';
import { ImportExcelModal } from './components/ImportExcelModal';

const INITIAL_FILTERS: FilterState = {
  turma: 'ALL',
  faixa: 'ALL',
  disc: 'ALL',
  search: '',
  sort: 'qtd_asc',
};

function CouncilDashboardInner() {
  const autoStartDemo = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    try {
      return sessionStorage.getItem('fleming_conselho_local_mode') === '1';
    } catch {
      return false;
    }
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [demoMode, setDemoMode] = useState<boolean>(autoStartDemo);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const updateDemoMode = useCallback((enabled: boolean) => {
    setDemoMode(enabled);
    try {
      if (enabled) sessionStorage.setItem('fleming_conselho_local_mode', '1');
      else sessionStorage.removeItem('fleming_conselho_local_mode');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [activeTab, setActiveTab] = useState<TabId>('alunos');
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [pendTipo, setPendTipo] = useState<PendTipoFilter>('ALL');
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  // Modals state
  const [zoomPhoto, setZoomPhoto] = useState<{
    matricula: string;
    nome: string;
    turma: string;
    src: string;
  } | null>(null);
  const [editingGrade, setEditingGrade] = useState<MergedConselhoRecord | null>(null);
  const [editingStudent, setEditingStudent] = useState<MergedConselhoRecord | null>(null);
  const [launchingPend, setLaunchingPend] = useState<PendenteRecord | null>(null);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // Toast state
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) updateDemoMode(false);
      setAuthReady(true);
    });
    return () => unsub();
  }, [updateDemoMode]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      updateDemoMode(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível autenticar com Google.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Falha ao entrar com Google. Verifique se pop-ups estão permitidos e tente novamente.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      updateDemoMode(false);
    } catch {
      showToast('Erro ao encerrar sessão.');
    }
  };

  const allowRestrictedTabs = useMemo(
    () => canAccessRestrictedTabs(user, demoMode),
    [user, demoMode]
  );

  const effectiveTab: TabId =
    !allowRestrictedTabs && (activeTab === 'pendentes' || activeTab === 'removidos')
      ? 'alunos'
      : activeTab;

  useEffect(() => {
    if (!allowRestrictedTabs && (activeTab === 'pendentes' || activeTab === 'removidos')) {
      setActiveTab('alunos');
    }
  }, [allowRestrictedTabs, activeTab]);

  const sync = useCouncilSync(user, demoMode, effectiveTab, showToast);

  const allMerged = useMemo(
    () => mergeConselhoRecords(CONSELHO_DATA, sync.recordOverrides, sync.studentOverrides),
    [sync.recordOverrides, sync.studentOverrides]
  );

  const activeRecords = useMemo(() => getActiveConselhoRecords(allMerged), [allMerged]);

  const allDisciplines = useMemo(
    () =>
      Array.from(new Set(activeRecords.map((r) => r.disciplina))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [activeRecords]
  );

  const filteredRecords = useMemo(
    () => filterConselhoRecords(activeRecords, filters),
    [activeRecords, filters]
  );

  const kpis = useMemo(() => computeKPIs(filteredRecords), [filteredRecords]);

  const removedSummary = useMemo(() => getRemovedSummary(allMerged), [allMerged]);

  const filteredPendentes = useMemo(
    () =>
      filterPendentes(
        PENDENTES_DATA,
        sync.resolvedPendentes,
        filters.turma,
        pendTipo,
        filters.search
      ),
    [sync.resolvedPendentes, filters.turma, pendTipo, filters.search]
  );

  const handleToggleCollapse = useCallback((key: string) => {
    setCollapsedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleExpandAll = useCallback(
    (open: boolean) => {
      if (open) {
        setCollapsedMap({});
        return;
      }
      const next: Record<string, boolean> = {};
      for (const r of activeRecords) {
        next[`stu_${r.matricula}`] = true;
        next[`disc_${r.disciplina}`] = true;
      }
      setCollapsedMap(next);
    },
    [activeRecords]
  );

  const handleRequestRemoveItem = useCallback(
    (rec: MergedConselhoRecord) => {
      setConfirmState({
        title: 'Retirar disciplina do Conselho',
        message: `Deseja retirar "${rec.disciplina}" de ${rec.nome} da relação do Conselho? Você pode restaurar depois na aba Removidos.`,
        confirmLabel: 'Retirar Disciplina',
        danger: true,
        onConfirm: () => {
          void sync.setRecordRemoved(rec.id, true, 'Retirado manualmente durante o Conselho');
        },
      });
    },
    [sync]
  );

  const handleRequestRemoveStudent = useCallback(
    (rec: MergedConselhoRecord) => {
      setConfirmState({
        title: 'Retirar estudante do Conselho',
        message: `Deseja retirar o estudante "${rec.nome}" inteiro da relação do Conselho? Você pode restaurar depois na aba Removidos.`,
        confirmLabel: 'Retirar Estudante',
        danger: true,
        onConfirm: () => {
          void sync.setStudentRemoved(
            String(rec.matricula),
            true,
            { nome: rec.nome, turma: rec.turma, pv: rec.pv },
            'Estudante retirado durante o Conselho'
          );
        },
      });
    },
    [sync]
  );

  const handleRestoreStudent = useCallback(
    (matricula: string) => {
      const sample = allMerged.find((r) => String(r.matricula) === matricula);
      void sync.setStudentRemoved(
        matricula,
        false,
        {
          nome: sample?.nome || '',
          turma: sample?.turma || '301 - FLN',
          pv: sample?.pv || '—',
        },
        ''
      );
    },
    [allMerged, sync]
  );

  const handleRequestRestoreAll = useCallback(() => {
    setConfirmState({
      title: 'Restaurar todos os removidos',
      message: 'Deseja restaurar todos os estudantes e disciplinas removidos para a relação ativa do Conselho?',
      confirmLabel: 'Restaurar Todos',
      onConfirm: () => {
        void sync.restoreAllRemoved();
      },
    });
  }, [sync]);

  const handleRequestResetAll = useCallback(() => {
    setConfirmState({
      title: 'Resetar todas as alterações',
      message:
        'Atenção: isso apagará todas as deliberações, observações, notas editadas e remoções, retornando o painel aos dados originais da planilha. Deseja continuar?',
      confirmLabel: 'Resetar Tudo',
      danger: true,
      onConfirm: () => {
        void sync.resetAllEdits();
      },
    });
  }, [sync]);

  const handleCopyShareLink = useCallback(async () => {
    const shareUrl = window.location.origin + window.location.pathname;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link da sala copiado! Envie para os professores entrarem ao vivo.');
    } catch {
      showToast('Copie o endereço da barra do navegador para compartilhar.');
    }
  }, [showToast]);

  const handleExportExcel = async () => {
    try {
      await exportCouncilExcel(activeRecords);
      showToast('Ata exportada em Excel (.xlsx)!');
    } catch {
      showToast('Erro ao gerar planilha Excel.');
    }
  };

  if (!authReady && !demoMode) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-6">
        <div className="text-sm font-semibold text-[#124C2F]">Carregando sala do Conselho...</div>
      </div>
    );
  }

  if (!user && !demoMode) {
    return (
      <AuthGate
        loading={authLoading}
        error={authError}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onEnterDemo={() => updateDemoMode(true)}
      />
    );
  }

  const totalRemovedCount = removedSummary.remStuList.length + removedSummary.remItemList.length;

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: 'alunos', label: 'Por Aluno', count: kpis.uniqueStudents },
    { id: 'disciplinas', label: 'Por Disciplina', count: kpis.uniqueDisciplines },
    { id: 'matriz', label: 'Matriz Aluno × Disciplina' },
    ...(allowRestrictedTabs
      ? [
          {
            id: 'pendentes' as TabId,
            label: 'Sem Nota de EF / Pendentes',
            count: filteredPendentes.length,
          },
          {
            id: 'removidos' as TabId,
            label: 'Removidos / Ajustados',
            count: totalRemovedCount,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F5] text-[#16261E]">
      <TopBar
        isLive={sync.isLive}
        syncConnected={sync.syncConnected}
        onlineTeachers={sync.onlineTeachers}
        userName={user?.displayName || user?.email || null}
        onOpenTeamModal={() => setTeamModalOpen(true)}
        onExpandAll={handleExpandAll}
        onOpenImportExcel={() => setImportModalOpen(true)}
        onExportCSV={() => {
          exportCouncilCSV(activeRecords);
          showToast('Arquivo CSV exportado!');
        }}
        onExportExcel={() => void handleExportExcel()}
        onSignOut={() => void handleSignOut()}
        onSwitchToLiveLogin={() => updateDemoMode(false)}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4">
        <div className="bg-[#F8FBF9] border border-[#CFE2D7] rounded-xl px-4 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#3D5247]">
          <div className="leading-relaxed">
            <strong className="text-[#124C2F]">Regra Oficial (Guia Fleming 2026):</strong>{' '}
            Aprovação direta com Média Parcial ≥ 7,0. Em Exame Final, aprovação com{' '}
            <strong>MF = (MP + Nota EF) / 2 ≥ 5,0</strong>. Estudantes aprovados em Conselho devem ter registro em Ata e permanecer com{' '}
            <strong>MF = 5,0</strong>.
          </div>
          <div className="text-[11px] font-semibold text-[#546B5E] whitespace-nowrap">
            <strong>Fonte:</strong> final 3o novo de novo.XLS (27/11/2026) + Carômetro
          </div>
        </div>

        <KpiGrid kpis={kpis} />

        <FilterBar
          filters={filters}
          disciplines={allDisciplines}
          onChange={(partial) => setFilters((prev) => ({ ...prev, ...partial }))}
          onReset={() => setFilters(INITIAL_FILTERS)}
        />

        <nav
          aria-label="Visualizações do Conselho"
          role="tablist"
          className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 border-b border-[#DCE6DF]"
        >
          {tabs.map((tab) => {
            const isActive = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#124C2F] text-white shadow-xs'
                    : 'bg-white text-[#3D5247] border border-[#DCE6DF] hover:bg-[#ECF5F0] hover:text-[#124C2F]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums font-extrabold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[#ECF5F0] text-[#124C2F]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {sync.syncLoading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Carregando dados sincronizados">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-24 rounded-xl bg-white border border-[#DCE6DF] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div role="tabpanel">
            {effectiveTab === 'alunos' && (
              <StudentsTab
                records={filteredRecords}
                sort={filters.sort}
                collapsedMap={collapsedMap}
                onToggleCollapse={handleToggleCollapse}
                onSaveDecision={(id, status, obs) => void sync.saveDecision(id, status, obs)}
                onEditGrade={(rec) => setEditingGrade(rec)}
                onRemoveItem={handleRequestRemoveItem}
                onEditStudent={(rec) => setEditingStudent(rec)}
                onRemoveStudent={handleRequestRemoveStudent}
                onZoomPhoto={setZoomPhoto}
              />
            )}

            {effectiveTab === 'disciplinas' && (
              <DisciplinesTab
                records={filteredRecords}
                collapsedMap={collapsedMap}
                onToggleCollapse={handleToggleCollapse}
                onSaveDecision={(id, status, obs) => void sync.saveDecision(id, status, obs)}
                onEditGrade={(rec) => setEditingGrade(rec)}
                onRemoveItem={handleRequestRemoveItem}
                onZoomPhoto={setZoomPhoto}
              />
            )}

            {effectiveTab === 'matriz' && (
              <MatrixTab
                records={filteredRecords}
                onEditGrade={(rec) => setEditingGrade(rec)}
                onZoomPhoto={setZoomPhoto}
              />
            )}

            {effectiveTab === 'pendentes' && allowRestrictedTabs && (
              <PendentesTab
                items={filteredPendentes}
                tipo={pendTipo}
                onChangeTipo={setPendTipo}
                onLaunchEf={(pend) => setLaunchingPend(pend)}
                onZoomPhoto={setZoomPhoto}
              />
            )}

            {effectiveTab === 'removidos' && allowRestrictedTabs && (
              <RemovidosTab
                removed={removedSummary}
                onRestoreStudent={handleRestoreStudent}
                onRestoreItem={(id) => void sync.setRecordRemoved(id, false, '')}
                onRestoreAll={handleRequestRestoreAll}
                onZoomPhoto={setZoomPhoto}
              />
            )}
          </div>
        )}
      </main>

      <footer className="mt-8 bg-[#124C2F] text-white/90 border-t-4 border-[#E85A26]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 font-semibold tracking-wide">
            <svg
              width="48"
              height="14"
              viewBox="0 0 66 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <g transform="translate(10,10)" fill="#FFFFFF">
                <rect x="-2" y="-8" width="4" height="16" />
                <rect x="-2" y="-8" width="4" height="16" transform="rotate(60)" />
                <rect x="-2" y="-8" width="4" height="16" transform="rotate(120)" />
              </g>
              <g transform="translate(33,10)" fill="none" stroke="#FFFFFF" strokeWidth="1.3">
                <rect x="-2" y="-8" width="4" height="16" />
                <rect x="-2" y="-8" width="4" height="16" transform="rotate(60)" />
                <rect x="-2" y="-8" width="4" height="16" transform="rotate(120)" />
              </g>
              <g transform="translate(56,10)" fill="none" stroke="#FFFFFF" strokeWidth="1.3">
                <rect x="-2" y="-8" width="4" height="16" />
                <rect x="-2" y="-8" width="4" height="16" transform="rotate(60)" />
                <rect x="-2" y="-8" width="4" height="16" transform="rotate(120)" />
              </g>
            </svg>
            <span>CONSELHO DE CLASSE FINAL 2026 | COLÉGIO FLEMING — ENSINO MÉDIO FLN</span>
          </div>
          <div className="text-white/75">
            3ª Série (Turmas 301 e 302) • {sync.isLive ? 'Sincronização em Tempo Real' : 'Modo Local'}
          </div>
        </div>
      </footer>

      {/* Modals */}
      <PhotoModal info={zoomPhoto} onClose={() => setZoomPhoto(null)} />

      <EditGradeModal
        record={editingGrade}
        onClose={() => setEditingGrade(null)}
        onSave={(payload) => void sync.saveGradeEdit(payload)}
      />

      <EditStudentModal
        record={editingStudent}
        onClose={() => setEditingStudent(null)}
        onSave={(payload) => void sync.saveStudentEdit(payload)}
        onRequestRemoveStudent={handleRequestRemoveStudent}
      />

      <LaunchEfModal
        pend={launchingPend}
        onClose={() => setLaunchingPend(null)}
        onConfirm={(pend, ef) => void sync.launchPendenteEF(pend, ef)}
      />

      <TeamSyncModal
        open={teamModalOpen}
        isLive={sync.isLive}
        isAdmin={sync.isAdmin}
        onlineTeachers={sync.onlineTeachers}
        onClose={() => setTeamModalOpen(false)}
        onCopyLink={() => void handleCopyShareLink()}
        onExportBackup={() => {
          exportBackupJSON(
            sync.recordOverrides,
            sync.studentOverrides,
            sync.resolvedPendentes
          );
          showToast('Backup (.json) salvo com sucesso!');
        }}
        onImportBackup={(b) => void sync.importBackup(b)}
        onRequestResetAll={handleRequestResetAll}
        onToast={showToast}
      />

      <ImportExcelModal
        open={importModalOpen}
        allMergedRecords={allMerged}
        basePendentes={PENDENTES_DATA}
        resolvedPendentes={sync.resolvedPendentes}
        onClose={() => setImportModalOpen(false)}
        onApplyImport={(items) => sync.applyExcelImport(items)}
      />

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#124C2F] text-white px-4 py-2.5 rounded-xl shadow-lg border border-white/15 text-xs font-bold"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CouncilDashboardInner />
    </ErrorBoundary>
  );
}
