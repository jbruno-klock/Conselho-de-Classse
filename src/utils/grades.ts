import type {
  ConselhoRecord,
  CouncilRecordOverride,
  DecisionStatus,
  FaixaType,
  FilterState,
  KpiSummary,
  MergedConselhoRecord,
  PendenteRecord,
  PendTipoFilter,
  RemovedItemSummary,
  RemovedStudentSummary,
  RemovedSummary,
  ResolvedPendente,
  StudentOverride,
} from '../types/council';

export const COUNCIL_ROOM_ID = 'conselho-3serie-2026';

export const ITIN_MAT_DISCIPLINES = new Set([
  'ALIN',
  'AMAT',
  'Práticas Avançadas de Escrita',
  'Matemática',
]);

/**
 * Truncate numeric grade to 1 decimal place matching Colégio Fleming's GvCollege rule.
 */
export function trunc1(v: number): number {
  return Math.floor(v * 10 + 1e-9) / 10;
}

/**
 * Computes Media Parcial from 1st and 2nd semester grades.
 */
export function calcMediaParcial(s1: number, s2: number): number {
  return trunc1((s1 + s2) / 2);
}

/**
 * Computes Media Final from Media Parcial and Exame Final grade.
 */
export function calcMediaFinal(mp: number, ef: number): number {
  return trunc1((mp + ef) / 2);
}

/**
 * Computes the Exame Final score required to achieve MF = 5.0 given Media Parcial.
 */
export function calcNovaNotaEF(mp: number): number {
  const val = Math.round((10.0 - mp) * 10) / 10;
  return Math.max(0, Math.min(10, val));
}

/**
 * Computes deficit to reach Media Final 5.0.
 */
export function calcGap(mf: number): number {
  return Math.max(0, Math.round((5.0 - mf) * 10) / 10);
}

/**
 * Classifies Media Final into Fleming proximity bands.
 */
export function getFaixa(mf: number): FaixaType {
  if (mf >= 5.0) return 'aprovado';
  if (mf >= 4.5) return 'limitrofe';
  if (mf >= 4.0) return 'atencao';
  return 'critico';
}

/**
 * Normalizes any raw record ID (which may include Portuguese accents or spaces)
 * into a deterministic, collision-free Firestore document ID matching ^[a-zA-Z0-9_-]+$.
 */
