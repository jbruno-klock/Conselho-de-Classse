import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  analyzeImportRows,
  parseBrazilianNumber,
  parsePercent,
  parseSpreadsheetBuffer,
} from './excelImport';
import type { MergedConselhoRecord, PendenteRecord } from '../types/council';

const baseMerged: MergedConselhoRecord[] = [
  {
    id: '2012991_Arte',
    turma: '301 - FLN',
    num: 14,
    matricula: 2012991,
    nome: 'JOÃO LUCAS SILVA BRAGA',
    pv: 'D',
    disciplina: 'Arte',
    s1: 7.5,
    s2: 4.1,
    mp: 5.8,
    ef: 4.0,
    nec: 4.2,
    mf: 4.9,
    gap: 0.1,
    faltas: 15,
    pres: 61.5,
    pend_outras: [],
    nota_geral: '',
    status: 'pendente',
    obs: '',
    isRemoved: false,
    removedReason: '',
    isStudentRemoved: false,
    studentRemovedReason: '',
    hasGradeEdit: false,
  },
];

const basePendentes: PendenteRecord[] = [
  {
    id: '2011281_Arte',
    turma: '301 - FLN',
    num: 30,
    matricula: 2011281,
    nome: 'MARIA EDUARDA DOS SANTOS',
    pv: 'EM',
    disciplina: 'Arte',
    s1: 8.7,
    s2: 5.2,
    mp: 6.9,
    nec: 3.1,
    faltas: 4,
    pres: 89.7,
    em_conselho: true,
  },
];

function makeWorkbookArrayBuffer(rows: unknown[][], sheetName = 'Notas'): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return out;
}

test('parseBrazilianNumber and parsePercent handle commas, strings, and Excel ratios', () => {
  assert.equal(parseBrazilianNumber('4,8'), 4.8);
  assert.equal(parseBrazilianNumber(6.5), 6.5);
  assert.equal(parseBrazilianNumber('—'), null);
  assert.equal(parsePercent(0.8974), 89.7);
  assert.equal(parsePercent('92,5%'), 92.5);
});

test('parseSpreadsheetBuffer skips title banner rows and detects columns automatically', () => {
  const buf = makeWorkbookArrayBuffer([
    ['COLÉGIO FLEMING FLN — RELATÓRIO DE NOTAS 3ª SÉRIE'],
    ['Gerado em 27/11/2026'],
    [],
    ['Turma', 'Matrícula', 'Estudante', 'Disciplina', 'Média Parcial', 'Nota EF', 'Presença (%)'],
    ['301 - FLN', 2012991, 'JOÃO LUCAS SILVA BRAGA', 'Arte', '5,8', '4,4', '61,5%'],
  ]);

  const parsed = parseSpreadsheetBuffer(buf, 'relatorio.xlsx');
  assert.equal(parsed.sheets.length, 1);
  assert.equal(parsed.sheets[0].headerRowIndex, 3);
  assert.equal(parsed.sheets[0].rows.length, 1);
  assert.equal(parsed.sheets[0].autoMapping.matricula, 1);
  assert.equal(parsed.sheets[0].autoMapping.ef, 5);
});

test('analyzeImportRows classifies updates, pending EF launches, new cases, and skipped passes', () => {
  const buf = makeWorkbookArrayBuffer([
    ['Turma', 'Estudante', 'Disciplina', 'Média Parcial', 'Nota EF', 'Obs. Ata'],
    // 1. Existing Conselho record (matched by name+disc without matricula!) updated to passing MF 5.1
    ['301 - FLN', 'JOAO LUCAS SILVA BRAGA', 'Arte', 5.8, 4.4, 'Revisão de prova'],
    // 2. Existing Pendente record receiving EF = 2.0 -> MF 4.4 (enters Conselho)
    ['301 - FLN', 'MARIA EDUARDA DOS SANTOS', 'Arte', 6.9, 2.0, ''],
    // 3. Brand-new student below 5.0 -> add_new
    ['302 - FLN', 'NOVO ALUNO TESTE', 'Física', 4.4, 3.0, ''],
    // 4. Brand-new student already passing -> skip_passed
    ['302 - FLN', 'ALUNO APROVADO DIRETO', 'Química', 8.2, '', ''],
  ]);

  const parsed = parseSpreadsheetBuffer(buf, 'notas.xlsx');
  const analysis = analyzeImportRows(
    parsed.sheets[0],
    parsed.sheets[0].autoMapping,
    baseMerged,
    basePendentes,
    {},
    { mode: 'both', autoRemovePassed: true, includePassedNew: false }
  );

  assert.equal(analysis.counts.update, 1);
  assert.equal(analysis.counts.resolve_pendente, 1);
  assert.equal(analysis.counts.add_new, 1);
  assert.equal(analysis.counts.skip_passed, 1);

  const upd = analysis.candidates.find((c) => c.action === 'update')!;
  assert.equal(upd.matchedRecordId, '2012991_Arte');
  assert.equal(upd.mf, 5.1);
  assert.equal(upd.willAutoRemove, true);

  const pend = analysis.candidates.find((c) => c.action === 'resolve_pendente')!;
  assert.equal(pend.willEnterConselho, true);
  assert.equal(pend.mf, 4.4);

  const added = analysis.candidates.find((c) => c.action === 'add_new')!;
  assert.equal(added.nome, 'NOVO ALUNO TESTE');
  assert.equal(added.mf, 3.7);
});

test('analyzeImportRows respects update_only and add_only modes', () => {
  const buf = makeWorkbookArrayBuffer([
    ['Turma', 'Matrícula', 'Estudante', 'Disciplina', 'Média Parcial', 'Nota EF'],
    ['301 - FLN', 2012991, 'JOÃO LUCAS SILVA BRAGA', 'Arte', 5.8, 3.8],
    ['302 - FLN', 2099991, 'NOVO ALUNO', 'História', 4.6, 3.2],
  ]);
  const parsed = parseSpreadsheetBuffer(buf, 'notas.xlsx');

  const updateOnly = analyzeImportRows(
    parsed.sheets[0],
    parsed.sheets[0].autoMapping,
    baseMerged,
    basePendentes,
    {},
    { mode: 'update_only', autoRemovePassed: true, includePassedNew: false }
  );
  assert.equal(updateOnly.counts.update, 1);
  assert.equal(updateOnly.counts.add_new, 0);
  assert.equal(updateOnly.counts.skip_mode, 1);

  const addOnly = analyzeImportRows(
    parsed.sheets[0],
    parsed.sheets[0].autoMapping,
    baseMerged,
    basePendentes,
    {},
    { mode: 'add_only', autoRemovePassed: true, includePassedNew: false }
  );
  assert.equal(addOnly.counts.update, 0);
  assert.equal(addOnly.counts.add_new, 1);
  assert.equal(addOnly.counts.skip_mode, 1);
});
