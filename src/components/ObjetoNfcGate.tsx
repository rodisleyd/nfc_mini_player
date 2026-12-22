import { Loader2, ShieldOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { resolverObjetoNfc } from '../services/api';
import { PublicPlayer } from './PublicPlayer';

interface ObjetoNfcGateProps {
  codigo: string;
  isAdmin: boolean;
  onNavigate: (path: string) => void;
}

export function ObjetoNfcGate({ codigo, isAdmin, onNavigate }: ObjetoNfcGateProps) {
  const [slug, setSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const resolvedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    const clean = codigo.trim().toUpperCase();
    if (!clean) {
      setSlug(null);
      setLoading(false);
      return;
    }

    if (resolvedCodeRef.current === clean) return;
    resolvedCodeRef.current = clean;

    let cancelled = false;
    setLoading(true);
    resolverObjetoNfc(clean)
      .then((resolvedSlug) => {
        if (!cancelled) setSlug(resolvedSlug);
      })
      .catch(() => {
        if (!cancelled) setSlug(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [codigo]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0C0B] text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin" />
      </div>
    );
  }

  if (!slug) {
    return (
      <div className="min-h-screen bg-[#0B0C0B] text-[#F4F5F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#131614] border border-white/10 rounded-2xl p-8 text-center space-y-4">
          <ShieldOff className="w-10 h-10 text-neutral-400 mx-auto" />
          <h1 className="font-display text-xl font-bold text-white">Acesso encerrado</h1>
          <p className="text-sm text-neutral-400 leading-relaxed">
            Este código NFC não está ativo no momento.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-5 py-2.5 rounded-full border border-white/15 hover:bg-white/10 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              Ir para a vitrine
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <PublicPlayer slug={slug} isAdmin={isAdmin} onNavigate={onNavigate} />;
}
