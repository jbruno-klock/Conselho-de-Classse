import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = error.message || 'Erro inesperado na sincronização.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          friendly =
            'Limite diário gratuito do banco de dados atingido. A cota será renovada automaticamente amanhã.';
        } else if (parsed.error.includes('permission') || parsed.error.includes('PERMISSION_DENIED')) {
          friendly = `Permissão negada ao sincronizar (${parsed.operationType || 'operação'} em ${parsed.path || 'banco'}). Verifique se sua conta Google está verificada e tente entrar novamente.`;
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Council ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DCE6DF] rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-3 text-[#991B1B] mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold">Falha na sincronização do Conselho</h1>
            </div>
            <p className="text-sm text-[#546B5E] mb-5 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1B6B42] text-white text-sm font-semibold hover:bg-[#124C2F] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar Painel
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
