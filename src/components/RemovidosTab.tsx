import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { RemovedSummary } from '../types/council';
import { fmt } from '../utils/grades';
import { StudentAvatar } from './StudentAvatar';

interface RemovidosTabProps {
  removed: RemovedSummary;
  onRestoreStudent: (matricula: string) => void;
  onRestoreItem: (recordId: string) => void;
  onRestoreAll: () => void;
  onZoomPhoto: (info: { matricula: string; nome: string; turma: string; src: string }) => void;
}

export const RemovidosTab: React.FC<RemovidosTabProps> = ({
  removed,
  onRestoreStudent,
  onRestoreItem,
  onRestoreAll,
  onZoomPhoto,
}) => {
  const totalRemoved = removed.remStuList.length + removed.remItemList.length;

  return (
    <div className="space-y-4">
      <div className="bg-[#F8FBF9] border border-[#CFE2D7] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#3D5247] leading-relaxed">
          <strong className="text-[#16261E]">Histórico de Remoções do Conselho:</strong> Estudantes ou disciplinas retirados da relação durante o Conselho ficam guardados aqui e podem ser restaurados com 1 clique.
        </p>
        {totalRemoved > 0 && (
          <button
            type="button"
            onClick={onRestoreAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B8D9C6] bg-[#ECF5F0] hover:bg-[#1B6B42] text-[#124C2F] hover:text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar Todos
          </button>
        )}
      </div>

      {totalRemoved === 0 ? (
        <div className="bg-white border border-[#DCE6DF] rounded-xl p-10 text-center text-sm text-[#546B5E]">
          Nenhum estudante ou disciplina foi removido do Conselho até o momento.
        </div>
      ) : (
        <>
          {removed.remStuList.length > 0 && (
            <div className="bg-white border border-[#DCE6DF] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
                    <th className="py-2.5 px-3">Turma</th>
                    <th className="py-2.5 px-3">Estudante Removido</th>
                    <th className="py-2.5 px-2 text-right">Disciplinas</th>
                    <th className="py-2.5 px-3">Motivo</th>
                    <th className="py-2.5 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0]">
                  {removed.remStuList.map((s) => (
                    <tr key={s.matricula} className="hover:bg-[#F7FBF9]">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                            s.turma.startsWith('301')
                              ? 'bg-[#ECF5F0] text-[#124C2F]'
                              : 'bg-[#FFF1EB] text-[#C84819]'
                          }`}
                        >
                          {s.turma}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <StudentAvatar
                            matricula={s.matricula}
                            nome={s.nome}
                            turma={s.turma}
                            size="sm"
                            onZoom={onZoomPhoto}
                          />
                          <span className="font-bold text-[#16261E]">{s.nome}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-bold">
                        {s.count}
                      </td>
                      <td className="py-2.5 px-3 text-[#546B5E]">
                        {s.reason}
                        {s.updatedByName && (
                          <span className="block text-[10px] text-[#7A8F83]">
                            por {s.updatedByName}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRestoreStudent(s.matricula)}
                          aria-label={`Restaurar estudante ${s.nome} para o Conselho`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#ECF5F0] hover:bg-[#1B6B42] text-[#124C2F] hover:text-white border border-[#B8D9C6] font-bold text-xs transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restaurar Aluno
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {removed.remItemList.length > 0 && (
            <div className="bg-white border border-[#DCE6DF] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
                    <th className="py-2.5 px-3">Turma</th>
                    <th className="py-2.5 px-3">Estudante</th>
                    <th className="py-2.5 px-3">Disciplina Removida</th>
                    <th className="py-2.5 px-2 text-right">Méd. Parcial</th>
                    <th className="py-2.5 px-2 text-right">Nota EF</th>
                    <th className="py-2.5 px-2 text-right">Média Final</th>
                    <th className="py-2.5 px-3">Motivo</th>
                    <th className="py-2.5 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F0]">
                  {removed.remItemList.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F7FBF9]">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                            r.turma.startsWith('301')
                              ? 'bg-[#ECF5F0] text-[#124C2F]'
                              : 'bg-[#FFF1EB] text-[#C84819]'
                          }`}
                        >
                          {r.turma}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#16261E]">{r.nome}</td>
                      <td className="py-2.5 px-3 font-medium text-[#16261E]">{r.disciplina}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{fmt(r.mp)}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums">{fmt(r.ef)}</td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-extrabold text-[#166534]">
                        {fmt(r.mf)}
                      </td>
                      <td className="py-2.5 px-3 text-[#546B5E]">
                        {r.reason}
                        {r.updatedByName && (
                          <span className="block text-[10px] text-[#7A8F83]">
                            por {r.updatedByName}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRestoreItem(r.id)}
                          aria-label={`Restaurar ${r.disciplina} de ${r.nome}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#ECF5F0] hover:bg-[#1B6B42] text-[#124C2F] hover:text-white border border-[#B8D9C6] font-bold text-xs transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restaurar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
