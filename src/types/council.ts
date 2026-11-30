export type DecisionStatus = 'pendente' | 'aprovado' | 'retido';

export type FaixaType = 'aprovado' | 'limitrofe' | 'atencao' | 'critico';

export type FaixaFilter = 'ALL' | 'ajuste_48_49' | 'limitrofe' | 'atencao' | 'critico';

export type TabId = 'alunos' | 'disciplinas' | 'matriz' | 'pendentes' | 'removidos';

export type SortOption = 'qtd_asc' | 'qtd_desc' | 'mf_asc' | 'mf_desc' | 'nome_asc' | 'nome_desc';

export type PendTipoFilter = 'ALL' | 'NAO_ITIN' | 'ITIN_MAT';

export interface ConselhoRecord {
  id: string;
  turma: string;
  num: number;
  matricula: number;
  nome: string;
  pv: string;
  disciplina: string;
  s1: number;
  s2: number;
  mp: number;
  ef: number;
  nec: number;
  mf: number;
  gap: number;
  faltas: number;
  pres: number | null;
  pend_outras: string[];
}

export interface PendenteRecord {
  id: string;
  turma: string;
  num: number;
  matricula: number;
  nome: string;
  pv: string;
  disciplina: string;
  s1: number | null;
  s2: number | null;
  mp: number;
  nec: number;
  faltas: number;
  pres: number | null;
  em_conselho: boolean;
}

export interface CouncilRecordOverride {
  recordId: string;
  roomId: string;
  status: DecisionStatus;
  obs: string;
  isRemoved: boolean;
  removedReason: string;
  hasGradeEdit: boolean;
  s1?: number;
  s2?: number;
  mp?: number;
  ef?: number;
  nec?: number;
  mf?: number;
  gap?: number;
  faltas?: number;
  pres?: number;
  isAddedFromPendente: boolean;
  turma?: string;
  num?: number;
  matricula?: number;
  nome?: string;
  pv?: string;
  disciplina?: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: number;
}

export interface StudentOverride {
  matricula: string;
  roomId: string;
  nome: string;
  turma: string;
  pv: string;
  nota_geral: string;
  isRemoved: boolean;
  removedReason: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: number;
}

export interface ResolvedPendente {
  pendId: string;
  roomId: string;
  ef: number;
  mf: number;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtMs?: number;
}

export interface TeacherPresence {
  uid: string;
  roomId: string;
  displayName: string;
  activeTab: TabId;
  lastSeenMs: number;
}

export interface MergedConselhoRecord extends ConselhoRecord {
  nota_geral: string;
  status: DecisionStatus;
  obs: string;
  isRemoved: boolean;
  removedReason: string;
  isStudentRemoved: boolean;
  studentRemovedReason: string;
  hasGradeEdit: boolean;
  updatedByName?: string;
  updatedAtMs?: number;
}

export interface FilterState {
  turma: string;
  faixa: FaixaFilter;
  disc: string;
  search: string;
  sort: SortOption;
}

export interface KpiSummary {
  uniqueStudents: number;
  stu301: number;
  stu302: number;
  totalOccurrences: number;
  avgDiscPerStudent: number;
  limitrofeCount: number;
  limitrofePct: number;
  criticoCount: number;
  lowPresCount: number;
  aprovadoCount: number;
  retidoCount: number;
  deliberatedCount: number;
  uniqueDisciplines: number;
}

export interface RemovedStudentSummary {
  matricula: string;
  nome: string;
  turma: string;
  count: number;
  reason: string;
  updatedByName?: string;
}

export interface RemovedItemSummary {
  id: string;
  turma: string;
  matricula: number;
  nome: string;
  disciplina: string;
  mp: number;
  ef: number;
  mf: number;
  reason: string;
  updatedByName?: string;
}

export interface RemovedSummary {
  remStuList: RemovedStudentSummary[];
  remItemList: RemovedItemSummary[];
}

export interface SessionBackup {
  version: 2;
  exportedAt: string;
  roomId: string;
  recordOverrides: Record<string, CouncilRecordOverride>;
  studentOverrides: Record<string, StudentOverride>;
  resolvedPendentes: Record<string, ResolvedPendente>;
}
