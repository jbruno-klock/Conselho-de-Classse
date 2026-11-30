import React from 'react';
import { LogIn, ShieldCheck, Users, Radio, Monitor } from 'lucide-react';

interface AuthGateProps {
  loading: boolean;
  error: string | null;
  onGoogleSignIn: () => void;
  onEnterDemo: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  loading,
  error,
  onGoogleSignIn,
  onEnterDemo,
}) => {
  return (
    <div className="min-h-screen bg-[#F4F7F5] flex flex-col">
      <div className="bg-gradient-to-br from-[#124C2F] to-[#1B6B42] border-b-4 border-[#E85A26] px-6 py-5 text-white relative overflow-hidden">
        <div className="max-w-5xl mx-auto flex items-center gap-4 relative z-10">
          <div className="bg-white rounded-lg px-3.5 py-2 shadow-sm shrink-0">
            <svg
              width="148"
              height="42"
              viewBox="0 0 260 76"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Colégio Fleming Ensino Médio"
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
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Conselho de Classe Final 2026 — 3ª Série FLN
            </h1>
            <p className="text-xs sm:text-sm text-white/80">
              Sala colaborativa em tempo real • Turmas 301 e 302
            </p>
          </div>
        </div>
      </div>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DCE6DF] rounded-2xl p-7 shadow-sm">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ECF5F0] text-[#124C2F] text-xs font-bold mb-4">
            <Radio className="w-3.5 h-3.5 text-[#16A34A] animate-live-dot" />
            Sincronização Multi-Professor Ativa
          </div>

          <h2 className="text-xl font-extrabold text-[#16261E] tracking-tight mb-2">
            Entrar na Sala do Conselho
          </h2>
          <p className="text-sm text-[#546B5E] leading-relaxed mb-6">
            Faça login com sua conta Google para editar deliberações, notas de Exame Final e observações de Ata simultaneamente com toda a equipe pedagógica.
          </p>

          <div className="space-y-2.5 mb-6 text-xs text-[#3D5247] bg-[#F8FBF9] border border-[#E2ECE6] rounded-xl p-4">
            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-[#1B6B42] shrink-0 mt-0.5" />
              <span>
                <strong>Edição simultânea sem conflito:</strong> alterações em disciplinas ou alunos diferentes são gravadas individualmente em tempo real.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#1B6B42] shrink-0 mt-0.5" />
              <span>
                <strong>Rastreabilidade na Ata:</strong> cada alteração exibe qual professor realizou o registro e mantém a planilha pronta para exportar em Excel (.xlsx).
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-lg bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] px-3.5 py-2.5 text-xs font-medium"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={onGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#E85A26] hover:bg-[#C84819] disabled:opacity-60 text-white font-bold text-sm transition-colors cursor-pointer shadow-xs"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Conectando...' : 'Entrar com Google (Tempo Real)'}
          </button>

          <div className="relative my-4 flex items-center justify-center">
            <div className="border-t border-[#E2ECE6] w-full" />
            <span className="bg-white px-3 text-[11px] font-semibold text-[#7A8F83] uppercase tracking-wider">
              ou
            </span>
            <div className="border-t border-[#E2ECE6] w-full" />
          </div>

          <button
            type="button"
            onClick={onEnterDemo}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F4F7F5] border border-[#DCE6DF] text-[#16261E] font-semibold text-xs transition-colors cursor-pointer"
          >
            <Monitor className="w-4 h-4 text-[#546B5E]" />
            Visualizar em Modo Local (sem sincronização na nuvem)
          </button>
        </div>
      </main>
    </div>
  );
};
