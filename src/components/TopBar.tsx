import React from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Upload,
  Users,
} from 'lucide-react';
import type { TeacherPresence } from '../types/council';

interface TopBarProps {
  isLive: boolean;
  syncConnected: boolean;
  onlineTeachers: TeacherPresence[];
  userName: string | null;
  onOpenTeamModal: () => void;
  onExpandAll: (open: boolean) => void;
  onOpenImportExcel: () => void;
  onExportCSV: () => void;
  onExportExcel: () => void;
  onSignOut: () => void;
  onSwitchToLiveLogin: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isLive,
  syncConnected,
  onlineTeachers,
  userName,
  onOpenTeamModal,
  onExpandAll,
  onOpenImportExcel,
  onExportCSV,
  onExportExcel,
  onSignOut,
  onSwitchToLiveLogin,
}) => {
  const onlineCount = onlineTeachers.length;

  return (
    <header className="md:sticky md:top-0 z-40 bg-gradient-to-br from-[#124C2F] via-[#175C39] to-[#1B6B42] text-white border-b-4 border-[#E85A26] shadow-md relative overflow-hidden">
      <svg
        className="absolute right-[-36px] top-[-36px] w-44 h-44 opacity-[0.07] pointer-events-none select-none"
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g fill="#FFFFFF">
          <rect x="41" y="6" width="18" height="88" rx="1" />
          <rect x="41" y="6" width="18" height="88" rx="1" transform="rotate(60 50 50)" />
          <rect x="41" y="6" width="18" height="88" rx="1" transform="rotate(120 50 50)" />
        </g>
      </svg>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 relative z-10">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="bg-white rounded-lg px-2.5 py-1 shadow-xs shrink-0 flex items-center"
            aria-label="Logo Colégio Fleming Ensino Médio"
          >
            <svg
              width="118"
              height="34"
              viewBox="0 0 260 76"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <text
                x="2"
                y="51"
                fontFamily="'Montserrat', sans-serif"
                fontSize="52"
                fontWeight="700"
                letterSpacing="-2.4"
                fill="#2A5E2E"
              >
                fleming
              </text>
              <g transform="translate(226, 22)" fill="#2A5E2E">
                <rect x="-3.4" y="-15" width="6.8" height="30" rx="0.5" />
                <rect x="-3.4" y="-15" width="6.8" height="30" rx="0.5" transform="rotate(60)" />
                <rect x="-3.4" y="-15" width="6.8" height="30" rx="0.5" transform="rotate(120)" />
              </g>
              <text
                x="4"
                y="70"
                fontFamily="'Montserrat', sans-serif"
                fontSize="13.5"
                fontWeight="600"
                letterSpacing="1.4"
                fill="#2A5E2E"
              >
                ENSINO MÉDIO
              </text>
            </svg>
          </div>

          <div className="hidden sm:block w-px h-8 bg-white/25 shrink-0" />

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight leading-tight whitespace-nowrap">
                Conselho Final 2026
              </h1>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/15 border border-white/25 text-[10px] font-bold tracking-wide uppercase whitespace-nowrap">
                3ª Série • FLN
              </span>
            </div>
            <p className="text-[11px] text-white/80 truncate mt-0.5">
              Turmas 301 e 302 • Edição simultânea em tempo real
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap lg:flex-nowrap">
          <button
            type="button"
            onClick={onOpenTeamModal}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isLive && syncConnected
                ? 'bg-[#22C55E]/20 border-[#86EFAC]/60 text-white hover:bg-[#22C55E]/30'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
            title="Ver professores online, compartilhar sala e gerenciar backups"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isLive && syncConnected ? 'bg-[#4ADE80] animate-live-dot' : 'bg-[#FCD34D]'
              }`}
            />
            <Users className="w-3.5 h-3.5" />
            <span>
              {isLive
                ? `Ao Vivo (${onlineCount})`
                : 'Modo Local'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onExpandAll(true)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/25 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Expandir todos os cards"
            aria-label="Expandir todos os cards"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Expandir</span>
          </button>

          <button
            type="button"
            onClick={() => onExpandAll(false)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/25 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Recolher todos os cards"
            aria-label="Recolher todos os cards"
          >
            <ChevronsDownUp className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Recolher</span>
          </button>

          <button
            type="button"
            onClick={onOpenImportExcel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#ECF5F0] hover:bg-white text-[#124C2F] transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
            title="Importar planilha Excel (.xlsx / .xls / .csv) para incluir ou atualizar notas"
          >
            <Upload className="w-3.5 h-3.5" />
            Subir Notas
          </button>

          <button
            type="button"
            onClick={onExportCSV}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/25 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#E85A26] hover:bg-[#C84819] text-white transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Exportar Ata (.xlsx)
          </button>

          {isLive ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Sair (${userName || 'Professor'})`}
              aria-label={`Sair da conta ${userName || 'Professor'}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-black/20 hover:bg-black/35 border border-white/20 text-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline max-w-[110px] truncate">{userName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToLiveLogin}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white text-[#124C2F] hover:bg-[#ECF5F0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Conectar Ao Vivo
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
