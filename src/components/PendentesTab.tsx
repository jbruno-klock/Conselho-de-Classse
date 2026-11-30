import React from 'react';
import { Plus } from 'lucide-react';
import type { PendenteRecord, PendTipoFilter } from '../types/council';
import { fmt } from '../utils/grades';
import { StudentAvatar } from './StudentAvatar';

interface PendentesTabProps {
  items: PendenteRecord[];
  tipo: PendTipoFilter;
  onChangeTipo: (tipo: PendTipoFilter) => void;
  onLaunchEf: (pend: PendenteRecord) => void;
  onZoomPhoto: (info: { matricula: string; nome: string; turma: string; src: string }) => void;
}

export const PendentesTab: React.FC<PendentesTabProps> = ({
  items,
  tipo,
  onChangeTipo,
  onLaunchEf,
  onZoomPhoto,
}) => {
  return (
    <div className="space-y-3">
      <div className="bg-[#FFF8F4] border border-[#F5D3C4] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#3D5247] leading-relaxed max-w-3xl">
          <strong className="text-[#16261E]">Atenção Coordenação / Secretaria:</strong> Registros com{' '}
          <strong>Média Parcial &lt; 7,0</strong> sem nota de <strong>Exame Final</strong> lançada. Clique em{' '}
          <strong>+ Lançar EF</strong> para inserir a nota ao vivo (se MF &lt; 5,0, o estudante entra automaticamente no Conselho).
        </p>

        <select
          aria-label="Filtrar tipo de pendência"
          value={tipo}
          onChange={(e) => onChangeTipo(e.target.value as PendTipoFilter)}
          className="px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white text-xs font-semibold text-[#16261E] focus:outline-none focus:border-[#1B6B42]"
        >
          <option value="ALL">Todas as Pendências</option>
          <option value="NAO_ITIN">Apenas FGB (exceto ALIN/AMAT/PAE)</option>
          <option value="ITIN_MAT">Apenas ALIN / AMAT / PAE / Matemática</option>
        </select>
      </div>

      {!items.length ? (
        <div className="bg-white border border-[#DCE6DF] rounded-xl p-10 text-center text-sm text-[#546B5E]">
          Nenhuma pendência encontrada para o filtro selecionado.
        </div>
      ) : (
        <div className="bg-white border border-[#DCE6DF] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
                <th className="py-2.5 px-3">Turma</th>
                <th className="py-2.5 px-3">Estudante</th>
                <th className="py-2.5 px-3">Disciplina</th>
                <th className="py-2.5 px-2 text-right">1º Sem</th>
                <th className="py-2.5 px-2 text-right">2º Sem</th>
                <th className="py-2.5 px-2 text-right">Méd. Parcial</th>
                <th className="py-2.5 px-2 text-right">Nota Nec. EF</th>
                <th className="py-2.5 px-2 text-right">Presença</th>
                <th className="py-2.5 px-3">Situação</th>
                <th className="py-2.5 px-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F0]">
              {items.map((r) => {
                const is301 = r.turma.startsWith('301');
                return (
                  <tr key={r.id} className="hover:bg-[#F7FBF9]">
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                          is301
                            ? 'bg-[#ECF5F0] text-[#124C2F]'
                            : 'bg-[#FFF1EB] text-[#C84819]'
                        }`}
                      >
                        {r.turma}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2">
                        <StudentAvatar
                          matricula={r.matricula}
                          nome={r.nome}
                          turma={r.turma}
                          size="sm"
                          onZoom={onZoomPhoto}
                        />
                        <span className="font-bold text-[#16261E]">{r.nome}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 font-medium text-[#16261E]">{r.disciplina}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{fmt(r.s1)}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{fmt(r.s2)}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-[#991B1B]">
                      {fmt(r.mp)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-[#124C2F]">
                      {fmt(r.nec)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-[#546B5E]">
                      {r.pres !== null ? `${r.pres.toFixed(1).replace('.', ',')}%` : '—'}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {r.em_conselho ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-bold bg-[#FEE2E2] text-[#991B1B]">
                          Também em Conselho
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F1F5F9] text-[#475569]">
                          Só Pendência
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onLaunchEf(r)}
                        aria-label={`Lançar nota de Exame Final em ${r.disciplina} para ${r.nome}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#ECF5F0] hover:bg-[#1B6B42] text-[#124C2F] hover:text-white border border-[#B8D9C6] font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Lançar EF
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
