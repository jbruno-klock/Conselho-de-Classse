import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import type { DecisionStatus, MergedConselhoRecord } from '../types/council';
import { calcNovaNotaEF, fmt, shortDiscName } from '../utils/grades';
import { StudentAvatar } from './StudentAvatar';

interface DisciplinesTabProps {
  records: MergedConselhoRecord[];
  collapsedMap: Record<string, boolean>;
  onToggleCollapse: (key: string) => void;
  onSaveDecision: (recordId: string, status: DecisionStatus, obs: string) => void;
  onEditGrade: (record: MergedConselhoRecord) => void;
  onRemoveItem: (record: MergedConselhoRecord) => void;
  onZoomPhoto: (info: { matricula: string; nome: string; turma: string; src: string }) => void;
}

export const DisciplinesTab: React.FC<DisciplinesTabProps> = ({
  records,
  collapsedMap,
  onToggleCollapse,
  onSaveDecision,
  onEditGrade,
  onRemoveItem,
  onZoomPhoto,
}) => {
  const map = new Map<string, MergedConselhoRecord[]>();
  for (const r of records) {
    const arr = map.get(r.disciplina) || [];
    arr.push(r);
    map.set(r.disciplina, arr);
  }
  const discs = Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);

  const barData = discs.map(([discName, items]) => ({
    name: shortDiscName(discName),
    fullName: discName,
    '301 - FLN': items.filter((x) => x.turma === '301 - FLN').length,
    '302 - FLN': items.filter((x) => x.turma === '302 - FLN').length,
  }));

  const lim = records.filter((r) => r.mf >= 4.5 && r.mf < 5.0).length;
  const ate = records.filter((r) => r.mf >= 4.0 && r.mf < 4.5).length;
  const cri = records.filter((r) => r.mf < 4.0).length;

  const pieData = [
    { name: 'Limítrofe (4,5 a 4,9)', value: lim, color: '#5CB37D' },
    { name: 'Atenção (4,0 a 4,4)', value: ate, color: '#E85A26' },
    { name: 'Crítico (< 4,0)', value: cri, color: '#991B1B' },
  ].filter((d) => d.value > 0);

  if (!discs.length) {
    return (
      <div className="bg-white border border-[#DCE6DF] rounded-xl p-10 text-center text-sm text-[#546B5E]">
        Nenhuma disciplina encontrada com os filtros selecionados.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-[#DCE6DF] rounded-xl p-4">
          <h3 className="text-sm font-extrabold text-[#124C2F] mb-3">
            Ocorrências abaixo de 5,0 por Disciplina (301 vs 302)
          </h3>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EEE8" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#546B5E' }} />
                <Tooltip
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullName || ''
                  }
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #DCE6DF',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="301 - FLN"
                  stackId="a"
                  fill="#1B6B42"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="302 - FLN"
                  stackId="a"
                  fill="#E85A26"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DCE6DF] rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-extrabold text-[#124C2F]">
              Distribuição por Proximidade da Média 5,0
            </h3>
            <span className="text-xs font-mono tabular-nums font-bold text-[#546B5E]">
              {records.length} ocorrências
            </span>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={54}
                  outerRadius={88}
                  paddingAngle={2}
                  isAnimationActive={false}
                  label={({ value }) => `${value}`}
                  labelLine={false}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #DCE6DF',
                    fontSize: '12px',
                  }}
                />
                <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {discs.map(([discName, items]) => {
          const cardKey = `disc_${discName}`;
          const isCollapsed = Boolean(collapsedMap[cardKey]);
          const n301 = items.filter((i) => i.turma === '301 - FLN').length;
          const n302 = items.filter((i) => i.turma === '302 - FLN').length;
          const nLim = items.filter((i) => i.mf >= 4.5).length;
          const avgMf = items.reduce((acc, cur) => acc + cur.mf, 0) / items.length;
          const sortedItems = [...items].sort((a, b) => b.mf - a.mf);

          return (
            <article
              key={discName}
              className="bg-white border border-[#DCE6DF] rounded-xl overflow-hidden"
            >
              <div className="px-4 py-3 bg-[#FAFDFB] border-b border-[#E6EFE9] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => onToggleCollapse(cardKey)}
                  className="inline-flex items-center gap-2 text-sm font-extrabold text-[#124C2F] hover:text-[#1B6B42] cursor-pointer"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-[#546B5E]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#546B5E]" />
                  )}
                  <span>{discName}</span>
                </button>

                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="px-2 py-0.5 rounded bg-[#ECF5F0] text-[#124C2F] font-bold">
                    {items.length} {items.length === 1 ? 'aluno' : 'alunos'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569] font-semibold tabular-nums">
                    301: {n301} • 302: {n302}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-semibold tabular-nums">
                    Limítrofes: {nLim}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#334155] font-mono tabular-nums font-semibold">
                    MF média: {fmt(avgMf)}
                  </span>
                </div>
              </div>

              {!isCollapsed && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
                        <th className="py-2.5 px-3">Turma</th>
                        <th className="py-2.5 px-3">Estudante</th>
                        <th className="py-2.5 px-2 text-right">Méd. Parcial</th>
                        <th className="py-2.5 px-2 text-right">Nota EF</th>
                        <th className="py-2.5 px-2 text-right">Precisava EF</th>
                        <th className="py-2.5 px-2 text-right">Média Final</th>
                        <th className="py-2.5 px-2 text-right">Déficit</th>
                        <th className="py-2.5 px-2 text-right">Presença</th>
                        <th className="py-2.5 px-3">Decisão</th>
                        <th className="py-2.5 px-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3F0]">
                      {sortedItems.map((item) => {
                        const novaEf = calcNovaNotaEF(item.mp);
                        const is301 = item.turma.startsWith('301');
                        const mfCls =
                          item.mf >= 5.0
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : item.mf >= 4.5
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : item.mf >= 4.0
                                ? 'bg-[#FFEDD5] text-[#9A3412]'
                                : 'bg-[#FEE2E2] text-[#991B1B]';
                        return (
                          <tr key={item.id} className="hover:bg-[#F7FBF9]">
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                                  is301
                                    ? 'bg-[#ECF5F0] text-[#124C2F]'
                                    : 'bg-[#FFF1EB] text-[#C84819]'
                                }`}
                              >
                                {item.turma}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-2">
                                <StudentAvatar
                                  matricula={item.matricula}
                                  nome={item.nome}
                                  turma={item.turma}
                                  size="sm"
                                  onZoom={onZoomPhoto}
                                />
                                <span className="font-bold text-[#16261E]">{item.nome}</span>
                              </div>
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-[#991B1B]">
                              {fmt(item.mp)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">
                              {fmt(item.ef)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                              {item.status === 'aprovado' ? (
                                <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-bold bg-[#DCFCE7] text-[#166534]">
                                  → {fmt(novaEf)} (MF 5,0)
                                </span>
                              ) : (
                                fmt(novaEf)
                              )}
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">
                              <span className={`inline-block px-2 py-0.5 rounded font-extrabold ${mfCls}`}>
                                {fmt(item.mf)}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-[#991B1B]">
                              -{fmt(item.gap)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">
                              {item.pres !== null && item.pres < 75 ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] font-bold text-[11px]">
                                  {item.pres.toFixed(1).replace('.', ',')}%
                                </span>
                              ) : item.pres !== null ? (
                                `${item.pres.toFixed(1).replace('.', ',')}%`
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <select
                                aria-label={`Decisão em ${discName} para ${item.nome}`}
                                value={item.status}
                                onChange={(e) =>
                                  onSaveDecision(item.id, e.target.value as DecisionStatus, item.obs)
                                }
                                className={`px-2 py-1 rounded-md border text-xs font-bold cursor-pointer ${
                                  item.status === 'aprovado'
                                    ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
                                    : item.status === 'retido'
                                      ? 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
                                      : 'bg-white text-[#334155] border-[#CBD5E1]'
                                }`}
                              >
                                <option value="pendente">Pendente</option>
                                <option value="aprovado">Aprovado (MF 5,0)</option>
                                <option value="retido">Retido</option>
                              </select>
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditGrade(item)}
                                  aria-label={`Editar notas de ${discName} — ${item.nome}`}
                                  className="p-1.5 rounded-md border border-[#D4E0D8] bg-white hover:bg-[#ECF5F0] text-[#124C2F] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemoveItem(item)}
                                  aria-label={`Retirar ${discName} de ${item.nome}`}
                                  className="p-1.5 rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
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
    </div>
  );
};
