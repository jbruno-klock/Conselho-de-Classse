import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import type {
  DecisionStatus,
  MergedConselhoRecord,
  PendenteRecord,
  ResolvedPendente,
} from '../types/council';
import {
  calcGap,
  calcMediaFinal,
  calcMediaParcial,
  calcNovaNotaEF,
  clampNumber,
  sanitizeText,
  toDocId,
  trunc1,
} from './grades';

export type ImportMode = 'both' | 'update_only' | 'add_only';

export type ImportFieldKey =
  | 'turma'
  | 'num'
  | 'matricula'
  | 'nome'
  | 'pv'
  | 'disciplina'
  | 's1'
  | 's2'
  | 'mp'
  | 'ef'
  | 'mf'
  | 'faltas'
  | 'pres'
  | 'status'
  | 'obs'
  | 'nota_geral';

export type ColumnMapping = Partial<Record<ImportFieldKey, number>>;

export interface ParsedSheet {
  sheetName: string;
  headerRowIndex: number;
  headers: string[];
  rows: unknown[][];
  autoMapping: ColumnMapping;
}

export interface ParsedWorkbook {
  fileName: string;
  sheets: ParsedSheet[];
}

export type ImportActionType =
  | 'update'
  | 'resolve_pendente'
  | 'add_new'
  | 'skip_passed'
  | 'skip_unchanged'
  | 'skip_mode'
  | 'invalid';

export interface ImportCandidate {
  rowKey: string;
  rowNumber: number;
  action: ImportActionType;
  reason: string;
  matchedRecordId?: string;
  matchedPendente?: PendenteRecord;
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
  status?: DecisionStatus;
  obs?: string;
  nota_geral?: string;
  prevMp?: number;
  prevEf?: number;
  prevMf?: number;
  prevStatus?: DecisionStatus;
  willAutoRemove?: boolean;
  willEnterConselho?: boolean;
}

export interface ImportAnalysis {
  candidates: ImportCandidate[];
  counts: {
    update: number;
    resolve_pendente: number;
    add_new: number;
    skip_passed: number;
    skip_unchanged: number;
    skip_mode: number;
    invalid: number;
  };
}

export const FIELD_LABELS: Record<ImportFieldKey, string> = {
  nome: 'Estudante *',
  disciplina: 'Disciplina *',
  matricula: 'Matrícula',
  turma: 'Turma',
  num: 'Nº Chamada',
  pv: 'Projeto de Vida (PV)',
  s1: '1º Semestre',
  s2: '2º Semestre',
  mp: 'Média Parcial (MP)',
  ef: 'Nota Exame Final (EF)',
  mf: 'Média Final (MF)',
  faltas: 'Faltas',
  pres: 'Presença (%)',
  status: 'Decisão Conselho',
  obs: 'Observações Ata',
  nota_geral: 'Obs. Geral Estudante',
};

const HEADER_ALIASES: Record<ImportFieldKey, string[]> = {
  turma: ['turma', 'classe', 'serie', 'turma fln'],
  num: ['n', 'no', 'nº', 'num', 'numero', 'chamada'],
  matricula: ['matricula', 'mat', 'ra', 'codigo', 'cod', 'id aluno'],
  nome: ['estudante', 'aluno', 'nome', 'nome completo', 'discente', 'nome do aluno'],
  pv: ['pv', 'projeto de vida'],
  disciplina: ['disciplina', 'componente', 'componente curricular', 'materia', 'disciplina / componente'],
  s1: ['1o sem', '1º sem', '1 sem', 's1', 'semestre 1', '1 semestre', '1o semestre', 'media 1', 'm1', '1o s'],
  s2: ['2o sem', '2º sem', '2 sem', 's2', 'semestre 2', '2 semestre', '2o semestre', 'media 2', 'm2', '2o s'],
  mp: ['media parcial', 'med parcial', 'med. parcial', 'mp', 'media anual', 'ma', 'parcial'],
  ef: [
    'nota ef',
    'nota ef atual',
    'ef',
    'exame final',
    'exame',
    'nota exame',
    'nota no exame final',
    'rec final',
    'recuperacao final',
    'nota do exame',
  ],
  mf: ['media final', 'media final atual', 'mf', 'nota final', 'final'],
  faltas: ['faltas', 'total de faltas', 'total faltas', 'ft', 'qtd faltas'],
  pres: ['presenca', 'presenca (%)', 'presenca %', 'frequencia', 'frequencia (%)', 'freq', 'freq %', '% presenca'],
  status: ['decisao', 'decisao do conselho', 'decisao conselho', 'resultado conselho', 'status conselho'],
  obs: ['obs', 'obs ata', 'observacoes ata', 'observacao ata', 'observacoes', 'observacao', 'obs / ata'],
  nota_geral: ['obs geral estudante', 'obs geral', 'observacao geral', 'obs do estudante'],
};

