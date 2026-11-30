import React from 'react';
import type { KpiSummary } from '../types/council';
import { fmt } from '../utils/grades';

interface KpiGridProps {
  kpis: KpiSummary;
}

export const KpiGrid: React.FC<KpiGridProps> = ({ kpis }) => {
  const cards = [
    {
      label: 'Alunos em Conselho',
      value: String(kpis.uniqueStudents),
      accent: 'border-t-[#1B6B42]',
      sub: (
        <>
          301: <strong className="text-[#16261E]">{kpis.stu301}</strong> alunos • 302:{' '}
          <strong className="text-[#16261E]">{kpis.stu302}</strong> alunos
        </>
      ),
    },
    {
      label: 'Ocorrências (MF < 5,0)',
      value: String(kpis.totalOccurrences),
      accent: 'border-t-[#E85A26]',
      sub: <>Média de {fmt(kpis.avgDiscPerStudent)} disc./aluno</>,
    },
    {
      label: 'Casos Limítrofes (4,5–4,9)',
      value: String(kpis.limitrofeCount),
      accent: 'border-t-[#D97706]',
      sub: (
        <>
          <strong className="text-[#16261E]">{kpis.limitrofePct}%</strong> das ocorrências (até 0,5 pt da média)
        </>
      ),
    },
    {
      label: 'Casos Críticos (< 4,0)',
      value: String(kpis.criticoCount),
      accent: 'border-t-[#B91C1C]',
      sub: <>{kpis.lowPresCount} registro(s) com frequência &lt; 75%</>,
    },
    {
      label: 'Deliberações Registradas',
      value: `${kpis.deliberatedCount}/${kpis.totalOccurrences}`,
      accent: 'border-t-[#5CB37D]',
      sub: (
        <>
          <strong className="text-[#166534]">{kpis.aprovadoCount} aprov.</strong> •{' '}
          <strong className="text-[#991B1B]">{kpis.retidoCount} ret.</strong>
        </>
      ),
    },
  ];

  return (
    <section
      aria-label="Indicadores do Conselho"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className={`bg-white border border-[#DCE6DF] border-t-[3px] ${card.accent} rounded-xl px-4 py-3.5 shadow-[0_1px_2px_rgba(18,76,47,0.04)]`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#546B5E]">
            {card.label}
          </div>
          <div className="text-2xl font-extrabold text-[#124C2F] tabular-nums font-mono mt-1 leading-tight">
            {card.value}
          </div>
          <div className="text-xs text-[#546B5E] mt-1 leading-snug">{card.sub}</div>
        </div>
      ))}
    </section>
  );
};
