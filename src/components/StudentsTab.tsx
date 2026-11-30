import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Pencil, Trash2, AlertCircle } from 'lucide-react';
import type { DecisionStatus, MergedConselhoRecord, SortOption } from '../types/council';
import { calcNovaNotaEF, fmt, getFaixa } from '../utils/grades';
import { StudentAvatar } from './StudentAvatar';

interface StudentsTabProps {
  records: MergedConselhoRecord[];
  sort: SortOption;
  collapsedMap: Record<string, boolean>;
  onToggleCollapse: (key: string) => void;
  onSaveDecision: (recordId: string, status: DecisionStatus, obs: string) => void;
  onEditGrade: (record: MergedConselhoRecord) => void;
  onRemoveItem: (record: MergedConselhoRecord) => void;
  onEditStudent: (record: MergedConselhoRecord) => void;
  onRemoveStudent: (record: MergedConselhoRecord) => void;
  onZoomPhoto: (info: { matricula: string; nome: string; turma: string; src: string }) => void;
}

interface ObsCellProps {
  recordId: string;
  studentName: string;
  disciplina: string;
  status: DecisionStatus;
  initialObs: string;
  updatedByName?: string;
  onCommit: (recordId: string, status: DecisionStatus, obs: string) => void;
}

const ObsInputCell: React.FC<ObsCellProps> = ({
  recordId,
  studentName,
  disciplina,
  status,
  initialObs,
  updatedByName,
  onCommit,
}) => {
  const [val, setVal] = useState(initialObs);
  const latestRef = React.useRef({ val: initialObs, initialObs, recordId, status, onCommit });
  latestRef.current = { val, initialObs, recordId, status, onCommit };
  const debounceRef = React.useRef<number | null>(null);

  useEffect(() => {
    setVal(initialObs);
  }, [initialObs]);

  const flushCommit = React.useCallback(() => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const cur = latestRef.current;
    if (cur.val.trim() !== cur.initialObs.trim()) {
      cur.onCommit(cur.recordId, cur.status, cur.val);
    }
  }, []);

  useEffect(() => {
    return () => {
      flushCommit();
    };
  }, [flushCommit]);

  const handleChange = (nextVal: string) => {
    setVal(nextVal);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      const cur = latestRef.current;
      if (cur.val.trim() !== cur.initialObs.trim()) {
        cur.onCommit(cur.recordId, cur.status, cur.val);
      }
    }, 700);
  };

  return (
    <div className="min-w-[175px]">
      <input
        type="text"
        maxLength={500}
        aria-label={`Observação de Ata para ${disciplina} de ${studentName}`}
        placeholder="Observação Ata..."
        value={val}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={flushCommit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="w-full px-2.5 py-1 rounded-md border border-[#D4E0D8] bg-white text-xs text-[#16261E] placeholder:text-[#94A89D] focus:outline-none focus:border-[#1B6B42]"
      />
      {updatedByName && (
        <div className="text-[10px] text-[#6B8074] mt-0.5 truncate" title={`Última edição por ${updatedByName}`}>
          Editado por {updatedByName}
        </div>
      )}
    </div>
  );
};

function getFaixaBadge(mf: number) {
  const f = getFaixa(mf);
  if (f === 'aprovado') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#166534]">
        Aprovado (≥ 5,0)
      </span>
    );
  }
  if (f === 'limitrofe') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#FEF3C7] text-[#92400E]">
        Limítrofe ({fmt(mf)})
      </span>
    );
  }
  if (f === 'atencao') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#FFEDD5] text-[#9A3412]">
        Atenção ({fmt(mf)})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#FEE2E2] text-[#991B1B]">
      Crítico ({fmt(mf)})
    </span>
  );
}

function getMfChipClass(mf: number): string {
  if (mf >= 5.0) return 'bg-[#DCFCE7] text-[#166534]';
  if (mf >= 4.5) return 'bg-[#FEF3C7] text-[#92400E]';
  if (mf >= 4.0) return 'bg-[#FFEDD5] text-[#9A3412]';
  return 'bg-[#FEE2E2] text-[#991B1B]';
}

function getDecisionSelectClass(status: DecisionStatus): string {
  if (status === 'aprovado') return 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]';
  if (status === 'retido') return 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]';
  return 'bg-white text-[#334155] border-[#CBD5E1]';
}