export function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[º°]/g, 'o')
    .replace(/[^a-z0-9%./\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTextKey(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBrazilianNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const str = String(raw).trim();
  if (!str || str === '-' || str === '—' || str.toLowerCase() === 'n/a') return null;
  const cleaned = str.replace(/%/g, '').replace(/\s+/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parsePercent(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const str = String(raw).trim();
  const hasPctSymbol = str.includes('%');
  const num = parseBrazilianNumber(raw);
  if (num === null) return null;
  // Excel percentage cells often store 0.8974 for 89.74%
  if (!hasPctSymbol && num > 0 && num <= 1) {
    return Math.round(num * 1000) / 10;
  }
  return Math.round(clampNumber(num, 0, 100) * 10) / 10;
}

export function parseStatusValue(raw: unknown): DecisionStatus | undefined {
  const norm = normalizeTextKey(raw);
  if (!norm) return undefined;
  if (norm.includes('aprov')) return 'aprovado';
  if (norm.includes('retid') || norm.includes('reprov')) return 'retido';
  if (norm.includes('pend')) return 'pendente';
  return undefined;
}

export function normalizeTurma(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '301 - FLN';
  if (str.includes('301')) return '301 - FLN';
  if (str.includes('302')) return '302 - FLN';
  return sanitizeText(str, 32);
}

function hashMatriculaFromName(nome: string): number {
  let h = 0;
  const key = normalizeTextKey(nome);
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) % 8999999;
  }
  return 90000000 + Math.abs(h);
}

function detectMappingForRow(row: unknown[]): { mapping: ColumnMapping; score: number } {
  const mapping: ColumnMapping = {};
  let score = 0;
  const usedCols = new Set<number>();

  // Priority order so exact matches win before looser aliases
  const fieldOrder: ImportFieldKey[] = [
    'matricula',
    'nome',
    'disciplina',
    'turma',
    'mp',
    'ef',
    'mf',
    's1',
    's2',
    'pres',
    'faltas',
    'status',
    'obs',
    'nota_geral',
    'pv',
    'num',
  ];

  const normalizedCells = row.map(normalizeHeader);

  for (const field of fieldOrder) {
    const aliases = HEADER_ALIASES[field];
    // Pass 1: exact normalized match
    let matchedIdx = normalizedCells.findIndex(
      (cell, idx) => !usedCols.has(idx) && cell.length > 0 && aliases.includes(cell)
    );
    // Pass 2: substring match for longer aliases (>= 4 chars)
    if (matchedIdx === -1) {
      matchedIdx = normalizedCells.findIndex(
        (cell, idx) =>
          !usedCols.has(idx) &&
          cell.length >= 4 &&
          aliases.some((alias) => alias.length >= 4 && cell.includes(alias))
      );
    }
    if (matchedIdx !== -1) {
      mapping[field] = matchedIdx;
      usedCols.add(matchedIdx);
      score += field === 'nome' || field === 'disciplina' || field === 'ef' || field === 'mp' ? 3 : 1;
    }
  }

  return { mapping, score };
}

export function parseSpreadsheetBuffer(
  buffer: ArrayBuffer,
  fileName: string
): ParsedWorkbook {
  const isCsv = fileName.toLowerCase().endsWith('.csv');
  let wb: XLSX.WorkBook;

  if (isCsv) {
    const text = new TextDecoder('utf-8').decode(buffer);
    wb = XLSX.read(text, { type: 'string', FS: text.includes(';') ? ';' : ',' });
  } else {
    wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  }

  const sheets: ParsedSheet[] = wb.SheetNames.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
    });

    let bestIdx = 0;
    let bestScore = -1;
    let bestMapping: ColumnMapping = {};

    const scanLimit = Math.min(matrix.length, 15);
    for (let i = 0; i < scanLimit; i++) {
      const { mapping, score } = detectMappingForRow(matrix[i] || []);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
        bestMapping = mapping;
      }
    }

    const headerRow = (matrix[bestIdx] || []).map((cell, idx) => {
      const label = String(cell ?? '').trim();
      return label || `Coluna ${idx + 1}`;
    });

    const dataRows = matrix.slice(bestIdx + 1).filter((r) =>
      Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
    );

    return {
      sheetName,
      headerRowIndex: bestIdx,
      headers: headerRow,
      rows: dataRows,
      autoMapping: bestMapping,
    };
  });

  return { fileName, sheets };
}

