import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcGap,
  calcMediaFinal,
  calcMediaParcial,
  calcNovaNotaEF,
  computeKPIs,
  COUNCIL_ROOM_ID,
  filterConselhoRecords,
  filterPendentes,
  getActiveConselhoRecords,
  getFaixa,
  getInitials,
  getRemovedSummary,
  mergeConselhoRecords,
  toDocId,
  trunc1,
} from './grades';
import type {
  ConselhoRecord,
  CouncilRecordOverride,
  PendenteRecord,
  ResolvedPendente,
  StudentOverride,
} from '../types/council';

const sampleRecords: ConselhoRecord[] = [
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
    pres: 61.53,
    pend_outras: [],
  },
  {
    id: '2015574_Língua Inglesa',
    turma: '302 - FLN',
    num: 22,
    matricula: 2015574,
    nome: 'MARIA CLARA PEREIRA',
    pv: 'ED',
    disciplina: 'Língua Inglesa',
    s1: 4.0,
    s2: 4.2,
    mp: 4.1,
    ef: 3.5,
    nec: 5.9,
    mf: 3.8,
    gap: 1.2,
    faltas: 4,
    pres: 90.0,
    pend_outras: ['Física'],
  },
];

const samplePendentes: PendenteRecord[] = [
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
    pres: 89.74,
    em_conselho: true,
  },
  {
    id: '2011281_Matemática',
    turma: '301 - FLN',
    num: 30,
    matricula: 2011281,
    nome: 'MARIA EDUARDA DOS SANTOS',
    pv: 'EM',
    disciplina: 'Matemática',
    s1: 5.0,
    s2: 5.0,
    mp: 5.0,
    nec: 5.0,
    faltas: 2,
    pres: 95.0,
    em_conselho: false,
  },
];

test('trunc1 and grade formulas match Fleming GvCollege rules', () => {
  assert.equal(trunc1(6.95), 6.9);
  assert.equal(trunc1(5.8), 5.8);
  assert.equal(calcMediaParcial(8.7, 5.2), 6.9);
  assert.equal(calcMediaFinal(5.8, 4.0), 4.9);
  assert.equal(calcMediaFinal(5.8, 4.2), 5.0);
  assert.equal(calcNovaNotaEF(5.8), 4.2);
  assert.equal(calcNovaNotaEF(6.9), 3.1);
  assert.equal(calcGap(4.9), 0.1);
  assert.equal(calcGap(5.2), 0);
});

test('getFaixa classifies MF into exact Fleming bands', () => {
  assert.equal(getFaixa(5.0), 'aprovado');
  assert.equal(getFaixa(4.9), 'limitrofe');
  assert.equal(getFaixa(4.5), 'limitrofe');
  assert.equal(getFaixa(4.4), 'atencao');
  assert.equal(getFaixa(4.0), 'atencao');
  assert.equal(getFaixa(3.9), 'critico');
});

test('toDocId produces Firestore-safe ASCII IDs without accents or spaces', () => {
  const safe = toDocId('2015574_Língua Inglesa');
  assert.equal(safe, '2015574_Lingua_Inglesa');
  assert.match(safe, /^[a-zA-Z0-9_-]+$/);
});

