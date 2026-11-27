import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminAuthGate } from './components/AdminAuthGate';
import { AdminDashboard } from './components/AdminDashboard';
import { PublicCatalog } from './components/PublicCatalog';
import { PublicPlayer } from './components/PublicPlayer';
import { isSupabaseConfigured, supabase } from './lib/supabase';

function normalizePath(rawPath: string): string {
  const clean = rawPath.split('?')[0].replace(/\/+$/, '');
  return clean || '/';
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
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

  useEffect(() => {
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        setIsAdmin(Boolean(data.session));
      })
      .finally(() => {
        setCheckingAuth(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAdmin(Boolean(session));
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const isAdminRoute = path === '/admin' || path.startsWith('/admin/');

  const handleAuthenticated = useCallback(() => {
    setIsAdmin(true);
  }, []);

  const handleLogout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setIsAdmin(false);
    navigate('/admin');
  }, [navigate]);

  // Public Album Player Route: /album/:slug
  if (path.startsWith('/album/')) {
    const slug = decodeURIComponent(path.slice('/album/'.length).split('/')[0] || '');
    if (slug) {
      return <PublicPlayer slug={slug} isAdmin={isAdmin} onNavigate={navigate} />;
    }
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

    if (!isAdmin) {
      return (
        <AdminAuthGate
          onAuthenticated={handleAuthenticated}
          onNavigate={navigate}
        />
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

  // Default Route: Public Collection Showcase
  return <PublicCatalog onNavigate={navigate} />;
}
