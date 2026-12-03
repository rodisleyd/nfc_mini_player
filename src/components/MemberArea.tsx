import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Disc3,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Play,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchStoreAlbums } from '../services/api';
import type { Album, UserProfile } from '../types';
import { formatTotalDuration } from '../utils/format';
import { CoverImage } from './CoverImage';

interface MemberAreaProps {
  hasSession: boolean;
  profile: UserProfile | null;
  checkingAuth: boolean;
  onAuthenticated: () => void;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

export function MemberArea({
  hasSession,
  profile,
  checkingAuth,
  onAuthenticated,
  onLogout,
  onNavigate,
}: MemberAreaProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [albums, setAlbums] = useState<Album[]>([]);
  const [loadingAlbums, setLoadingAlbums] = useState(false);

  const hasFullAccess = Boolean(
    hasSession && (profile?.role === 'admin' || profile?.subscription_status === 'active')
  );

  useEffect(() => {
    if (!hasFullAccess) return;
    let cancelled = false;
    setLoadingAlbums(true);
    fetchStoreAlbums()
      .then((list) => {
        if (!cancelled) setAlbums(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingAlbums(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasFullAccess]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (!supabase || !isSupabaseConfigured) {
      setError('Configuração do Supabase ausente.');
      return;
    }

    if (!email.trim() || password.length < 6) {
      setError('Informe um e-mail válido e senha com pelo menos 6 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw new Error('E-mail ou senha incorretos.');
        onAuthenticated();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/membros`,
          },
        });
        if (signUpErr) throw new Error(signUpErr.message);
        if (data.session) {
          onAuthenticated();
        } else {
          setInfoMsg(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#121212] text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121212] text-[#F5F5F5] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#121212]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-neutral-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar para a Vitrine
          </button>

          <div className="flex items-center gap-3">
            <Crown className="w-4 h-4 text-[#1DB954]" />
            <span className="font-display font-bold text-sm text-white">Área de Membros</span>
          </div>

          {hasSession ? (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/15 hover:bg-white/10 text-xs font-medium text-neutral-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          ) : (
            <div className="w-16" />
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-10">
        {!hasSession ? (
          <div className="max-w-md mx-auto bg-[#181818] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 flex items-center justify-center text-[#1DB954]">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-white">
                  {mode === 'login' ? 'Entrar no Clube Mini CD' : 'Criar Conta de Membro'}
                </h1>
                <p className="text-xs text-neutral-400">
                  Ouça todos os álbuns completos sem limites
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#121212] rounded-xl border border-white/10 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === 'login' ? 'bg-[#262626] text-white' : 'text-neutral-400'
                }`}
              >
                Já sou membro
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === 'signup' ? 'bg-[#262626] text-white' : 'text-neutral-400'
                }`}
              >
                Quero me cadastrar
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Seu nome
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Como prefere ser chamado"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="p-3 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 text-xs text-[#1DB954]">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === 'login' ? (
                  'Entrar na Área de Membros'
                ) : (
                  'Criar Minha Conta'
                )}
              </button>
            </form>
          </div>
        ) : !hasFullAccess ? (
          <div className="max-w-2xl mx-auto bg-[#181818] border border-white/10 rounded-2xl p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#1DB954]/15 border border-[#1DB954]/30 flex items-center justify-center text-[#1DB954] mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Assinatura Mensal Clube Mini CD
            </h1>
            <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-lg mx-auto">
              Você está conectado como <strong>{profile?.email}</strong>. Ative sua assinatura mensal para liberar a reprodução completa de todas as faixas, letras e encartes do catálogo.
            </p>

            <div className="bg-[#121212] border border-white/10 rounded-xl p-5 max-w-md mx-auto text-left space-y-2.5 text-sm text-neutral-300">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                Acesso completo a todos os álbuns publicados
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                Áudio na íntegra (sem limite de 30 segundos)
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                Letras completas e encartes exclusivos dos artistas
              </p>
            </div>

            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="px-6 py-3 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm cursor-pointer"
              >
                Voltar e Ouvir Amostras Grátis
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              Integração de pagamento recorrente (Pix / Cartão) será ativada na próxima etapa.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#1DB954] uppercase tracking-wider">
                  Assinatura Ativa · Acesso Completo
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                  Catálogo Completo para Membros
                </h1>
              </div>
            </div>

            {loadingAlbums ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin" />
              </div>
            ) : albums.length === 0 ? (
              <div className="bg-[#181818] border border-white/10 rounded-2xl p-10 text-center">
                <Disc3 className="w-12 h-12 text-neutral-500 mx-auto mb-3" />
                <p className="text-neutral-300">Nenhum álbum disponível no catálogo ainda.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => onNavigate(`/album/${album.slug}`)}
                    className="group text-left bg-[#181818] hover:bg-[#222222] border border-white/10 rounded-xl p-4 transition-colors cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square w-full rounded-lg overflow-hidden mb-4">
                      <CoverImage
                        src={album.cover_url}
                        alt={album.title}
                        title={album.title}
                        className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute bottom-3 right-3 w-12 h-12 rounded-full bg-[#1DB954] text-[#0B0B0B] flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white truncate">
                      {album.title}
                    </h2>
                    <p className="text-sm text-neutral-300 truncate">{album.artist}</p>
                    <p className="text-xs text-neutral-400 mt-2 tabular-nums">
                      {album.track_count || 0} faixas ·{' '}
                      {album.total_duration ? formatTotalDuration(album.total_duration) : 'Completo'}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
