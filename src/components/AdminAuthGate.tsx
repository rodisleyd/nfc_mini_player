import { AlertTriangle, ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AdminAuthGateProps {
  onAuthenticated: () => void;
  onNavigate: (path: string) => void;
}

export function AdminAuthGate({ onAuthenticated, onNavigate }: AdminAuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!supabase) {
      setError(
        'Supabase não configurado. Adicione VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente.'
      );
      return;
    }

    if (!email.trim() || !password) {
      setError('Informe o e-mail e a senha do administrador.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        throw new Error('E-mail ou senha incorretos. Verifique seus dados e tente novamente.');
      }
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar no painel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] text-[#F5F5F5] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mb-6 inline-flex items-center gap-2 text-sm text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para a Vitrine Pública
        </button>

        <div className="bg-[#181818] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <img
              src="/assets/aistudio/LOGO_NFC_5c11d995.png"
              alt="NFC Mini Player"
              className="h-10 w-auto object-contain"
            />
            <div>
              <h1 className="font-display text-lg font-bold text-white leading-tight">
                Painel Administrativo
              </h1>
              <p className="text-xs text-neutral-400 mt-0.5">
                NFC Mini Player · Gestão de Álbuns
              </p>
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200 leading-relaxed flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <span>
                Variáveis <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> não encontradas. Configure-as na Vercel ou no arquivo <code>.env.local</code>.
              </span>
            </div>
          )}

          <p className="text-sm text-neutral-400 mb-6 leading-relaxed">
            Entre com sua conta de administrador para cadastrar novos Mini CDs, enviar faixas e gerenciar links NFC.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                E-mail do administrador
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  autoComplete="email"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white placeholder:text-neutral-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                Senha de acesso
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white placeholder:text-neutral-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="w-full h-12 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Validando...
                </>
              ) : (
                'Entrar no Painel'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