export const StudentsTab: React.FC<StudentsTabProps> = ({
  records,
  sort,
  collapsedMap,
  onToggleCollapse,
  onSaveDecision,
  onEditGrade,
  onRemoveItem,
  onEditStudent,
  onRemoveStudent,
  onZoomPhoto,
}) => {
  if (!records.length) {
    return (
      <div className="bg-white border border-[#DCE6DF] rounded-xl p-10 text-center text-sm text-[#546B5E]">
        Nenhum estudante encontrado com os filtros selecionados.
      </div>
    );
  }

  const map = new Map<
    number,
    {
      matricula: number;
      nome: string;
      turma: string;
      num: number;
      pv: string;
      nota_geral: string;
      pend_outras: Set<string>;
      items: MergedConselhoRecord[];
    }
  >();

  for (const r of records) {
    let group = map.get(r.matricula);
    if (!group) {
      group = {
        matricula: r.matricula,
        nome: r.nome,
        turma: r.turma,
        num: r.num,
        pv: r.pv,
        nota_geral: r.nota_geral,
        pend_outras: new Set<string>(),
        items: [],
      };
      map.set(r.matricula, group);
    }
    group.items.push(r);
    if (r.pend_outras) {
      r.pend_outras.forEach((p) => group!.pend_outras.add(p));
    }
  }

  const students = Array.from(map.values()).map((s) => {
    const sortedItems = [...s.items].sort((a, b) => b.mf - a.mf);
    const minMf = Math.min(...sortedItems.map((i) => i.mf));
    const maxMf = Math.max(...sortedItems.map((i) => i.mf));
    const hasLowPres = sortedItems.some((i) => i.pres !== null && i.pres < 75);
    return { ...s, items: sortedItems, minMf, maxMf, hasLowPres };
  });

  students.sort((a, b) => {
    if (sort === 'qtd_asc') {
      return a.items.length - b.items.length || b.minMf - a.minMf || a.nome.localeCompare(b.nome);
    }
    if (sort === 'qtd_desc') {
      return b.items.length - a.items.length || a.minMf - b.minMf || a.nome.localeCompare(b.nome);
    }
    if (sort === 'mf_asc') {
      return a.minMf - b.minMf || b.items.length - a.items.length || a.nome.localeCompare(b.nome);
    }
    if (sort === 'mf_desc') {
      return b.maxMf - a.maxMf || a.items.length - b.items.length || a.nome.localeCompare(b.nome);
    }
    if (sort === 'nome_desc') {
      return b.nome.localeCompare(a.nome);
    }
    return a.nome.localeCompare(b.nome);
  });

  return (
    <div className="space-y-3" data-testid="students-list">
      {students.map((s) => {
        const cardKey = `stu_${s.matricula}`;
        const isCollapsed = Boolean(collapsedMap[cardKey]);
        const is301 = s.turma.startsWith('301');
        const firstRec = s.items[0];
        const pendArray = Array.from(s.pend_outras);

        return (
          <article
            key={s.matricula}
            className="bg-white border border-[#DCE6DF] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(18,76,47,0.03)]"
          >
            <div className="px-4 py-3 bg-[#FAFDFB] border-b border-[#E6EFE9] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  aria-label={`${isCollapsed ? 'Expandir' : 'Recolher'} disciplinas de ${s.nome}`}
                  onClick={() => onToggleCollapse(cardKey)}
                  className="p-1 rounded-md text-[#546B5E] hover:bg-[#ECF5F0] hover:text-[#124C2F] transition-colors cursor-pointer shrink-0"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                <StudentAvatar
                  matricula={s.matricula}
                  nome={s.nome}
                  turma={s.turma}
                  size="lg"
                  onZoom={onZoomPhoto}
                />

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                        is301
                          ? 'bg-[#ECF5F0] text-[#124C2F] border border-[#C6E1D2]'
                          : 'bg-[#FFF1EB] text-[#C84819] border border-[#FBCBB8]'
                      }`}
                    >
                      {s.turma}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCollapse(cardKey)}
                      className="text-left text-sm font-extrabold text-[#16261E] hover:text-[#1B6B42] transition-colors cursor-pointer truncate"
                    >
                      {s.nome}
                    </button>
                  </div>
                  <div className="text-xs text-[#546B5E] tabular-nums mt-0.5">
                    Nº {s.num} • Mat. {s.matricula} • PV:{' '}
                    <strong className="text-[#16261E]">{s.pv}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {s.hasLowPres && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-[#FEE2E2] text-[#991B1B]">
                    <AlertCircle className="w-3 h-3" />
                    Freq. &lt; 75%
                  </span>
                )}
                {pendArray.length > 0 && (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F1F5F9] text-[#475569]"
                    title={`Sem nota de EF lançada em: ${pendArray.join(', ')}`}
                  >
                    + {pendArray.length} pend. EF
                  </span>
                )}
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                    s.items.length >= 4
                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                      : s.items.length >= 2
                        ? 'bg-[#FFEDD5] text-[#9A3412]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  {s.items.length} {s.items.length === 1 ? 'disciplina' : 'disciplinas'}
                </span>
                {getFaixaBadge(s.minMf)}

                <button
                  type="button"
                  onClick={() => onEditStudent(firstRec)}
                  aria-label={`Editar informações do aluno ${s.nome}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D4E0D8] bg-white hover:bg-[#ECF5F0] text-xs font-semibold text-[#124C2F] transition-colors cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  Aluno
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveStudent(firstRec)}
                  aria-label={`Retirar estudante ${s.nome} do Conselho`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-xs font-semibold text-[#B91C1C] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Tirar
                </button>
              </div>
            </div>

            {s.nota_geral && (
              <div className="px-4 py-2 bg-[#FFF8F4] border-b border-[#F5E0D6] text-xs text-[#7C2D12]">
                <strong className="font-bold">Obs. do Estudante:</strong> {s.nota_geral}
              </div>
            )}

            {!isCollapsed && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
                      <th className="py-2.5 px-3">Disciplina</th>
                      <th className="py-2.5 px-2 text-right">1º Sem</th>
                      <th className="py-2.5 px-2 text-right">2º Sem</th>
                      <th className="py-2.5 px-2 text-right">Méd. Parcial</th>
                      <th className="py-2.5 px-2 text-right">Nota EF</th>
                      <th
                        className="py-2.5 px-2 text-right"
                        title="Nota necessária no Exame Final para atingir MF = 5,0"
                      >
                        Precisava EF
                      </th>
                      <th className="py-2.5 px-2 text-right">Média Final</th>
                      <th className="py-2.5 px-2 text-right">Déficit</th>
                      <th className="py-2.5 px-2 text-right">Presença</th>
                      <th className="py-2.5 px-3">Decisão Conselho</th>
                      <th className="py-2.5 px-3">Obs. / Ata</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F0]">
                    {s.items.map((item) => {
                      const novaEf = calcNovaNotaEF(item.mp);
                      const isLowPres = item.pres !== null && item.pres < 75;
                      return (
                        <tr key={item.id} className="hover:bg-[#F7FBF9] transition-colors">
                          <td className="py-2.5 px-3 font-bold text-[#16261E] whitespace-nowrap">
                            {item.disciplina}
                            {item.hasGradeEdit && (
                              <span
                                className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-[#ECF5F0] text-[#1B6B42] text-[10px] font-bold"
                                title="Nota ajustada ao vivo"
                              >
                                editada
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#334155]">
                            {fmt(item.s1)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#334155]">
                            {fmt(item.s2)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#991B1B]">
                            {fmt(item.mp)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#16261E] font-semibold">
                            {fmt(item.ef)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {item.status === 'aprovado' ? (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#166534]"
                                title="Nota para lançar no GvCollege visando MF = 5,0"
                              >
                                → {fmt(novaEf)} (MF 5,0)
                              </span>
                            ) : (
                              <span className="text-[#546B5E]">{fmt(novaEf)}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-extrabold ${getMfChipClass(item.mf)}`}
                            >
                              {fmt(item.mf)}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold text-[#991B1B]">
                            -{fmt(item.gap)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            {isLowPres ? (
                              <span className="inline-block px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] font-bold text-[11px]">
                                {item.pres!.toFixed(1).replace('.', ',')}%
                              </span>
                            ) : item.pres !== null ? (
                              <span className="text-[#546B5E]">
                                {item.pres.toFixed(1).replace('.', ',')}%
                              </span>
                            ) : (
                              <span className="text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Decisão do Conselho para ${item.disciplina} de ${item.nome}`}
                              value={item.status}
                              onChange={(e) =>
                                onSaveDecision(item.id, e.target.value as DecisionStatus, item.obs)
                              }
                              className={`px-2 py-1 rounded-md border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#1B6B42]/30 cursor-pointer ${getDecisionSelectClass(item.status)}`}
                            >
                              <option value="pendente">Pendente</option>
                              <option value="aprovado">Aprovado (MF 5,0)</option>
                              <option value="retido">Retido</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-3">
                            <ObsInputCell
                              recordId={item.id}
                              studentName={item.nome}
                              disciplina={item.disciplina}
                              status={item.status}
                              initialObs={item.obs}
                              updatedByName={item.updatedByName}
                              onCommit={onSaveDecision}
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditGrade(item)}
                                title={`Editar notas de ${item.disciplina}`}
                                aria-label={`Editar notas de ${item.disciplina} — ${item.nome}`}
                                className="p-1.5 rounded-md border border-[#D4E0D8] bg-white hover:bg-[#ECF5F0] text-[#124C2F] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(item)}
                                title={`Tirar ${item.disciplina} da relação`}
                                aria-label={`Retirar ${item.disciplina} de ${item.nome} do Conselho`}
                                className="p-1.5 rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
