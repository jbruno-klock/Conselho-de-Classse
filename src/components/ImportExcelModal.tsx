import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type {
  MergedConselhoRecord,
  PendenteRecord,
  ResolvedPendente,
} from '../types/council';
import {
  analyzeImportRows,
  downloadImportTemplate,
  FIELD_LABELS,
  parseSpreadsheetBuffer,
  type ColumnMapping,
  type ImportCandidate,
  type ImportFieldKey,
  type ImportMode,
  type ParsedWorkbook,
} from '../utils/excelImport';
import { fmt } from '../utils/grades';

interface ImportExcelModalProps {
  open: boolean;
  allMergedRecords: MergedConselhoRecord[];
  basePendentes: PendenteRecord[];
  resolvedPendentes: Record<string, ResolvedPendente>;
  onClose: () => void;
  onApplyImport: (items: ImportCandidate[]) => Promise<{ updated: number; added: number; resolved: number }>;
}

const MAPPABLE_FIELDS: ImportFieldKey[] = [
  'nome',
  'disciplina',
  'matricula',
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

export const ImportExcelModal: React.FC<ImportExcelModalProps> = ({
  open,
  allMergedRecords,
  basePendentes,
  resolvedPendentes,
  onClose,
  onApplyImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [showColumnMapper, setShowColumnMapper] = useState(false);

  const [mode, setMode] = useState<ImportMode>('both');
  const [autoRemovePassed, setAutoRemovePassed] = useState(true);
  const [includePassedNew, setIncludePassedNew] = useState(false);
  const [deselectedKeys, setDeselectedKeys] = useState<Set<string>>(new Set());
  const [showSkipped, setShowSkipped] = useState(false);

  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  const currentSheet = workbook?.sheets[selectedSheetIdx] ?? null;

  const analysis = useMemo(() => {
    if (!currentSheet) return null;
    return analyzeImportRows(
      currentSheet,
      mapping,
      allMergedRecords,
      basePendentes,
      resolvedPendentes,
      { mode, autoRemovePassed, includePassedNew }
    );
  }, [
    currentSheet,
    mapping,
    allMergedRecords,
    basePendentes,
    resolvedPendentes,
    mode,
    autoRemovePassed,
    includePassedNew,
  ]);

  const actionableItems = useMemo(() => {
    if (!analysis) return [];
    return analysis.candidates.filter(
      (c) =>
        (c.action === 'update' || c.action === 'resolve_pendente' || c.action === 'add_new') &&
        !deselectedKeys.has(c.rowKey)
    );
  }, [analysis, deselectedKeys]);

  const visibleRows = useMemo(() => {
    if (!analysis) return [];
    if (showSkipped) return analysis.candidates;
    return analysis.candidates.filter(
      (c) =>
        c.action === 'update' ||
        c.action === 'resolve_pendente' ||
        c.action === 'add_new' ||
        c.action === 'invalid'
    );
  }, [analysis, showSkipped]);

  if (!open) return null;

  const resetModalState = () => {
    setWorkbook(null);
    setSelectedSheetIdx(0);
    setMapping({});
    setShowColumnMapper(false);
    setDeselectedKeys(new Set());
    setParseError(null);
    setShowSkipped(false);
  };

  const handleClose = () => {
    if (isApplying) return;
    resetModalState();
    onClose();
  };

  const processFile = async (file: File) => {
    setParseError(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseSpreadsheetBuffer(buf, file.name);
      if (!parsed.sheets.length || !parsed.sheets[0].rows.length) {
        setParseError('A planilha enviada está vazia ou não possui linhas de dados.');
        return;
      }
      setWorkbook(parsed);
      setSelectedSheetIdx(0);
      setMapping(parsed.sheets[0].autoMapping);
      setDeselectedKeys(new Set());
      const hasCoreCols =
        (parsed.sheets[0].autoMapping.nome !== undefined ||
          parsed.sheets[0].autoMapping.matricula !== undefined) &&
        parsed.sheets[0].autoMapping.disciplina !== undefined;
      setShowColumnMapper(!hasCoreCols);
    } catch {
      setParseError(
        'Não foi possível ler este arquivo. Envie uma planilha Excel (.xlsx, .xls) ou CSV válida.'
      );
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    e.target.value = '';
  };

  const handleSelectSheet = (idx: number) => {
    if (!workbook) return;
    setSelectedSheetIdx(idx);
    setMapping(workbook.sheets[idx].autoMapping);
    setDeselectedKeys(new Set());
  };

  const toggleRowSelection = (rowKey: string) => {
    setDeselectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (!actionableItems.length || isApplying) return;
    setParseError(null);
    setIsApplying(true);
    try {
      await onApplyImport(actionableItems);
      resetModalState();
      onClose();
    } catch {
      setParseError(
        'Não foi possível salvar a importação na nuvem. Verifique sua conexão ou permissões e tente novamente.'
      );
    } finally {
      setIsApplying(false);
    }
  };

  const getActionBadge = (c: ImportCandidate) => {
    if (c.action === 'update') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-bold bg-[#DBEAFE] text-[#1E40AF] whitespace-nowrap">
          Atualizar
        </span>
      );
    }
    if (c.action === 'resolve_pendente') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-bold bg-[#FFEDD5] text-[#9A3412] whitespace-nowrap">
          Resolver EF
        </span>
      );
    }
    if (c.action === 'add_new') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#166534] whitespace-nowrap">
          Novo Caso
        </span>
      );
    }
    if (c.action === 'invalid') {
      return (
        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-bold bg-[#FEE2E2] text-[#991B1B] whitespace-nowrap">
          Incompleto
        </span>
      );
    }
    return (
      <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F1F5F9] text-[#64748B] whitespace-nowrap">
        Ignorado
      </span>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-excel-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-xl border border-[#DCE6DF] border-t-4 border-t-[#1B6B42] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2ECE6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#1B6B42]" />
            <div>
              <h2 id="import-excel-title" className="text-base font-extrabold text-[#124C2F]">
                Subir Planilha de Notas (Excel / CSV)
              </h2>
              <p className="text-xs text-[#546B5E]">
                Inclua novos registros no Conselho, atualize notas de Exame Final ou resolva pendências em lote.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar modal de importação de notas"
            className="p-1.5 rounded-lg text-[#546B5E] hover:bg-[#F4F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {parseError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] px-3.5 py-2.5 text-xs font-semibold"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Upload Dropzone */}
          {!workbook ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void processFile(file);
                }}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                  isDragging
                    ? 'border-[#E85A26] bg-[#FFF8F4]'
                    : 'border-[#B8D9C6] bg-[#F8FBF9] hover:border-[#1B6B42]'
                }`}
              >
                <Upload className="w-8 h-8 text-[#1B6B42] mx-auto mb-3" />
                <p className="text-sm font-extrabold text-[#16261E] mb-1">
                  Arraste sua planilha Excel aqui ou selecione o arquivo
                </p>
                <p className="text-xs text-[#546B5E] mb-4">
                  Aceita relatórios <strong>.xlsx</strong>, <strong>.xls</strong> (GvCollege) e <strong>.csv</strong> — detecta automaticamente as colunas de Estudante, Disciplina, MP e Nota EF.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E85A26] hover:bg-[#C84819] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Selecionar Planilha (.xlsx / .xls / .csv)
                  </button>

                  <button
                    type="button"
                    onClick={() => void downloadImportTemplate()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#ECF5F0] text-[#124C2F] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar Planilha Modelo (.xlsx)
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.ods"
                  aria-label="Selecionar arquivo Excel ou CSV de notas"
                  className="hidden"
                  onChange={handleFileInput}
                />
              </div>

              <div className="rounded-xl bg-[#F4F9F6] border border-[#DCE6DF] p-3.5 text-xs text-[#3D5247] space-y-1.5">
                <div className="font-bold text-[#124C2F]">Como funciona a conciliação automática:</div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <strong>Atualizar existentes:</strong> linhas com mesma <em>Matrícula + Disciplina</em> (ou <em>Nome + Disciplina</em>) atualizam as notas e recalculam automaticamente a Média Final.
                  </li>
                  <li>
                    <strong>Resolver pendências de EF:</strong> alunos sem nota de EF na aba Pendentes que trouxerem nota de EF são resolvidos (e entram no Conselho se MF &lt; 5,0).
                  </li>
                  <li>
                    <strong>Incluir novos casos:</strong> estudantes/disciplinas novos com MF &lt; 5,0 entram direto no Conselho; alunos já aprovados (MF ≥ 5,0) são ignorados automaticamente.
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <>
              {/* File info & mode controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FBF9] border border-[#DCE6DF] rounded-xl px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-[#1B6B42] shrink-0" />
                  <span className="text-xs font-extrabold text-[#16261E] truncate">
                    {workbook.fileName}
                  </span>
                  {workbook.sheets.length > 1 && (
                    <select
                      aria-label="Selecionar aba da planilha"
                      value={selectedSheetIdx}
                      onChange={(e) => handleSelectSheet(Number(e.target.value))}
                      className="ml-1 px-2 py-1 rounded-md border border-[#D4E0D8] bg-white text-xs font-semibold text-[#16261E]"
                    >
                      {workbook.sheets.map((s, i) => (
                        <option key={s.sheetName} value={i}>
                          Aba: {s.sheetName} ({s.rows.length} linhas)
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowColumnMapper((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#D4E0D8] bg-white hover:bg-[#ECF5F0] text-xs font-semibold text-[#124C2F] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Mapear Colunas
                    {showColumnMapper ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={resetModalState}
                    className="px-2.5 py-1 rounded-md border border-[#D4E0D8] bg-white hover:bg-[#FEF2F2] text-xs font-semibold text-[#546B5E] hover:text-[#B91C1C] cursor-pointer"
                  >
                    Trocar Arquivo
                  </button>
                </div>
              </div>

              {/* Optional Column Mapper */}
              {showColumnMapper && currentSheet && (
                <div className="bg-[#FAFDFB] border border-[#DCE6DF] rounded-xl p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-[#124C2F]">
                    Mapeamento de Colunas Detectado (ajuste se a planilha usar outros nomes):
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {MAPPABLE_FIELDS.map((field) => (
                      <div key={field}>
                        <label
                          htmlFor={`map-${field}`}
                          className="block text-[11px] font-bold text-[#546B5E] mb-0.5"
                        >
                          {FIELD_LABELS[field]}
                        </label>
                        <select
                          id={`map-${field}`}
                          value={mapping[field] !== undefined ? String(mapping[field]) : ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMapping((prev) => ({
                              ...prev,
                              [field]: val === '' ? undefined : Number(val),
                            }));
                          }}
                          className="w-full px-2 py-1 rounded-md border border-[#D4E0D8] bg-white text-xs text-[#16261E]"
                        >
                          <option value="">— Não usar —</option>
                          {currentSheet.headers.map((h, idx) => (
                            <option key={`${h}_${idx}`} value={idx}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Import Mode & Options */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE6DF] rounded-xl p-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-[#546B5E] mr-1">Modo:</span>
                  {(
                    [
                      ['both', 'Incluir novas e atualizar'],
                      ['update_only', 'Somente atualizar'],
                      ['add_only', 'Somente incluir novas'],
                    ] as [ImportMode, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMode(val)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        mode === val
                          ? 'bg-[#124C2F] text-white'
                          : 'bg-[#F4F7F5] text-[#3D5247] hover:bg-[#ECF5F0]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#3D5247]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={autoRemovePassed}
                      onChange={(e) => setAutoRemovePassed(e.target.checked)}
                      className="rounded border-[#CBD5E1] accent-[#1B6B42]"
                    />
                    Retirar do Conselho se MF ≥ 5,0
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={includePassedNew}
                      onChange={(e) => setIncludePassedNew(e.target.checked)}
                      className="rounded border-[#CBD5E1] accent-[#1B6B42]"
                    />
                    Incluir novos já com MF ≥ 5,0
                  </label>
                </div>
              </div>

              {/* Summary Strip */}
              {analysis && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-[#1E40AF]">Atualizações</div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-[#1E3A8A]">
                      {analysis.counts.update}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#FFF7ED] border border-[#FED7AA] px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-[#9A3412]">Pendências EF</div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-[#7C2D12]">
                      {analysis.counts.resolve_pendente}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-[#166534]">Novos Casos</div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-[#14532D]">
                      {analysis.counts.add_new}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-[#64748B]">Ignorados</div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-[#475569]">
                        {analysis.counts.skip_passed +
                          analysis.counts.skip_unchanged +
                          analysis.counts.skip_mode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSkipped((v) => !v)}
                      className="text-[11px] font-bold text-[#1B6B42] hover:underline cursor-pointer"
                    >
                      {showSkipped ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                </div>
              )}

              {/* Preview Table */}
              {visibleRows.length === 0 ? (
                <div className="rounded-xl border border-[#DCE6DF] bg-[#FAFDFB] p-6 text-center text-xs text-[#546B5E]">
                  Nenhuma alteração ou novo registro pendente de aplicação com os filtros atuais.
                </div>
              ) : (
                <div className="border border-[#DCE6DF] rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase text-[#546B5E]">
                      <tr>
                        <th className="py-2 px-2.5 w-8 text-center">Sel</th>
                        <th className="py-2 px-2.5">Ação</th>
                        <th className="py-2 px-2.5">Estudante</th>
                        <th className="py-2 px-2.5">Disciplina</th>
                        <th className="py-2 px-2.5 text-right">MP</th>
                        <th className="py-2 px-2.5 text-right">Nota EF</th>
                        <th className="py-2 px-2.5 text-right">Média Final</th>
                        <th className="py-2 px-2.5">Detalhes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3F0]">
                      {visibleRows.map((c) => {
                        const isActionable =
                          c.action === 'update' ||
                          c.action === 'resolve_pendente' ||
                          c.action === 'add_new';
                        const isSelected = isActionable && !deselectedKeys.has(c.rowKey);

                        return (
                          <tr
                            key={c.rowKey}
                            className={isActionable ? 'bg-white hover:bg-[#F7FBF9]' : 'bg-[#FAFAFA] text-[#64748B]'}
                          >
                            <td className="py-2 px-2.5 text-center">
                              {isActionable ? (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  aria-label={`Selecionar linha ${c.rowNumber}: ${c.nome} - ${c.disciplina}`}
                                  onChange={() => toggleRowSelection(c.rowKey)}
                                  className="rounded accent-[#1B6B42] cursor-pointer"
                                />
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2 px-2.5">{getActionBadge(c)}</td>
                            <td className="py-2 px-2.5 font-bold text-[#16261E] max-w-[190px] truncate">
                              {c.nome}
                              <span className="block text-[10px] font-normal text-[#6B8074]">
                                {c.turma} • Mat. {c.matricula || '—'}
                              </span>
                            </td>
                            <td className="py-2 px-2.5 font-medium whitespace-nowrap">
                              {c.disciplina}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {c.prevMp !== undefined && c.prevMp !== c.mp ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="line-through text-[#94A3B8]">{fmt(c.prevMp)}</span>
                                  <ArrowRight className="w-3 h-3 text-[#64748B]" />
                                  <strong className="text-[#124C2F]">{fmt(c.mp)}</strong>
                                </span>
                              ) : (
                                fmt(c.mp)
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {c.prevEf !== undefined && c.prevEf !== c.ef ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="line-through text-[#94A3B8]">{fmt(c.prevEf)}</span>
                                  <ArrowRight className="w-3 h-3 text-[#64748B]" />
                                  <strong className="text-[#1E40AF]">{fmt(c.ef)}</strong>
                                </span>
                              ) : (
                                fmt(c.ef)
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {c.prevMf !== undefined && c.prevMf !== c.mf ? (
                                <span className="inline-flex items-center gap-1">
                                  <span className="line-through text-[#94A3B8]">{fmt(c.prevMf)}</span>
                                  <ArrowRight className="w-3 h-3 text-[#64748B]" />
                                  <strong className={c.mf >= 5.0 ? 'text-[#166534]' : 'text-[#991B1B]'}>
                                    {fmt(c.mf)}
                                  </strong>
                                </span>
                              ) : (
                                <strong className={c.mf >= 5.0 ? 'text-[#166534]' : 'text-[#991B1B]'}>
                                  {fmt(c.mf)}
                                </strong>
                              )}
                            </td>
                            <td className="py-2 px-2.5 text-[11px] text-[#546B5E] max-w-[210px]">
                              {c.reason}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F8FBF9] border-t border-[#E2ECE6] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-[#546B5E]">
            {workbook
              ? `${actionableItems.length} ${actionableItems.length === 1 ? 'registro selecionado' : 'registros selecionados'} para aplicação imediata`
              : 'Suporte a .xlsx, .xls (GvCollege) e .csv'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isApplying}
              className="px-3.5 py-2 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#334155] cursor-pointer"
            >
              Cancelar
            </button>
            {workbook && (
              <button
                type="button"
                disabled={actionableItems.length === 0 || isApplying}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E85A26] hover:bg-[#C84819] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isApplying
                  ? 'Sincronizando...'
                  : `Confirmar Importação (${actionableItems.length})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