test('mergeConselhoRecords merges granular overrides and promoted pendentes without clobbering', () => {
  const recordOverrides: Record<string, CouncilRecordOverride> = {
    [toDocId('2012991_Arte')]: {
      recordId: '2012991_Arte',
      roomId: COUNCIL_ROOM_ID,
      status: 'aprovado',
      obs: 'Aprovado por unanimidade',
      isRemoved: false,
      removedReason: '',
      hasGradeEdit: false,
      isAddedFromPendente: false,
      updatedByUid: 'uid1',
      updatedByName: 'Prof. Ana',
    },
    [toDocId('2011281_Arte')]: {
      recordId: '2011281_Arte',
      roomId: COUNCIL_ROOM_ID,
      status: 'pendente',
      obs: '',
      isRemoved: false,
      removedReason: '',
      hasGradeEdit: true,
      isAddedFromPendente: true,
      turma: '301 - FLN',
      num: 30,
      matricula: 2011281,
      nome: 'MARIA EDUARDA DOS SANTOS',
      pv: 'EM',
      disciplina: 'Arte',
      s1: 8.7,
      s2: 5.2,
      mp: 6.9,
      ef: 2.0,
      nec: 3.1,
      mf: 4.4,
      gap: 0.6,
      faltas: 4,
      pres: 89.74,
      updatedByUid: 'uid2',
      updatedByName: 'Prof. Carlos',
    },
  };

  const studentOverrides: Record<string, StudentOverride> = {
    '2012991': {
      matricula: '2012991',
      roomId: COUNCIL_ROOM_ID,
      nome: 'JOÃO LUCAS SILVA BRAGA',
      turma: '301 - FLN',
      pv: 'ED',
      nota_geral: 'Família ciente',
      isRemoved: false,
      removedReason: '',
      updatedByUid: 'uid1',
      updatedByName: 'Prof. Ana',
    },
  };

  const merged = mergeConselhoRecords(sampleRecords, recordOverrides, studentOverrides);
  assert.equal(merged.length, 3);

  const joao = merged.find((r) => r.id === '2012991_Arte')!;
  assert.equal(joao.status, 'aprovado');
  assert.equal(joao.obs, 'Aprovado por unanimidade');
  assert.equal(joao.pv, 'ED');
  assert.equal(joao.nota_geral, 'Família ciente');

  const promoted = merged.find((r) => r.id === '2011281_Arte')!;
  assert.equal(promoted.mf, 4.4);
  assert.equal(promoted.gap, 0.6);
});

test('filterConselhoRecords, computeKPIs, and getRemovedSummary work end-to-end', () => {
  const recordOverrides: Record<string, CouncilRecordOverride> = {
    [toDocId('2012991_Arte')]: {
      recordId: '2012991_Arte',
      roomId: COUNCIL_ROOM_ID,
      status: 'aprovado',
      obs: '',
      isRemoved: true,
      removedReason: 'Ajustado p/ MF 5,0 (≥ 5,0)',
      hasGradeEdit: true,
      ef: 4.2,
      mf: 5.0,
      gap: 0,
      isAddedFromPendente: false,
      updatedByUid: 'uid1',
      updatedByName: 'Prof. Ana',
    },
  };

  const merged = mergeConselhoRecords(sampleRecords, recordOverrides, {});
  const active = getActiveConselhoRecords(merged);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, '2015574_Língua Inglesa');

  const removed = getRemovedSummary(merged);
  assert.equal(removed.remItemList.length, 1);
  assert.equal(removed.remItemList[0].disciplina, 'Arte');

  const kpis = computeKPIs(active);
  assert.equal(kpis.uniqueStudents, 1);
  assert.equal(kpis.stu302, 1);
  assert.equal(kpis.criticoCount, 1);
  assert.equal(kpis.deliberatedCount, 0);

  const filteredSearch = filterConselhoRecords(active, {
    turma: 'ALL',
    faixa: 'critico',
    disc: 'ALL',
    search: 'maria',
    sort: 'qtd_desc',
  });
  assert.equal(filteredSearch.length, 1);
});

test('filterPendentes respects ITIN_MAT vs NAO_ITIN and excludes resolved entries', () => {
  const resolved: Record<string, ResolvedPendente> = {
    [toDocId('2011281_Arte')]: {
      pendId: '2011281_Arte',
      roomId: COUNCIL_ROOM_ID,
      ef: 4.0,
      mf: 5.4,
      updatedByUid: 'uid1',
      updatedByName: 'Prof. Ana',
    },
  };

  const remainingAll = filterPendentes(samplePendentes, resolved, 'ALL', 'ALL', '');
  assert.equal(remainingAll.length, 1);
  assert.equal(remainingAll[0].disciplina, 'Matemática');

  const remainingNaoItin = filterPendentes(samplePendentes, resolved, 'ALL', 'NAO_ITIN', '');
  assert.equal(remainingNaoItin.length, 0);

  const remainingItin = filterPendentes(samplePendentes, resolved, 'ALL', 'ITIN_MAT', '');
  assert.equal(remainingItin.length, 1);
  assert.equal(getInitials('JOÃO LUCAS SILVA BRAGA'), 'JB');
});
