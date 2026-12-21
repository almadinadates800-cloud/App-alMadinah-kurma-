import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'Terjadi kesalahan sistem.' };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendly = 'Maaf, terjadi gangguan saat memuat data aplikasi. Silakan muat ulang halaman.';
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendly = 'Kuota harian database sedang penuh. Kuota akan otomatis direset besok pagi.';
      } else if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendly = 'Akses ditolak oleh aturan keamanan database. Pastikan Anda login dengan akun owner yang benar.';
      }

      return (
        <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E7E5E0] rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-semibold text-[#1C1917] mb-3">
              Ada Kendala Teknis
            </h1>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6">{friendly}</p>
            <button
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1F4E3D] text-white text-sm font-medium rounded-lg hover:bg-[#163A2D] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
