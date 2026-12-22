import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Disc3,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  Nfc,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  deleteAlbum,
  deleteProductionRequest,
  exportBackupJson,
  fetchAdminOverview,
  fetchProductionRequests,
  restoreBackupJson,
  updateAlbumStatus,
  updateProductionRequestStatus,
} from '../services/api';
import type { AdminOverview, Album, ProductionRequest, ProductionRequestStatus } from '../types';
import { buildNfcUrl, formatTotalDuration } from '../utils/format';
import { AdminAlbumEditor } from './AdminAlbumEditor';
import { AdminObjetosNfc } from './AdminObjetosNfc';
import { CoverImage } from './CoverImage';

interface AdminDashboardProps {
  subPath: string;
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

type AdminSection = 'overview' | 'albums' | 'nfc' | 'objetos' | 'requests' | 'backup' | 'editor';

export function AdminDashboard({
  subPath,
  onLogout,
  onNavigate,
}: AdminDashboardProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);

  // Backup / Restore state
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Production Requests state
  const [requests, setRequests] = useState<ProductionRequest[]>([]);

  const { section, editorAlbumId }: { section: AdminSection; editorAlbumId: string | 'new' | null } =
    useMemo(() => {
      if (subPath === '/admin/albums/new') {
        return { section: 'editor', editorAlbumId: 'new' };
      }
      if (subPath.startsWith('/admin/albums/')) {
        const id = subPath.replace('/admin/albums/', '').split('/')[0];
        if (id) return { section: 'editor', editorAlbumId: id };
      }
      if (subPath === '/admin/albums') return { section: 'albums', editorAlbumId: null };
      if (subPath === '/admin/nfc') return { section: 'nfc', editorAlbumId: null };
      if (subPath === '/admin/objetos') return { section: 'objetos', editorAlbumId: null };
      if (subPath === '/admin/requests') return { section: 'requests', editorAlbumId: null };
      if (subPath === '/admin/backup') return { section: 'backup', editorAlbumId: null };
      return { section: 'overview', editorAlbumId: null };
    }, [subPath]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [data, reqList] = await Promise.all([
        fetchAdminOverview(),
        fetchProductionRequests().catch(() => [] as ProductionRequest[]),
      ]);
      setOverview(data);
      setRequests(reqList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCopyNfc = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(buildNfcUrl(slug));
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleStatus = async (album: Album) => {
    const nextStatus = album.status === 'published' ? 'draft' : 'published';
    setBusyAlbumId(album.id);
    try {
      await updateAlbumStatus(album.id, nextStatus);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setBusyAlbumId(null);
    }
  };

  const handleDeleteAlbum = async (albumId: string) => {
    setBusyAlbumId(albumId);
    try {
      await deleteAlbum(albumId);
      setConfirmDeleteId(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir álbum.');
    } finally {
      setBusyAlbumId(null);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const backup = await exportBackupJson();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nfc-mini-player-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Erro ao exportar backup.');
    }
  };

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError(null);
    setRestoreMsg(null);
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = await restoreBackupJson(parsed);
      setRestoreMsg(
        `Backup restaurado com sucesso: ${data.albumsCount} álbuns e ${data.tracksCount} faixas.`
      );
      await loadOverview();
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Arquivo JSON inválido.');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  const albums = overview?.albums || [];
  const filteredAlbums = useMemo(() => {
    return albums.filter((alb) => {
      if (statusFilter !== 'all' && alb.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          alb.title.toLowerCase().includes(q) ||
          alb.artist.toLowerCase().includes(q) ||
          alb.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [albums, statusFilter, searchQuery]);

  const handleRequestStatusChange = async (id: string, status: ProductionRequestStatus) => {
    try {
      await updateProductionRequestStatus(id, status);
      setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar solicitação.');
    }
  };

  const handleDeleteRequest = async (id: string) => {
    try {
      await deleteProductionRequest(id);
      setRequests((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir solicitação.');
    }
  };

  const navItems: Array<{ id: AdminSection; label: string; path: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Visão Geral', path: '/admin', icon: LayoutDashboard },
    { id: 'albums', label: 'Álbuns', path: '/admin/albums', icon: Disc3 },
    { id: 'nfc', label: 'Links NFC', path: '/admin/nfc', icon: Nfc },
    { id: 'objetos', label: 'Objetos NFC', path: '/admin/objetos', icon: Tag },
    { id: 'requests', label: `Solicitações (${requests.filter((r) => r.status === 'new').length})`, path: '/admin/requests', icon: Inbox },
    { id: 'backup', label: 'Backup', path: '/admin/backup', icon: Database },
  ];

  return (
    <div className="min-h-screen bg-[#121212] text-[#F5F5F5] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#161616] border-r border-white/10">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <img
            src="/assets/aistudio/LOGO_NFC_5c11d995.png"
            alt="NFC Mini Player"
            className="h-9 w-auto object-contain"
          />
          <div className="min-w-0">
            <p className="font-display font-bold text-sm text-white truncate">NFC Mini Player</p>
            <p className="text-[11px] text-neutral-400 truncate">Painel do Criador</p>
          </div>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={() => onNavigate('/admin/albums/new')}
            className="w-full h-11 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Novo Álbum
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              section === item.id || (item.id === 'albums' && section === 'editor');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/10 text-white'
                    : 'text-neutral-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#1DB954]' : ''}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full h-10 px-3.5 rounded-xl flex items-center gap-3 text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            Ver Vitrine Pública
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full h-10 px-3.5 rounded-xl flex items-center gap-3 text-xs font-medium text-neutral-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair do Painel
          </button>
        </div>
      </aside>

      {/* Mobile Top Header & Nav */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#161616]/95 backdrop-blur-md border-b border-white/10">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/LOGO_NFC_5c11d995.png"
              alt="NFC Mini Player"
              className="h-8 w-auto object-contain"
            />
            <span className="font-display font-bold text-sm text-white">Painel Admin</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/admin/albums/new')}
              className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[#1DB954] text-[#0B0B0B] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="Vitrine pública"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-white/15 text-neutral-300 cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sair"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-white/15 text-neutral-400 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="px-4 pb-2.5 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = section === item.id || (item.id === 'albums' && section === 'editor');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-white/15 text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10">
          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-sm text-red-200 flex items-center justify-between gap-4">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadOverview}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold text-white cursor-pointer"
              >
                Recarregar
              </button>
            </div>
          )}

          {section === 'editor' && editorAlbumId ? (
            <AdminAlbumEditor
              albumId={editorAlbumId}
              onNavigate={onNavigate}
              onSaved={loadOverview}
            />
          ) : loading && !overview ? (
            <div className="py-20 flex flex-col items-center justify-center text-neutral-400">
              <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin mb-3" />
              <p className="text-sm">Carregando painel administrativo...</p>
            </div>
          ) : section === 'overview' ? (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Visão Geral do Sistema
                  </h1>
                  <p className="text-sm text-neutral-400 mt-1">
                    Resumo dos álbuns colecionáveis, publicações ativas e links NFC permanentes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/albums/new')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Cadastrar Novo Álbum
                </button>
              </div>

              {/* 4-Column Metrics Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-white/10 border border-white/10 rounded-2xl overflow-hidden">
                <div className="bg-[#181818] p-6">
                  <p className="text-xs font-medium text-neutral-400">Álbuns cadastrados</p>
                  <p className="font-display text-3xl font-bold text-white mt-2 tabular-nums">
                    {overview?.metrics.totalAlbums ?? 0}
                  </p>
                </div>
                <div className="bg-[#181818] p-6">
                  <p className="text-xs font-medium text-neutral-400">Álbuns publicados</p>
                  <p className="font-display text-3xl font-bold text-[#1DB954] mt-2 tabular-nums">
                    {overview?.metrics.publishedAlbums ?? 0}
                  </p>
                </div>
                <div className="bg-[#181818] p-6">
                  <p className="text-xs font-medium text-neutral-400">Músicas cadastradas</p>
                  <p className="font-display text-3xl font-bold text-white mt-2 tabular-nums">
                    {overview?.metrics.totalTracks ?? 0}
                  </p>
                </div>
                <div className="bg-[#181818] p-6">
                  <p className="text-xs font-medium text-neutral-400">Acessos nos links NFC</p>
                  <p className="font-display text-3xl font-bold text-[#1DB954] mt-2 tabular-nums">
                    {overview?.metrics.totalAccesses ?? 0}
                  </p>
                </div>
              </div>

              {/* Recent Albums */}
              <section className="bg-[#181818] border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
                  <h2 className="font-display text-base font-bold text-white">
                    Últimos Álbuns Cadastrados
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin/albums')}
                    className="text-xs font-semibold text-[#1DB954] hover:underline cursor-pointer"
                  >
                    Ver todos ({albums.length})
                  </button>
                </div>
                <AlbumRowsTable
                  albums={albums.slice(0, 6)}
                  copiedSlug={copiedSlug}
                  confirmDeleteId={confirmDeleteId}
                  busyAlbumId={busyAlbumId}
                  onCopyNfc={handleCopyNfc}
                  onToggleStatus={handleToggleStatus}
                  onEdit={(id) => onNavigate(`/admin/albums/${id}`)}
                  onPreview={(slug) => onNavigate(`/album/${slug}`)}
                  onRequestDelete={setConfirmDeleteId}
                  onConfirmDelete={handleDeleteAlbum}
                />
              </section>
            </div>
          ) : section === 'albums' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Gerenciar Álbuns
                  </h1>
                  <p className="text-sm text-neutral-400 mt-1">
                    Edite faixas, capas, letras e publicação sem alterar os links NFC gravados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/albums/new')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Novo Álbum
                </button>
              </div>

              {/* Search & Status Filter */}
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por título, artista ou código NFC..."
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#181818] border border-white/10 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#181818] border border-white/10 rounded-xl self-start">
                  {(['all', 'published', 'draft'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === key
                          ? 'bg-[#282828] text-white'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      {key === 'all' ? 'Todos' : key === 'published' ? 'Publicados' : 'Rascunhos'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#181818] border border-white/10 rounded-2xl overflow-hidden">
                <AlbumRowsTable
                  albums={filteredAlbums}
                  copiedSlug={copiedSlug}
                  confirmDeleteId={confirmDeleteId}
                  busyAlbumId={busyAlbumId}
                  onCopyNfc={handleCopyNfc}
                  onToggleStatus={handleToggleStatus}
                  onEdit={(id) => onNavigate(`/admin/albums/${id}`)}
                  onPreview={(slug) => onNavigate(`/album/${slug}`)}
                  onRequestDelete={setConfirmDeleteId}
                  onConfirmDelete={handleDeleteAlbum}
                />
              </div>
            </div>
          ) : section === 'nfc' ? (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Endereços Permanentes NFC
                </h1>
                <p className="text-sm text-neutral-400 mt-1">
                  Copie a URL exclusiva de cada álbum para gravar diretamente na etiqueta NFC do Mini CD físico.
                </p>
              </div>

              <div className="bg-[#181818] border border-white/10 rounded-2xl divide-y divide-white/10">
                {albums.length === 0 ? (
                  <p className="p-8 text-center text-sm text-neutral-400">
                    Nenhum álbum cadastrado ainda.
                  </p>
                ) : (
                  albums.map((alb) => {
                    const url = buildNfcUrl(alb.slug);
                    return (
                      <div
                        key={alb.id}
                        className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-12 h-12 rounded-lg overflow-hidden border border-white/10 shrink-0">
                            <CoverImage src={alb.cover_url} alt={alb.title} className="w-full h-full" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <p className="font-display font-bold text-sm text-white truncate">
                                {alb.title}
                              </p>
                              <StatusLabel status={alb.status} />
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-300 tabular-nums">
                                <Eye className="w-3.5 h-3.5 text-[#1DB954]" />
                                {alb.access_count ?? 0}{' '}
                                {(alb.access_count ?? 0) === 1 ? 'acesso' : 'acessos'}
                              </span>
                            </div>
                            <p className="text-xs text-neutral-400 mt-0.5 truncate">{alb.artist}</p>
                            <p className="text-xs font-mono-tabular text-neutral-300 mt-1.5 break-all">
                              {url}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyNfc(alb.slug)}
                            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-xs font-bold cursor-pointer"
                          >
                            {copiedSlug === alb.slug ? (
                              <>
                                <Check className="w-4 h-4" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                Copiar URL NFC
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/album/${alb.slug}`)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-white/15 hover:bg-white/5 text-xs font-medium text-neutral-200 cursor-pointer"
                          >
                            <ExternalLink className="w-4 h-4" />
                            Testar
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="bg-[#161616] border border-white/10 rounded-2xl p-6 space-y-2">
                <h2 className="font-display text-base font-bold text-white">
                  Como gravar na etiqueta NFC física
                </h2>
                <p className="text-sm text-neutral-400 leading-relaxed">
                  1. Copie a URL permanente do álbum desejado acima. 2. Em um smartphone com NFC ativo, abra um aplicativo gravador (como NFC Tools), escolha "Adicionar registro → URL / URI" e cole o link. 3. Aproxime a etiqueta NTAG213 ou NTAG215 do Mini CD para gravar. Mesmo que você troque capa, letras ou músicas no painel, a etiqueta continuará funcionando normalmente.
                </p>
              </div>
            </div>
          ) : section === 'objetos' ? (
            <AdminObjetosNfc albums={albums} />
          ) : section === 'requests' ? (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Solicitações de Produção de Mini CDs
                </h1>
                <p className="text-sm text-neutral-400 mt-1">
                  Pedidos enviados pelo formulário da vitrine por artistas e clientes interessados em produzir seu Mini CD.
                </p>
              </div>

              <div className="bg-[#181818] border border-white/10 rounded-2xl divide-y divide-white/10">
                {requests.length === 0 ? (
                  <p className="p-10 text-center text-sm text-neutral-400">
                    Nenhuma solicitação recebida ainda.
                  </p>
                ) : (
                  requests.map((req) => (
                    <div key={req.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-display font-bold text-base text-white">{req.name}</p>
                            {req.artist_or_project && (
                              <span className="text-xs px-2 py-0.5 rounded-md bg-white/10 text-neutral-200">
                                {req.artist_or_project}
                              </span>
                            )}
                            {req.wants_store_listing && (
                              <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#1DB954]/15 text-[#1DB954] font-semibold">
                                Quer expor na vitrine
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-400 mt-1">
                            {req.email}
                            {req.whatsapp ? ` · WhatsApp: ${req.whatsapp}` : ''}
                            {req.quantity ? ` · Qtd: ${req.quantity}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={req.status}
                            onChange={(e) =>
                              handleRequestStatusChange(req.id, e.target.value as ProductionRequestStatus)
                            }
                            className="h-9 px-2.5 rounded-lg bg-[#121212] border border-white/15 text-xs text-white focus:border-[#1DB954] focus:outline-none"
                          >
                            <option value="new">Novo</option>
                            <option value="contacted">Em contato</option>
                            <option value="in_production">Em produção</option>
                            <option value="completed">Concluído</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteRequest(req.id)}
                            aria-label="Excluir solicitação"
                            className="w-9 h-9 rounded-lg border border-white/10 hover:bg-red-500/15 hover:text-red-300 flex items-center justify-center text-neutral-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {req.message && (
                        <p className="text-sm text-neutral-300 bg-[#121212] border border-white/5 rounded-xl p-3.5 leading-relaxed whitespace-pre-line">
                          {req.message}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* Backup & Restore Section */
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Backup e Recuperação
                </h1>
                <p className="text-sm text-neutral-400 mt-1">
                  Exporte uma cópia completa dos cadastros de álbuns, letras e vínculos de faixas ou restaure a partir de um arquivo salvo.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-[#181818] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
                  <div>
                    <Download className="w-7 h-7 text-[#1DB954] mb-3" />
                    <h2 className="font-display text-lg font-bold text-white">
                      Exportar Backup (.json)
                    </h2>
                    <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed">
                      Baixa um arquivo JSON contendo todos os álbuns, fichas técnicas, letras e referências de faixas cadastradas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-sm font-bold cursor-pointer self-start"
                  >
                    <Download className="w-4 h-4" />
                    Baixar Backup Agora
                  </button>
                </div>

                <div className="bg-[#181818] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
                  <div>
                    <Upload className="w-7 h-7 text-neutral-300 mb-3" />
                    <h2 className="font-display text-lg font-bold text-white">
                      Restaurar Backup
                    </h2>
                    <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed">
                      Importe um arquivo de backup JSON exportado anteriormente para recuperar os metadados de álbuns e faixas.
                    </p>
                  </div>

                  <div>
                    <label className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl border border-white/20 hover:bg-white/10 text-sm font-semibold text-white cursor-pointer">
                      {restoring ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      {restoring ? 'Restaurando...' : 'Selecionar Arquivo JSON'}
                      <input
                        type="file"
                        accept="application/json,.json"
                        onChange={handleRestoreFile}
                        disabled={restoring}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {restoreMsg && (
                <div className="p-4 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 text-sm text-[#1DB954] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{restoreMsg}</span>
                </div>
              )}
              {restoreError && (
                <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-sm text-red-200">
                  {restoreError}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function StatusLabel({ status }: { status: 'draft' | 'published' }) {
  if (status === 'published') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1DB954] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Publicado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 whitespace-nowrap">
      <EyeOff className="w-3.5 h-3.5" />
      Rascunho
    </span>
  );
}

function AlbumRowsTable({
  albums,
  copiedSlug,
  confirmDeleteId,
  busyAlbumId,
  onCopyNfc,
  onToggleStatus,
  onEdit,
  onPreview,
  onRequestDelete,
  onConfirmDelete,
}: {
  albums: Album[];
  copiedSlug: string | null;
  confirmDeleteId: string | null;
  busyAlbumId: string | null;
  onCopyNfc: (slug: string) => void;
  onToggleStatus: (album: Album) => void;
  onEdit: (id: string) => void;
  onPreview: (slug: string) => void;
  onRequestDelete: (id: string | null) => void;
  onConfirmDelete: (id: string) => void;
}) {
  if (albums.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-neutral-400">
        Nenhum álbum encontrado com os critérios atuais.
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/10">
      {albums.map((album) => {
        const isBusy = busyAlbumId === album.id;
        return (
          <div
            key={album.id}
            className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-lg overflow-hidden border border-white/10 shrink-0">
                <CoverImage src={album.cover_url} alt={album.title} className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onEdit(album.id)}
                    className="font-display font-bold text-base text-white hover:text-[#1DB954] transition-colors truncate cursor-pointer text-left"
                  >
                    {album.title}
                  </button>
                  <StatusLabel status={album.status} />
                </div>
                <p className="text-xs text-neutral-400 mt-0.5 truncate">
                  {album.artist}
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">
                    {album.track_count || 0} {album.track_count === 1 ? 'faixa' : 'faixas'}
                  </span>
                  {album.total_duration ? ` (${formatTotalDuration(album.total_duration)})` : ''}
                  <span aria-hidden="true"> · </span>
                  <span className="inline-flex items-center gap-1 text-neutral-200 font-medium tabular-nums">
                    <Eye className="w-3 h-3 text-[#1DB954]" />
                    {album.access_count ?? 0}{' '}
                    {(album.access_count ?? 0) === 1 ? 'acesso' : 'acessos'}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono-tabular text-neutral-500">/album/{album.slug}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onCopyNfc(album.slug)}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-medium text-neutral-200 cursor-pointer"
              >
                {copiedSlug === album.slug ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#1DB954]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Link NFC
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleStatus(album)}
                className="px-3 h-9 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-medium text-neutral-200 disabled:opacity-50 cursor-pointer"
              >
                {album.status === 'published' ? 'Despublicar' : 'Publicar'}
              </button>

              <button
                type="button"
                onClick={() => onPreview(album.slug)}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-medium text-neutral-200 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Tocador
              </button>

              <button
                type="button"
                onClick={() => onEdit(album.id)}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editar
              </button>

              {confirmDeleteId === album.id ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onConfirmDelete(album.id)}
                    className="px-3 h-9 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Excluir
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDelete(null)}
                    className="px-2.5 h-9 rounded-lg border border-white/10 text-xs text-neutral-400 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onRequestDelete(album.id)}
                  aria-label="Excluir álbum"
                  className="w-9 h-9 rounded-lg border border-white/10 hover:border-red-500/40 hover:text-red-400 flex items-center justify-center text-neutral-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
