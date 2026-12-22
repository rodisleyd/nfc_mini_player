import { Loader2, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminAuthGate } from './components/AdminAuthGate';
import { AdminDashboard } from './components/AdminDashboard';
import { MemberArea } from './components/MemberArea';
import { ObjetoNfcGate } from './components/ObjetoNfcGate';
import { PublicCatalog } from './components/PublicCatalog';
import { PublicPlayer } from './components/PublicPlayer';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchCurrentUserProfile } from './services/api';
import type { UserProfile } from './types';

function normalizePath(rawPath: string): string {
  const clean = rawPath.split('?')[0].replace(/\/+$/, '');
  return clean || '/';
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [hasSession, setHasSession] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(isSupabaseConfigured);

  const navigate = useCallback((nextPath: string) => {
    const normalized = normalizePath(nextPath);
    if (normalized !== normalizePath(window.location.pathname)) {
      window.history.pushState({}, '', normalized);
    }
    setPath(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncProfile = useCallback(async (loggedIn: boolean) => {
    setHasSession(loggedIn);
    if (!loggedIn) {
      setProfile(null);
      setCheckingAuth(false);
      return;
    }
    try {
      const p = await fetchCurrentUserProfile();
      setProfile(p);
    } catch {
      setProfile(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      syncProfile(Boolean(data.session));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncProfile(Boolean(session));
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [syncProfile]);

  const isAdmin = Boolean(hasSession && profile?.role === 'admin');
  const isAdminRoute = path === '/admin' || path.startsWith('/admin/');

  const handleAuthenticated = useCallback(async () => {
    setCheckingAuth(true);
    await syncProfile(true);
  }, [syncProfile]);

  const handleLogout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => { });
    }
    setHasSession(false);
    setProfile(null);
    navigate('/');
  }, [navigate]);

  // Public Unique NFC Object Route: /t/:codigo
  if (path.startsWith('/t/')) {
    const codigo = decodeURIComponent(path.slice('/t/'.length).split('/')[0] || '');
    return <ObjetoNfcGate codigo={codigo} isAdmin={isAdmin} onNavigate={navigate} />;
  }

  // Public NFC Album Player Route: /album/:slug
  if (path.startsWith('/album/')) {
    const slug = decodeURIComponent(path.slice('/album/'.length).split('/')[0] || '');
    if (slug) {
      return <PublicPlayer slug={slug} isAdmin={isAdmin} onNavigate={navigate} />;
    }
  }

  // Member Area Route: /membros
  if (path === '/membros' || path.startsWith('/membros/')) {
    return (
      <MemberArea
        hasSession={hasSession}
        profile={profile}
        checkingAuth={checkingAuth}
        onAuthenticated={handleAuthenticated}
        onLogout={handleLogout}
        onNavigate={navigate}
      />
    );
  }

  // Private Admin Dashboard Routes: /admin*
  if (isAdminRoute) {
    if (checkingAuth) {
      return (
        <div className="min-h-screen bg-[#121212] text-white flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin" />
        </div>
      );
    }

    if (!hasSession) {
      return (
        <AdminAuthGate
          onAuthenticated={handleAuthenticated}
          onNavigate={navigate}
        />
      );
    }

    if (!isAdmin) {
      return (
        <div className="min-h-screen bg-[#121212] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#181818] border border-white/10 rounded-2xl p-8 text-center space-y-4">
            <ShieldAlert className="w-12 h-12 text-amber-400 mx-auto" />
            <h1 className="font-display text-xl font-bold">Acesso restrito</h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Esta conta pertence a um membro e não tem permissão para acessar o painel administrativo.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => navigate('/membros')}
                className="px-5 py-2.5 rounded-xl bg-[#1DB954] text-[#0B0B0B] text-sm font-bold cursor-pointer"
              >
                Ir para Área de Membros
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-5 py-2.5 rounded-xl border border-white/15 text-sm font-medium text-neutral-300 cursor-pointer"
              >
                Sair da conta
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <AdminDashboard
        subPath={path}
        onLogout={handleLogout}
        onNavigate={navigate}
      />
    );
  }

  // Default Route: Modern Landing Page & Storefront
  return <PublicCatalog isAdmin={isAdmin} onNavigate={navigate} />;
}
