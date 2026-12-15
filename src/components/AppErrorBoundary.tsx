import { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { errorLogger } from '../services/errorLogger';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorRef: string;
  safeMessage: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorRef: '',
    safeMessage: '',
  };

  static getDerivedStateFromError(): Partial<State> {
    return {
      hasError: true,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const logged = errorLogger.captureError({
      severity: 'critical',
      source: 'react-error-boundary',
      error,
      message: 'Une erreur d’affichage inattendue est survenue.',
      context: {
        componentBoundary: Boolean(info.componentStack),
      },
    });

    this.setState({
      hasError: true,
      errorRef: logged.errorRef,
      safeMessage: logged.message,
    });
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleOpenStatus = () => {
    if (typeof window !== 'undefined') {
      window.location.hash = '#/statut';
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F4F3EF] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-[#E2E0D8] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-[#101827]">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700 border border-red-200">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold">Interruption temporaire</h1>
              <p className="font-mono text-[11px] text-[#525D70]">
                Référence : {this.state.errorRef || 'ERR-ORVEX'}
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#525D70]">
            {this.state.safeMessage ||
              'L’interface a rencontré un incident technique. Aucun détail interne n’est exposé et votre session reste protégée.'}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Recharger l’application</span>
            </button>
            <button
              type="button"
              onClick={this.handleOpenStatus}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E0D8] bg-white px-4 py-2 text-xs font-medium text-[#101827] hover:bg-[#FAF9F6]"
            >
              <span>Consulter la page d’état</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
