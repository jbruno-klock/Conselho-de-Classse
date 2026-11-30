import React from 'react';
import { ArrowUpDown, Filter, Search, RotateCcw } from 'lucide-react';
import type { FaixaFilter, FilterState, SortOption } from '../types/council';

interface FilterBarProps {
  filters: FilterState;
  disciplines: string[];
  onChange: (next: Partial<FilterState>) => void;
  onReset: () => void;
}

const INVERT_SORT: Record<SortOption, SortOption> = {
  qtd_asc: 'qtd_desc',
  qtd_desc: 'qtd_asc',
  mf_desc: 'mf_asc',
  mf_asc: 'mf_desc',
  nome_asc: 'nome_desc',
  nome_desc: 'nome_asc',
};

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  disciplines,
  onChange,
  onReset,
}) => {
  const hasActiveFilter =
    filters.turma !== 'ALL' ||
    filters.faixa !== 'ALL' ||
    filters.disc !== 'ALL' ||
    filters.search.trim().length > 0;

  return (
    <section
      aria-label="Filtros do Conselho"
      className="bg-white border border-[#DCE6DF] rounded-xl px-4 py-3 mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
    >
      <div className="flex flex-wrap items-center gap-2 flex-1">
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-[#546B5E] uppercase tracking-wider mr-0.5">
          <Filter className="w-3.5 h-3.5 text-[#1B6B42]" />
          Filtros:
        </span>

        <select
          aria-label="Filtrar por turma"
          value={filters.turma}
          onChange={(e) => onChange({ turma: e.target.value })}
          className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white text-xs font-semibold text-[#16261E] focus:outline-none focus:border-[#1B6B42]"
        >
          <option value="ALL">Todas as Turmas (301 + 302)</option>
          <option value="301 - FLN">Turma 301 - FLN</option>
          <option value="302 - FLN">Turma 302 - FLN</option>
        </select>

        <select
          aria-label="Filtrar por faixa de média"
          value={filters.faixa}
          onChange={(e) => onChange({ faixa: e.target.value as FaixaFilter })}
          className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white text-xs font-semibold text-[#16261E] focus:outline-none focus:border-[#1B6B42]"
        >
          <option value="ALL">Todas as Faixas (&lt; 5,0)</option>
          <option value="ajuste_48_49">Ajuste Pré-Conselho (4,8 a 4,9)</option>
          <option value="limitrofe">Limítrofe (4,5 a 4,9 — até 0,5 pt)</option>
          <option value="atencao">Atenção (4,0 a 4,4)</option>
          <option value="critico">Crítico (&lt; 4,0)</option>
        </select>

        <select
          aria-label="Filtrar por disciplina"
          value={filters.disc}
          onChange={(e) => onChange({ disc: e.target.value })}
          className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white text-xs font-semibold text-[#16261E] focus:outline-none focus:border-[#1B6B42]"
        >
          <option value="ALL">Todas as Disciplinas</option>
          {disciplines.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        <div className="relative w-full sm:flex-1 sm:min-w-[190px] sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-[#7A8F83] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Buscar aluno ou disciplina"
            placeholder="Buscar aluno, disciplina ou obs..."
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D4E0D8] bg-white text-xs font-medium text-[#16261E] placeholder:text-[#8A9D92] focus:outline-none focus:border-[#1B6B42]"
          />
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE6DF] bg-[#F4F7F5] hover:bg-[#ECF5F0] text-xs font-semibold text-[#124C2F] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Limpar
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <label htmlFor="sort-students-select" className="text-xs font-bold text-[#546B5E] uppercase tracking-wider shrink-0">
          Ordenar:
        </label>
        <select
          id="sort-students-select"
          value={filters.sort}
          onChange={(e) => onChange({ sort: e.target.value as SortOption })}
          className="flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white text-xs font-semibold text-[#16261E] focus:outline-none focus:border-[#1B6B42]"
        >
          <option value="qtd_asc">Menos disciplinas (menor prioridade)</option>
          <option value="qtd_desc">Mais disciplinas (maior prioridade)</option>
          <option value="mf_desc">Mais próximos de 5,0</option>
          <option value="mf_asc">Menor Média Final</option>
          <option value="nome_asc">Ordem Alfabética (A–Z)</option>
          <option value="nome_desc">Ordem Alfabética (Z–A)</option>
        </select>
        <button
          type="button"
          onClick={() => onChange({ sort: INVERT_SORT[filters.sort] })}
          title="Inverter ordem da lista"
          aria-label="Inverter ordem da lista"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-[#F4F7F5] hover:bg-[#ECF5F0] text-xs font-bold text-[#124C2F] transition-colors cursor-pointer shrink-0"
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Inverter</span>
        </button>
      </div>
    </section>
  );
};
