import ExcelJS from 'exceljs';
import type { MergedConselhoRecord, SessionBackup } from '../types/council';
import { calcNovaNotaEF, COUNCIL_ROOM_ID, fmtBR, statusLabel } from './grades';

export function exportCouncilCSV(activeRecords: MergedConselhoRecord[]): void {
  const headers = [
    'Turma',
    'Num',
    'Matricula',
    'Estudante',
    'PV',
    'Disciplina',
    '1o Sem',
    '2o Sem',
    'Media Parcial',
    'Nota EF',
    'Nota Nec EF',
    'Media Final',
    'Deficit',
    'Faltas',
    'Presenca %',
    'Decisao Conselho',
    'Nota EF Pos-Conselho',
    'Media Final Pos-Conselho',
    'Obs Ata',
    'Obs Geral Estudante',
  ];

  const rows = [...activeRecords]
    .sort(
      (a, b) =>
        a.turma.localeCompare(b.turma) ||
        a.nome.localeCompare(b.nome) ||
        a.disciplina.localeCompare(b.disciplina)
    )
    .map((r) => {
      const novaEf = calcNovaNotaEF(r.mp);
      const efPos = r.status === 'aprovado' ? novaEf : r.ef;
      const mfPos = r.status === 'aprovado' ? 5.0 : r.mf;
      return [
        r.turma,
        r.num,
        r.matricula,
        r.nome,
        r.pv,
        r.disciplina,
        fmtBR(r.s1),
        fmtBR(r.s2),
        fmtBR(r.mp),
        fmtBR(r.ef),
        fmtBR(novaEf),
        fmtBR(r.mf),
        fmtBR(r.gap),
        r.faltas,
        r.pres !== null ? fmtBR(r.pres) : '',
        statusLabel(r.status),
        fmtBR(efPos),
        fmtBR(mfPos),
        r.obs || '',
        r.nota_geral || '',
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(';');
    });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Ata_Conselho_Final_3Serie_Fleming_2026.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportCouncilExcel(activeRecords: MergedConselhoRecord[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Colégio Fleming FLN';
  wb.created = new Date();

  const ws = wb.addWorksheet('Ata Conselho Final', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  ws.mergeCells('A1:T1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'COLÉGIO FLEMING FLN — ATA DO CONSELHO DE CLASSE FINAL 2026 (3ª SÉRIE)';
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF124C2F' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 30;

  ws.mergeCells('A2:T2');
  const subCell = ws.getCell('A2');
  subCell.value = `Turmas 301 e 302 • Exportado em ${new Date().toLocaleString('pt-BR')} • Regra: Aprovados em Conselho permanecem com MF = 5,0`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF16261E' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECF5F0' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 22;
  ws.getRow(3).height = 8;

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
    'Nota EF Atual',
    'Precisava no EF',
    'Média Final Atual',
    'Déficit',
    'Faltas',
    'Presença (%)',
    'Decisão do Conselho',
    'Nota EF Pós-Conselho',
    'Média Final Pós-Conselho',
    'Observações Ata',
    'Obs. Geral Estudante',
  ];

  const headerRow = ws.getRow(4);
  headerRow.values = headers;
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B6B42' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF124C2F' } },
      bottom: { style: 'medium', color: { argb: 'FFE85A26' } },
      left: { style: 'thin', color: { argb: 'FF2E7D52' } },
      right: { style: 'thin', color: { argb: 'FF2E7D52' } },
    };
  });

  const sorted = [...activeRecords].sort(
    (a, b) =>
      a.turma.localeCompare(b.turma) ||
      a.nome.localeCompare(b.nome) ||
      a.disciplina.localeCompare(b.disciplina)
  );

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFDCE6DF' } },
    bottom: { style: 'thin', color: { argb: 'FFDCE6DF' } },
    left: { style: 'thin', color: { argb: 'FFDCE6DF' } },
    right: { style: 'thin', color: { argb: 'FFDCE6DF' } },
  };

  sorted.forEach((r, idx) => {
    const novaEfNec = calcNovaNotaEF(r.mp);
    const efPos = r.status === 'aprovado' ? novaEfNec : r.ef;
    const mfPos = r.status === 'aprovado' ? 5.0 : r.mf;

    const row = ws.addRow([
      r.turma,
      r.num,
      r.matricula,
      r.nome,
      r.pv,
      r.disciplina,
      r.s1,
      r.s2,
      r.mp,
      r.ef,
      novaEfNec,
      r.mf,
      r.gap,
      r.faltas,
      r.pres,
      statusLabel(r.status),
      efPos,
      mfPos,
      r.obs || '',
      r.nota_geral || '',
    ]);
    row.height = 20;
    const isZebra = idx % 2 === 1;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF16261E' } };
      cell.border = thinBorder;
      if (isZebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F9F6' } };
      }
      if ([1, 2, 3, 5, 14, 16].includes(colNumber)) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if ([7, 8, 9, 10, 11, 12, 13, 15, 17, 18].includes(colNumber)) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.numFmt = '0.0';
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });

    const mpCell = row.getCell(9);
    mpCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };

    const mfCell = row.getCell(12);
    if (r.mf >= 5.0) {
      mfCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      mfCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } };
    } else if (r.mf >= 4.5) {
      mfCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      mfCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
    } else if (r.mf >= 4.0) {
      mfCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEDD5' } };
      mfCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF9A3412' } };
    } else {
      mfCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      mfCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
    }

    if (r.pres !== null && r.pres < 75) {
      const pCell = row.getCell(15);
      pCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      pCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
    }

    const decCell = row.getCell(16);
    const efPosCell = row.getCell(17);
    const mfPosCell = row.getCell(18);
    if (r.status === 'aprovado') {
      [decCell, efPosCell, mfPosCell].forEach((c) => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } };
      });
    } else if (r.status === 'retido') {
      decCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      decCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
    } else {
      decCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
    }
  });

  ws.autoFilter = { from: 'A4', to: `T${4 + sorted.length}` };
  const widths = [12, 6, 12, 38, 6, 18, 9, 9, 13, 14, 15, 15, 10, 8, 13, 21, 18, 19, 28, 28];
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  // Sheet 2: Resumo por Disciplina
  const ws2 = wb.addWorksheet('Resumo por Disciplina', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  ws2.mergeCells('A1:G1');
  const t2 = ws2.getCell('A1');
  t2.value = 'RESUMO CONSOLIDADO POR DISCIPLINA — CONSELHO FINAL 3ª SÉRIE 2026';
  t2.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  t2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF124C2F' } };
  t2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws2.getRow(1).height = 28;
  ws2.getRow(3).height = 8;

  const h2 = ws2.getRow(4);
  h2.values = [
    'Disciplina',
    'Total Conselho',
    '301 - FLN',
    '302 - FLN',
    'Aprovados Conselho',
    'Retidos',
    'Pendentes',
  ];
  h2.height = 26;
  h2.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B6B42' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  const discMap = new Map<string, MergedConselhoRecord[]>();
  activeRecords.forEach((r) => {
    const arr = discMap.get(r.disciplina) || [];
    arr.push(r);
    discMap.set(r.disciplina, arr);
  });

  const discEntries = Array.from(discMap.entries()).sort((a, b) => b[1].length - a[1].length);
  discEntries.forEach(([dName, items], idx) => {
    const n301 = items.filter((x) => x.turma === '301 - FLN').length;
    const n302 = items.filter((x) => x.turma === '302 - FLN').length;
    const nAp = items.filter((x) => x.status === 'aprovado').length;
    const nRe = items.filter((x) => x.status === 'retido').length;
    const nPe = items.length - nAp - nRe;

    const row = ws2.addRow([dName, items.length, n301, n302, nAp, nRe, nPe]);
    row.height = 20;
    row.eachCell((c, ci) => {
      c.font = { name: 'Calibri', size: 10, bold: ci <= 2 };
      c.alignment = { vertical: 'middle', horizontal: ci === 1 ? 'left' : 'center' };
      c.border = thinBorder;
      if (idx % 2 === 1) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F9F6' } };
      }
    });
  });

  const totRow = ws2.addRow([
    'TOTAL GERAL',
    activeRecords.length,
    activeRecords.filter((x) => x.turma === '301 - FLN').length,
    activeRecords.filter((x) => x.turma === '302 - FLN').length,
    activeRecords.filter((x) => x.status === 'aprovado').length,
    activeRecords.filter((x) => x.status === 'retido').length,
    activeRecords.filter((x) => x.status === 'pendente').length,
  ]);
  totRow.height = 24;
  totRow.eachCell((c, ci) => {
    c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF124C2F' } };
    c.alignment = { vertical: 'middle', horizontal: ci === 1 ? 'left' : 'center' };
  });

  [24, 15, 13, 13, 19, 12, 13].forEach((w, i) => {
    ws2.getColumn(i + 1).width = w;
  });

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Ata_Conselho_Final_3Serie_Fleming_2026.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBackupJSON(
  recordOverrides: SessionBackup['recordOverrides'],
  studentOverrides: SessionBackup['studentOverrides'],
  resolvedPendentes: SessionBackup['resolvedPendentes']
): void {
  const payload: SessionBackup = {
    version: 2,
    exportedAt: new Date().toISOString(),
    roomId: COUNCIL_ROOM_ID,
    recordOverrides,
    studentOverrides,
    resolvedPendentes,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup_conselho_fleming_2026_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
