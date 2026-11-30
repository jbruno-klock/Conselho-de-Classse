import React from 'react';
import type { MergedConselhoRecord } from '../types/council';
import { fmt, getFaixa, shortDiscName } from '../utils/grades';
import { StudentAvatar } from './StudentAvatar';

interface MatrixTabProps {
  records: MergedConselhoRecord[];
  onEditGrade: (record: MergedConselhoRecord) => void;
  onZoomPhoto: (info: { matricula: string; nome: string; turma: string; src: string }) => void;
}

export const MatrixTab: React.FC<MatrixTabProps> = ({
  records,
  onEditGrade,
  onZoomPhoto,
}) => {
  if (!records.length) {
    return (
      <div className="bg-white border border-[#DCE6DF] rounded-xl p-10 text-center text-sm text-[#546B5E]">
        Nenhum registro para exibir na matriz com os filtros selecionados.
      </div>
    );
  }

  const discCounts = new Map<string, number>();
  const stuMap = new Map<
    number,
    {
      matricula: number;
      nome: string;
      turma: string;
      grades: Record<string, MergedConselhoRecord>;
    }
  >();

  for (const r of records) {
    discCounts.set(r.disciplina, (discCounts.get(r.disciplina) || 0) + 1);
    let stu = stuMap.get(r.matricula);
    if (!stu) {
      stu = { matricula: r.matricula, nome: r.nome, turma: r.turma, grades: {} };
      stuMap.set(r.matricula, stu);
    }
    stu.grades[r.disciplina] = r;
  }

  const discOrder = Array.from(discCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([d]) => d);

  const students = Array.from(stuMap.values()).sort((a, b) => {
    const ca = Object.keys(a.grades).length;
    const cb = Object.keys(b.grades).length;
    return cb - ca || a.nome.localeCompare(b.nome);
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#546B5E]">
        <span className="font-semibold">Legenda:</span>
        <span className="inline-flex px-2 py-0.5 rounded font-bold bg-[#FEF3C7] text-[#92400E]">
          4,5 – 4,9 (Limítrofe)
        </span>
        <span className="inline-flex px-2 py-0.5 rounded font-bold bg-[#FFEDD5] text-[#9A3412]">
          4,0 – 4,4 (Atenção)
        </span>
        <span className="inline-flex px-2 py-0.5 rounded font-bold bg-[#FEE2E2] text-[#991B1B]">
          &lt; 4,0 (Crítico)
        </span>
        <span className="text-[#6B8074] ml-auto">Clique em qualquer nota para editar ao vivo</span>
      </div>

      <div className="bg-white border border-[#DCE6DF] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F8FBF9] border-b border-[#E2ECE6] text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
              <th className="py-2.5 px-3 sticky left-0 z-10 bg-[#F8FBF9] border-r border-[#E2ECE6]">
                Estudante
              </th>
              <th className="py-2.5 px-2 text-center">Qtd</th>
              {discOrder.map((d) => (
                <th key={d} className="py-2.5 px-2 text-center whitespace-nowrap" title={d}>
                  {shortDiscName(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF3F0]">
            {students.map((s) => {
              const count = Object.keys(s.grades).length;
              const is301 = s.turma.startsWith('301');
              return (
                <tr key={s.matricula} className="hover:bg-[#F7FBF9]">
                  <td className="py-2 px-3 sticky left-0 z-10 bg-white border-r border-[#EEF3F0] whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <StudentAvatar
                        matricula={s.matricula}
                        nome={s.nome}
                        turma={s.turma}
                        size="sm"
                        onZoom={onZoomPhoto}
                      />
                      <span
                        className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          is301
                            ? 'bg-[#ECF5F0] text-[#124C2F]'
                            : 'bg-[#FFF1EB] text-[#C84819]'
                        }`}
                      >
                        {s.turma.slice(0, 3)}
                      </span>
                      <span className="font-bold text-[#16261E]">{s.nome}</span>
                    </div>
                  </td>
                  <td className="py-2 px-2 text-center font-mono tabular-nums font-extrabold text-[#124C2F]">
                    {count}
                  </td>
                  {discOrder.map((d) => {
                    const rec = s.grades[d];
                    if (!rec) {
                      return (
                        <td key={d} className="py-2 px-2 text-center text-[#CBD5E1]">
                          ·
                        </td>
                      );
                    }
                    const f = getFaixa(rec.mf);
                    const cls =
                      f === 'aprovado'
                        ? 'bg-[#DCFCE7] text-[#166534] hover:ring-[#16A34A]'
                        : f === 'limitrofe'
                          ? 'bg-[#FEF3C7] text-[#92400E] hover:ring-[#D97706]'
                          : f === 'atencao'
                            ? 'bg-[#FFEDD5] text-[#9A3412] hover:ring-[#E85A26]'
                            : 'bg-[#FEE2E2] text-[#991B1B] hover:ring-[#DC2626]';
                    return (
                      <td key={d} className="py-2 px-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => onEditGrade(rec)}
                          title={`${rec.disciplina} (clique para editar) | MP: ${fmt(rec.mp)} | EF: ${fmt(rec.ef)} | MF: ${fmt(rec.mf)}`}
                          aria-label={`Editar ${rec.disciplina} de ${rec.nome}: média final ${fmt(rec.mf)}`}
                          className={`px-2 py-0.5 rounded font-mono tabular-nums font-extrabold transition-all hover:ring-2 cursor-pointer ${cls}`}
                        >
                          {fmt(rec.mf)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