export function analyzeImportRows(
  sheet: ParsedSheet,
  mapping: ColumnMapping,
  allMergedRecords: MergedConselhoRecord[],
  basePendentes: PendenteRecord[],
  resolvedPendentes: Record<string, ResolvedPendente>,
  options: {
    mode: ImportMode;
    autoRemovePassed: boolean;
    includePassedNew: boolean;
  }
): ImportAnalysis {
  // Build fast lookup indices
  const byDocId = new Map<string, MergedConselhoRecord>();
  const byNameDisc = new Map<string, MergedConselhoRecord>();
  const studentMetaByName = new Map<string, { matricula: number; turma: string; num: number; pv: string }>();
  const studentMetaByMat = new Map<number, { nome: string; turma: string; num: number; pv: string }>();

  for (const r of allMergedRecords) {
    byDocId.set(toDocId(r.id), r);
    byNameDisc.set(`${normalizeTextKey(r.nome)}|${normalizeTextKey(r.disciplina)}`, r);
    studentMetaByName.set(normalizeTextKey(r.nome), {
      matricula: r.matricula,
      turma: r.turma,
      num: r.num,
      pv: r.pv,
    });
    studentMetaByMat.set(r.matricula, {
      nome: r.nome,
      turma: r.turma,
      num: r.num,
      pv: r.pv,
    });
  }

  const pendByDocId = new Map<string, PendenteRecord>();
  const pendByNameDisc = new Map<string, PendenteRecord>();
  for (const p of basePendentes) {
    const docKey = toDocId(p.id);
    if (resolvedPendentes[docKey] || resolvedPendentes[p.id]) continue;
    pendByDocId.set(docKey, p);
    pendByNameDisc.set(`${normalizeTextKey(p.nome)}|${normalizeTextKey(p.disciplina)}`, p);
    if (!studentMetaByName.has(normalizeTextKey(p.nome))) {
      studentMetaByName.set(normalizeTextKey(p.nome), {
        matricula: p.matricula,
        turma: p.turma,
        num: p.num,
        pv: p.pv,
      });
    }
    if (!studentMetaByMat.has(p.matricula)) {
      studentMetaByMat.set(p.matricula, {
        nome: p.nome,
        turma: p.turma,
        num: p.num,
        pv: p.pv,
      });
    }
  }

  const getCell = (row: unknown[], field: ImportFieldKey): unknown => {
    const idx = mapping[field];
    if (idx === undefined || idx < 0) return undefined;
    return row[idx];
  };

  const candidates: ImportCandidate[] = [];
  const counts: ImportAnalysis['counts'] = {
    update: 0,
    resolve_pendente: 0,
    add_new: 0,
    skip_passed: 0,
    skip_unchanged: 0,
    skip_mode: 0,
    invalid: 0,
  };

  sheet.rows.forEach((row, idx) => {
    const rowNumber = sheet.headerRowIndex + idx + 2;
    const rawNome = sanitizeText(String(getCell(row, 'nome') ?? ''), 140);
    const rawDisc = sanitizeText(String(getCell(row, 'disciplina') ?? ''), 80);
    const rawMatNum = parseBrazilianNumber(getCell(row, 'matricula'));

    // Skip footer/total rows (e.g. "TOTAL GERAL")
    if (normalizeTextKey(rawNome).startsWith('total') || normalizeTextKey(rawDisc).startsWith('total')) {
      return;
    }

    if (!rawDisc || (!rawNome && rawMatNum === null)) {
      counts.invalid += 1;
      candidates.push({
        rowKey: `row_${rowNumber}`,
        rowNumber,
        action: 'invalid',
        reason: 'Falta informar Estudante/Matrícula ou Disciplina',
        turma: '301 - FLN',
        num: 0,
        matricula: 0,
        nome: rawNome || '(sem nome)',
        pv: '—',
        disciplina: rawDisc || '(sem disciplina)',
        s1: 0,
        s2: 0,
        mp: 0,
        ef: 0,
        nec: 0,
        mf: 0,
        gap: 0,
        faltas: 0,
        pres: null,
      });
      return;
    }

    const parsedMat = rawMatNum !== null ? Math.round(Math.abs(rawMatNum)) : null;
    const knownByMat = parsedMat !== null ? studentMetaByMat.get(parsedMat) : undefined;
    const knownByName = rawNome ? studentMetaByName.get(normalizeTextKey(rawNome)) : undefined;

    const nome = rawNome || knownByMat?.nome || '';
    const matricula = parsedMat ?? knownByName?.matricula ?? hashMatriculaFromName(nome);

    // Try matching existing Conselho record or Pendente record
    const docKeyFromMat = toDocId(`${matricula}_${rawDisc}`);
    const nameDiscKey = `${normalizeTextKey(nome)}|${normalizeTextKey(rawDisc)}`;

    const matchedConselho = byDocId.get(docKeyFromMat) || byNameDisc.get(nameDiscKey);
    const matchedPend = !matchedConselho
      ? pendByDocId.get(docKeyFromMat) || pendByNameDisc.get(nameDiscKey)
      : undefined;

    const s1In = parseBrazilianNumber(getCell(row, 's1'));
    const s2In = parseBrazilianNumber(getCell(row, 's2'));
    const mpIn = parseBrazilianNumber(getCell(row, 'mp'));
    const efIn = parseBrazilianNumber(getCell(row, 'ef'));
    const mfIn = parseBrazilianNumber(getCell(row, 'mf'));
    const faltasIn = parseBrazilianNumber(getCell(row, 'faltas'));
    const presIn = parsePercent(getCell(row, 'pres'));
    const statusIn = parseStatusValue(getCell(row, 'status'));
    const obsRaw = getCell(row, 'obs');
    const obsIn = obsRaw !== undefined && String(obsRaw).trim() !== '' ? sanitizeText(String(obsRaw), 500) : undefined;
    const notaGeralRaw = getCell(row, 'nota_geral');
    const notaGeralIn =
      notaGeralRaw !== undefined && String(notaGeralRaw).trim() !== ''
        ? sanitizeText(String(notaGeralRaw), 600)
        : undefined;

    const rawTurma = getCell(row, 'turma');
    const rawNum = parseBrazilianNumber(getCell(row, 'num'));
    const rawPv = sanitizeText(String(getCell(row, 'pv') ?? ''), 16);

    // Case 1: Matches existing Conselho record -> UPDATE
    if (matchedConselho) {
      const s1 = s1In !== null ? clampNumber(trunc1(s1In), 0, 10) : matchedConselho.s1;
      const s2 = s2In !== null ? clampNumber(trunc1(s2In), 0, 10) : matchedConselho.s2;
      const mp =
        mpIn !== null
          ? clampNumber(trunc1(mpIn), 0, 10)
          : s1In !== null || s2In !== null
            ? calcMediaParcial(s1, s2)
            : matchedConselho.mp;
      const ef = efIn !== null ? clampNumber(trunc1(efIn), 0, 10) : matchedConselho.ef;
      const mf =
        mpIn !== null || efIn !== null || s1In !== null || s2In !== null
          ? calcMediaFinal(mp, ef)
          : mfIn !== null
            ? clampNumber(trunc1(mfIn), 0, 10)
            : matchedConselho.mf;
      const nec = calcNovaNotaEF(mp);
      const gap = calcGap(mf);
      const faltas =
        faltasIn !== null ? clampNumber(Math.round(faltasIn), 0, 500) : matchedConselho.faltas;
      const pres = presIn !== null ? presIn : matchedConselho.pres;

      const gradesChanged =
        s1 !== matchedConselho.s1 ||
        s2 !== matchedConselho.s2 ||
        mp !== matchedConselho.mp ||
        ef !== matchedConselho.ef ||
        mf !== matchedConselho.mf ||
        faltas !== matchedConselho.faltas ||
        (pres !== null && pres !== matchedConselho.pres);
      const delibChanged =
        (statusIn !== undefined && statusIn !== matchedConselho.status) ||
        (obsIn !== undefined && obsIn !== matchedConselho.obs);

      const willAutoRemove = options.autoRemovePassed && mf >= 5.0;

      if (options.mode === 'add_only') {
        counts.skip_mode += 1;
        candidates.push({
          rowKey: `row_${rowNumber}_${matchedConselho.id}`,
          rowNumber,
          action: 'skip_mode',
          reason: 'Registro já existe (modo somente incluir novos)',
          matchedRecordId: matchedConselho.id,
          turma: matchedConselho.turma,
          num: matchedConselho.num,
          matricula: matchedConselho.matricula,
          nome: matchedConselho.nome,
          pv: matchedConselho.pv,
          disciplina: matchedConselho.disciplina,
          s1,
          s2,
          mp,
          ef,
          nec,
          mf,
          gap,
          faltas,
          pres,
          prevMp: matchedConselho.mp,
          prevEf: matchedConselho.ef,
          prevMf: matchedConselho.mf,
        });
        return;
      }

      if (!gradesChanged && !delibChanged) {
        counts.skip_unchanged += 1;
        candidates.push({
          rowKey: `row_${rowNumber}_${matchedConselho.id}`,
          rowNumber,
          action: 'skip_unchanged',
          reason: 'Notas e deliberação já idênticas',
          matchedRecordId: matchedConselho.id,
          turma: matchedConselho.turma,
          num: matchedConselho.num,
          matricula: matchedConselho.matricula,
          nome: matchedConselho.nome,
          pv: matchedConselho.pv,
          disciplina: matchedConselho.disciplina,
          s1,
          s2,
          mp,
          ef,
          nec,
          mf,
          gap,
          faltas,
          pres,
          prevMp: matchedConselho.mp,
          prevEf: matchedConselho.ef,
          prevMf: matchedConselho.mf,
        });
        return;
      }

      counts.update += 1;
      candidates.push({
        rowKey: `row_${rowNumber}_${matchedConselho.id}`,
        rowNumber,
        action: 'update',
        reason: willAutoRemove
          ? `Atualiza notas e retira do Conselho (MF ${mf.toFixed(1).replace('.', ',')} ≥ 5,0)`
          : 'Atualiza notas/deliberação no Conselho',
        matchedRecordId: matchedConselho.id,
        turma: matchedConselho.turma,
        num: matchedConselho.num,
        matricula: matchedConselho.matricula,
        nome: matchedConselho.nome,
        pv: matchedConselho.pv,
        disciplina: matchedConselho.disciplina,
        s1,
        s2,
        mp,
        ef,
        nec,
        mf,
        gap,
        faltas,
        pres,
        status: statusIn,
        obs: obsIn,
        nota_geral: notaGeralIn,
        prevMp: matchedConselho.mp,
        prevEf: matchedConselho.ef,
        prevMf: matchedConselho.mf,
        prevStatus: matchedConselho.status,
        willAutoRemove,
      });
      return;
    }

    // Case 2: Matches an unresolved Pendente record and has an EF grade -> RESOLVE PENDENTE
    if (matchedPend) {
      if (efIn === null) {
        counts.skip_unchanged += 1;
        candidates.push({
          rowKey: `row_${rowNumber}_${matchedPend.id}`,
          rowNumber,
          action: 'skip_unchanged',
          reason: 'Pendência sem nova nota de EF informada',
          matchedPendente: matchedPend,
          turma: matchedPend.turma,
          num: matchedPend.num,
          matricula: matchedPend.matricula,
          nome: matchedPend.nome,
          pv: matchedPend.pv,
          disciplina: matchedPend.disciplina,
          s1: matchedPend.s1 ?? 0,
          s2: matchedPend.s2 ?? 0,
          mp: matchedPend.mp,
          ef: 0,
          nec: matchedPend.nec,
          mf: matchedPend.mp,
          gap: calcGap(matchedPend.mp),
          faltas: matchedPend.faltas,
          pres: matchedPend.pres,
        });
        return;
      }

      const ef = clampNumber(trunc1(efIn), 0, 10);
      const mp = mpIn !== null ? clampNumber(trunc1(mpIn), 0, 10) : matchedPend.mp;
      const mf = calcMediaFinal(mp, ef);
      const willEnterConselho = mf < 5.0;

      if (options.mode === 'add_only' && !willEnterConselho) {
        counts.skip_mode += 1;
        candidates.push({
          rowKey: `row_${rowNumber}_${matchedPend.id}`,
          rowNumber,
          action: 'skip_mode',
          reason: 'Pendência aprovada (modo somente incluir novos)',
          matchedPendente: matchedPend,
          turma: matchedPend.turma,
          num: matchedPend.num,
          matricula: matchedPend.matricula,
          nome: matchedPend.nome,
          pv: matchedPend.pv,
          disciplina: matchedPend.disciplina,
          s1: matchedPend.s1 ?? 0,
          s2: matchedPend.s2 ?? 0,
          mp,
          ef,
          nec: calcNovaNotaEF(mp),
          mf,
          gap: calcGap(mf),
          faltas: matchedPend.faltas,
          pres: matchedPend.pres,
        });
        return;
      }

      counts.resolve_pendente += 1;
      candidates.push({
        rowKey: `row_${rowNumber}_${matchedPend.id}`,
        rowNumber,
        action: 'resolve_pendente',
        reason: willEnterConselho
          ? `Lança EF e inclui no Conselho (MF ${mf.toFixed(1).replace('.', ',')} < 5,0)`
          : `Lança EF e resolve pendência (Aprovado MF ${mf.toFixed(1).replace('.', ',')})`,
        matchedPendente: { ...matchedPend, mp },
        turma: matchedPend.turma,
        num: matchedPend.num,
        matricula: matchedPend.matricula,
        nome: matchedPend.nome,
        pv: matchedPend.pv,
        disciplina: matchedPend.disciplina,
        s1: s1In !== null ? clampNumber(trunc1(s1In), 0, 10) : (matchedPend.s1 ?? 0),
        s2: s2In !== null ? clampNumber(trunc1(s2In), 0, 10) : (matchedPend.s2 ?? 0),
        mp,
        ef,
        nec: calcNovaNotaEF(mp),
        mf,
        gap: calcGap(mf),
        faltas: faltasIn !== null ? clampNumber(Math.round(faltasIn), 0, 500) : matchedPend.faltas,
        pres: presIn !== null ? presIn : matchedPend.pres,
        status: statusIn,
        obs: obsIn,
        prevMp: matchedPend.mp,
        willEnterConselho,
      });
      return;
    }

    // Case 3: Brand-new student-discipline record -> ADD NEW (or SKIP if already passed)
    const s1 = s1In !== null ? clampNumber(trunc1(s1In), 0, 10) : 0;
    const s2 = s2In !== null ? clampNumber(trunc1(s2In), 0, 10) : 0;
    const mp =
      mpIn !== null
        ? clampNumber(trunc1(mpIn), 0, 10)
        : s1In !== null || s2In !== null
          ? calcMediaParcial(s1, s2)
          : mfIn !== null
            ? clampNumber(trunc1(mfIn), 0, 10)
            : null;

    if (mp === null) {
      counts.invalid += 1;
      candidates.push({
        rowKey: `row_${rowNumber}_new`,
        rowNumber,
        action: 'invalid',
        reason: 'Informe ao menos Média Parcial (ou 1º/2º Semestre) ou Média Final',
        turma: normalizeTurma(rawTurma || knownByName?.turma || knownByMat?.turma),
        num: rawNum !== null ? Math.round(rawNum) : knownByName?.num ?? knownByMat?.num ?? 0,
        matricula,
        nome,
        pv: rawPv || knownByName?.pv || knownByMat?.pv || '—',
        disciplina: rawDisc,
        s1,
        s2,
        mp: 0,
        ef: 0,
        nec: 0,
        mf: 0,
        gap: 0,
        faltas: 0,
        pres: presIn,
      });
      return;
    }

    // Check direct approval (MP >= 7.0 and no EF) or EF pass (MF >= 5.0)
    const hasEf = efIn !== null;
    const ef = hasEf ? clampNumber(trunc1(efIn), 0, 10) : 0;
    const mf = hasEf
      ? calcMediaFinal(mp, ef)
      : mfIn !== null
        ? clampNumber(trunc1(mfIn), 0, 10)
        : mp;
    const nec = calcNovaNotaEF(mp);
    const gap = calcGap(mf);
    const turma = normalizeTurma(rawTurma || knownByName?.turma || knownByMat?.turma);
    const num = rawNum !== null ? clampNumber(Math.round(rawNum), 0, 999) : knownByName?.num ?? knownByMat?.num ?? 0;
    const pv = rawPv || knownByName?.pv || knownByMat?.pv || '—';
    const faltas = faltasIn !== null ? clampNumber(Math.round(faltasIn), 0, 500) : 0;

    if (options.mode === 'update_only') {
      counts.skip_mode += 1;
      candidates.push({
        rowKey: `row_${rowNumber}_new_${matricula}_${rawDisc}`,
        rowNumber,
        action: 'skip_mode',
        reason: 'Novo registro ignorado (modo somente atualizar)',
        turma,
        num,
        matricula,
        nome,
        pv,
        disciplina: rawDisc,
        s1,
        s2,
        mp,
        ef,
        nec,
        mf,
        gap,
        faltas,
        pres: presIn,
      });
      return;
    }

    const isDirectPass = !hasEf && mp >= 7.0;
    const isFinalPass = mf >= 5.0;

    if ((isDirectPass || isFinalPass) && !options.includePassedNew) {
      counts.skip_passed += 1;
      candidates.push({
        rowKey: `row_${rowNumber}_pass_${matricula}_${rawDisc}`,
        rowNumber,
        action: 'skip_passed',
        reason: isDirectPass
          ? `Aprovado direto (MP ${mp.toFixed(1).replace('.', ',')} ≥ 7,0)`
          : `Aprovado no EF (MF ${mf.toFixed(1).replace('.', ',')} ≥ 5,0)`,
        turma,
        num,
        matricula,
        nome,
        pv,
        disciplina: rawDisc,
        s1,
        s2,
        mp,
        ef,
        nec,
        mf,
        gap,
        faltas,
        pres: presIn,
      });
      return;
    }

    counts.add_new += 1;
    candidates.push({
      rowKey: `row_${rowNumber}_add_${matricula}_${rawDisc}`,
      rowNumber,
      action: 'add_new',
      reason: 'Incluir novo registro no Conselho',
      turma,
      num,
      matricula,
      nome,
      pv,
      disciplina: rawDisc,
      s1,
      s2,
      mp,
      ef,
      nec,
      mf,
      gap,
      faltas,
      pres: presIn,
      status: statusIn,
      obs: obsIn,
      nota_geral: notaGeralIn,
    });
  });

  return { candidates, counts };
}

export async function downloadImportTemplate(): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Notas Conselho');

  const headers = [
    'Turma',
    'Nº',
    'Matrícula',
    'Estudante',
    'PV',
    'Disciplina',
    '1º Sem',
    '2º Sem',
    'Média Parcial',
    'Nota EF',
    'Faltas',
    'Presença (%)',
    'Decisão Conselho',
    'Observações Ata',
  ];

  const headerRow = ws.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF124C2F' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  ws.addRow([
    '301 - FLN',
    14,
    2012991,
    'JOÃO LUCAS SILVA BRAGA',
    'D',
    'Arte',
    7.5,
    4.1,
    5.8,
    4.5,
    15,
    61.5,
    'Aprovado em Conselho',
    'Nota EF revisada após entrega de trabalho',
  ]);
  ws.addRow([
    '302 - FLN',
    45,
    2099999,
    'EXEMPLO NOVO ESTUDANTE',
    'D',
    'Física',
    5.0,
    4.2,
    4.6,
    3.8,
    4,
    92.0,
    'Pendente',
    'Novo caso incluído via Excel',
  ]);

  [12, 6, 12, 34, 6, 18, 9, 9, 13, 10, 8, 13, 20, 34].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Modelo_Importacao_Notas_Fleming_2026.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