export function toDocId(rawId: string): string {
  return String(rawId)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

/**
 * Truncates and trims outgoing text to strictly comply with firebase-blueprint.json maxLength limits.
 */
export function sanitizeText(value: string, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return Number(v).toFixed(1).replace('.', ',');
}

export function fmtBR(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  return Number(v).toFixed(1).replace('.', ',');
}

export function statusLabel(st: DecisionStatus): string {
  if (st === 'aprovado') return 'Aprovado em Conselho';
  if (st === 'retido') return 'Retido';
  return 'Pendente';
}

export function getInitials(nome: string): string {
  const parts = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function shortDiscName(d: string): string {
  const map: Record<string, string> = {
    Filosofia: 'FIL',
    Sociologia: 'SOC',
    Física: 'FIS',
    Geografia: 'GEO',
    Biologia: 'BIO',
    'Língua Inglesa': 'ING',
    História: 'HIS',
    Arte: 'ART',
    Literatura: 'LIT',
    Matemática: 'MAT',
    Química: 'QUI',
    AMAT: 'AMAT',
    ALIN: 'ALIN',
    'Práticas Avançadas de Escrita': 'PAE',
  };
  return map[d] || d.slice(0, 4).toUpperCase();
}

/**
 * Merges static seed records with live Firestore overrides (record overrides, student overrides,
 * and pending items promoted into Conselho after EF launch).
 */
export function mergeConselhoRecords(
  baseRecords: ConselhoRecord[],
  recordOverrides: Record<string, CouncilRecordOverride>,
  studentOverrides: Record<string, StudentOverride>
): MergedConselhoRecord[] {
  const byId = new Map<string, ConselhoRecord>();
  for (const base of baseRecords) {
    byId.set(base.id, base);
  }

  // Add promoted records from Pendentes that aren't already in baseRecords
  for (const ov of Object.values(recordOverrides)) {
    if (ov.isAddedFromPendente && !byId.has(ov.recordId)) {
      const mp = ov.mp ?? 0;
      const ef = ov.ef ?? 0;
      const mf = ov.mf ?? calcMediaFinal(mp, ef);
      byId.set(ov.recordId, {
        id: ov.recordId,
        turma: ov.turma || '301 - FLN',
        num: ov.num ?? 0,
        matricula: ov.matricula ?? 0,
        nome: ov.nome || '',
        pv: ov.pv || '—',
        disciplina: ov.disciplina || '',
        s1: ov.s1 ?? 0,
        s2: ov.s2 ?? 0,
        mp,
        ef,
        nec: ov.nec ?? calcNovaNotaEF(mp),
        mf,
        gap: ov.gap ?? calcGap(mf),
        faltas: ov.faltas ?? 0,
        pres: ov.pres ?? null,
        pend_outras: [],
      });
    }
  }

  const merged: MergedConselhoRecord[] = [];
  for (const base of byId.values()) {
    const docKey = toDocId(base.id);
    const ov = recordOverrides[docKey] || recordOverrides[base.id];
    const stuOv = studentOverrides[String(base.matricula)];

    const s1 = ov?.hasGradeEdit && ov.s1 !== undefined ? ov.s1 : base.s1;
    const s2 = ov?.hasGradeEdit && ov.s2 !== undefined ? ov.s2 : base.s2;
    const mp = ov?.hasGradeEdit && ov.mp !== undefined ? ov.mp : base.mp;
    const ef = ov?.hasGradeEdit && ov.ef !== undefined ? ov.ef : base.ef;
    const nec = ov?.hasGradeEdit && ov.nec !== undefined ? ov.nec : calcNovaNotaEF(mp);
    const mf = ov?.hasGradeEdit && ov.mf !== undefined ? ov.mf : base.mf;
    const gap = ov?.hasGradeEdit && ov.gap !== undefined ? ov.gap : calcGap(mf);
    const faltas = ov?.hasGradeEdit && ov.faltas !== undefined ? ov.faltas : base.faltas;
    const pres = ov?.hasGradeEdit && ov.pres !== undefined ? ov.pres : base.pres;

    const nome = stuOv?.nome ? stuOv.nome : base.nome;
    const turma = stuOv?.turma ? stuOv.turma : base.turma;
    const pv = stuOv?.pv ? stuOv.pv : base.pv;
    const nota_geral = stuOv?.nota_geral ?? '';

    merged.push({
      ...base,
      nome,
      turma,
      pv,
      nota_geral,
      s1,
      s2,
      mp,
      ef,
      nec,
      mf,
      gap,
      faltas,
      pres,
      status: ov?.status ?? 'pendente',
      obs: ov?.obs ?? '',
      isRemoved: Boolean(ov?.isRemoved),
      removedReason: ov?.removedReason ?? '',
      isStudentRemoved: Boolean(stuOv?.isRemoved),
      studentRemovedReason: stuOv?.removedReason ?? '',
      hasGradeEdit: Boolean(ov?.hasGradeEdit),
      updatedByName: ov?.updatedByName || stuOv?.updatedByName,
      updatedAtMs: ov?.updatedAtMs || stuOv?.updatedAtMs,
    });
  }

  return merged;
}

export function getActiveConselhoRecords(allMerged: MergedConselhoRecord[]): MergedConselhoRecord[] {
  return allMerged.filter((r) => !r.isRemoved && !r.isStudentRemoved);
}

export function filterConselhoRecords(
  activeRecords: MergedConselhoRecord[],
  filters: FilterState
): MergedConselhoRecord[] {
  const q = filters.search.trim().toLowerCase();
  return activeRecords.filter((r) => {
    if (filters.turma !== 'ALL' && r.turma !== filters.turma) return false;
    if (filters.disc !== 'ALL' && r.disciplina !== filters.disc) return false;
    if (filters.faixa === 'ajuste_48_49' && !(r.mf >= 4.8 && r.mf < 5.0)) return false;
    if (
      filters.faixa !== 'ALL' &&
      filters.faixa !== 'ajuste_48_49' &&
      getFaixa(r.mf) !== filters.faixa
    ) {
      return false;
    }
    if (q) {
      const hay = `${r.nome} ${r.disciplina} ${r.turma} ${r.matricula} ${r.nota_geral} ${r.obs}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeKPIs(filteredRecords: MergedConselhoRecord[]): KpiSummary {
  const uniqueStudents = new Set(filteredRecords.map((r) => r.matricula)).size;
  const stu301 = new Set(
    filteredRecords.filter((r) => r.turma === '301 - FLN').map((r) => r.matricula)
  ).size;
  const stu302 = new Set(
    filteredRecords.filter((r) => r.turma === '302 - FLN').map((r) => r.matricula)
  ).size;
  const totalOccurrences = filteredRecords.length;
  const avgDiscPerStudent = uniqueStudents ? totalOccurrences / uniqueStudents : 0;
  const limitrofeCount = filteredRecords.filter((r) => r.mf >= 4.5 && r.mf < 5.0).length;
  const limitrofePct = totalOccurrences ? Math.round((limitrofeCount / totalOccurrences) * 100) : 0;
  const criticoCount = filteredRecords.filter((r) => r.mf < 4.0).length;
  const lowPresCount = filteredRecords.filter((r) => r.pres !== null && r.pres < 75).length;
  const aprovadoCount = filteredRecords.filter((r) => r.status === 'aprovado').length;
  const retidoCount = filteredRecords.filter((r) => r.status === 'retido').length;
  const uniqueDisciplines = new Set(filteredRecords.map((r) => r.disciplina)).size;

  return {
    uniqueStudents,
    stu301,
    stu302,
    totalOccurrences,
    avgDiscPerStudent,
    limitrofeCount,
    limitrofePct,
    criticoCount,
    lowPresCount,
    aprovadoCount,
    retidoCount,
    deliberatedCount: aprovadoCount + retidoCount,
    uniqueDisciplines,
  };
}

export function getRemovedSummary(allMerged: MergedConselhoRecord[]): RemovedSummary {
  const remStuMap = new Map<string, RemovedStudentSummary>();
  const remItemList: RemovedItemSummary[] = [];

  for (const r of allMerged) {
    const matKey = String(r.matricula);
    if (r.isStudentRemoved) {
      const existing = remStuMap.get(matKey);
      if (!existing) {
        remStuMap.set(matKey, {
          matricula: matKey,
          nome: r.nome,
          turma: r.turma,
          count: 1,
          reason: r.studentRemovedReason || 'Retirado do Conselho',
          updatedByName: r.updatedByName,
        });
      } else {
        existing.count += 1;
      }
    } else if (r.isRemoved) {
      remItemList.push({
        id: r.id,
        turma: r.turma,
        matricula: r.matricula,
        nome: r.nome,
        disciplina: r.disciplina,
        mp: r.mp,
        ef: r.ef,
        mf: r.mf,
        reason: r.removedReason || 'Disciplina retirada do Conselho',
        updatedByName: r.updatedByName,
      });
    }
  }

  return {
    remStuList: Array.from(remStuMap.values()).sort((a, b) => a.nome.localeCompare(b.nome)),
    remItemList: remItemList.sort(
      (a, b) => a.nome.localeCompare(b.nome) || a.disciplina.localeCompare(b.disciplina)
    ),
  };
}

export function filterPendentes(
  basePendentes: PendenteRecord[],
  resolvedPendentes: Record<string, ResolvedPendente>,
  turma: string,
  tipo: PendTipoFilter,
  search: string
): PendenteRecord[] {
  const q = search.trim().toLowerCase();
  return basePendentes
    .filter((r) => {
      const docKey = toDocId(r.id);
      if (resolvedPendentes[docKey] || resolvedPendentes[r.id]) return false;
      if (turma !== 'ALL' && r.turma !== turma) return false;
      if (tipo === 'NAO_ITIN' && ITIN_MAT_DISCIPLINES.has(r.disciplina)) return false;
      if (tipo === 'ITIN_MAT' && !ITIN_MAT_DISCIPLINES.has(r.disciplina)) return false;
      if (q && !(r.nome.toLowerCase().includes(q) || r.disciplina.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        a.turma.localeCompare(b.turma) ||
        a.disciplina.localeCompare(b.disciplina) ||
        a.nome.localeCompare(b.nome)
    );
}
