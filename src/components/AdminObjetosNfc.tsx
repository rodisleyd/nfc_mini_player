import { Check, Copy, Eye, Loader2, Plus, Power, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createObjetosNfc,
  fetchObjetosNfc,
  updateObjetoNfcStatus,
} from '../services/api';
import type { Album, ObjetoNfc } from '../types';

interface AdminObjetosNfcProps {
  albums: Album[];
}

function buildObjetoUrl(codigo: string): string {
  return `${window.location.origin}/t/${codigo}`;
}

export function AdminObjetosNfc({ albums }: AdminObjetosNfcProps) {
  const [objetos, setObjetos] = useState<ObjetoNfc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedAlbumId, setSelectedAlbumId] = useState<string>(albums[0]?.id || '');
  const [quantidade, setQuantidade] = useState<number>(1);
  const [rotulos, setRotulos] = useState<string[]>(['']);
  const [generating, setGenerating] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterAlbumId, setFilterAlbumId] = useState<string>('all');

  useEffect(() => {
    if (!selectedAlbumId && albums.length > 0) {
      setSelectedAlbumId(albums[0].id);
    }
  }, [albums, selectedAlbumId]);

  const loadObjetos = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchObjetosNfc();
      setObjetos(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar objetos NFC.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadObjetos();
  }, [loadObjetos]);

  const albumMap = useMemo(() => {
    const map = new Map<string, Album>();
    for (const a of albums) map.set(a.id, a);
    return map;
  }, [albums]);

  const filteredObjetos = useMemo(() => {
    if (filterAlbumId === 'all') return objetos;
    return objetos.filter((o) => o.conteudo_id === filterAlbumId);
  }, [objetos, filterAlbumId]);

  const handleQuantidadeChange = (nextRaw: number) => {
    const next = Math.max(1, Math.min(50, Math.round(nextRaw || 1)));
    setQuantidade(next);
    setRotulos((prev) => {
      const copy = prev.slice(0, next);
      while (copy.length < next) copy.push('');
      return copy;
    });
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAlbumId) {
      setError('Selecione um conteúdo antes de gerar objetos.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      await createObjetosNfc(selectedAlbumId, rotulos);
      setQuantidade(1);
      setRotulos(['']);
      await loadObjetos();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar objetos NFC.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async (obj: ObjetoNfc) => {
    try {
      await navigator.clipboard.writeText(buildObjetoUrl(obj.codigo));
      setCopiedId(obj.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleStatus = async (obj: ObjetoNfc) => {
    const nextStatus = obj.status === 'ativo' ? 'desativado' : 'ativo';
    setBusyId(obj.id);
    setError(null);
    try {
      await updateObjetoNfcStatus(obj.id, nextStatus);
      setObjetos((prev) =>
        prev.map((item) => (item.id === obj.id ? { ...item, status: nextStatus } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintList = () => {
    const printWin = window.open('', '_blank', 'width=820,height=640');
    if (!printWin) return;

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rows = filteredObjetos
      .map((obj) => {
        const album = albumMap.get(obj.conteudo_id);
        const url = buildObjetoUrl(obj.codigo);
        return `
          <tr>
            <td><strong>${escapeHtml(obj.codigo)}</strong></td>
            <td>${escapeHtml(obj.rotulo || '-')}</td>
            <td>${escapeHtml(album?.title || '-')}</td>
            <td>${escapeHtml(obj.status)}</td>
            <td style="font-size:11px;word-break:break-all;">${escapeHtml(url)}</td>
          </tr>`;
      })
      .join('');

    printWin.document.write(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Lista de Objetos NFC</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 24px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
    th { background: #f3f4f6; }
  </style>
</head>
<body>
  <h1>Lista de Objetos NFC (${filteredObjetos.length})</h1>
  <table>
    <thead>
      <tr>
        <th>Código</th>
        <th>Rótulo</th>
        <th>Conteúdo</th>
        <th>Status</th>
        <th>URL</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Objetos NFC (Códigos Únicos)
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Gere códigos individuais por etiqueta física. Desativar um objeto não afeta os demais.
          </p>
        </div>

        <button
          type="button"
          onClick={handlePrintList}
          disabled={filteredObjetos.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-white/15 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
        >
          <Printer className="w-4 h-4" />
          Imprimir lista
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Formulário simples para gerar objetos */}
      <form
        onSubmit={handleGenerate}
        className="bg-[#181818] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <h2 className="font-display text-base font-bold text-white">Gerar novos objetos</h2>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-8">
            <label htmlFor="obj-album" className="block text-xs font-semibold text-neutral-300 mb-1.5">
              Conteúdo (álbum)
            </label>
            <select
              id="obj-album"
              value={selectedAlbumId}
              onChange={(e) => setSelectedAlbumId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
            >
              {albums.length === 0 ? (
                <option value="">Nenhum álbum cadastrado</option>
              ) : (
                albums.map((alb) => (
                  <option key={alb.id} value={alb.id}>
                    {alb.title} — {alb.artist} ({alb.status === 'published' ? 'Publicado' : 'Rascunho'})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="obj-qty" className="block text-xs font-semibold text-neutral-300 mb-1.5">
              Quantidade (máx. 50)
            </label>
            <input
              id="obj-qty"
              type="number"
              min={1}
              max={50}
              value={quantidade}
              onChange={(e) => handleQuantidadeChange(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-neutral-300">
            Rótulo de cada objeto (ex.: aluno, edição, lote)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {rotulos.map((value, idx) => (
              <input
                key={idx}
                type="text"
                value={value}
                onChange={(e) => {
                  const v = e.target.value;
                  setRotulos((prev) => prev.map((item, i) => (i === idx ? v : item)));
                }}
                placeholder={`Rótulo do objeto ${idx + 1}`}
                className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={generating || !selectedAlbumId}
          className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Gerar {quantidade === 1 ? '1 objeto' : `${quantidade} objetos`}
        </button>
      </form>

      {/* Filtro e lista de objetos */}
      <div className="bg-[#181818] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-white tabular-nums">
            Objetos cadastrados ({filteredObjetos.length})
          </p>
          <select
            value={filterAlbumId}
            onChange={(e) => setFilterAlbumId(e.target.value)}
            aria-label="Filtrar objetos por conteúdo"
            className="h-9 px-3 rounded-lg bg-[#121212] border border-white/15 text-xs text-white focus:border-[#1DB954] focus:outline-none"
          >
            <option value="all">Todos os conteúdos</option>
            {albums.map((alb) => (
              <option key={alb.id} value={alb.id}>
                {alb.title}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center text-neutral-400">
            <Loader2 className="w-6 h-6 animate-spin text-[#1DB954]" />
          </div>
        ) : filteredObjetos.length === 0 ? (
          <p className="p-10 text-center text-sm text-neutral-400">
            Nenhum objeto gerado ainda.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {filteredObjetos.map((obj) => {
              const album = albumMap.get(obj.conteudo_id);
              const url = buildObjetoUrl(obj.codigo);
              const active = obj.status === 'ativo';
              return (
                <div
                  key={obj.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono-tabular font-bold text-sm text-white">
                        {obj.codigo}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          active ? 'text-[#1DB954]' : 'text-red-300'
                        }`}
                      >
                        {active ? 'Ativo' : 'Desativado'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-neutral-300 tabular-nums">
                        <Eye className="w-3.5 h-3.5 text-[#1DB954]" />
                        {obj.acessos} {obj.acessos === 1 ? 'acesso' : 'acessos'}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-400 truncate">
                      {obj.rotulo ? `${obj.rotulo} · ` : ''}
                      {album?.title || 'Conteúdo'}
                    </p>
                    <p className="text-xs font-mono-tabular text-neutral-300 break-all">{url}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(obj)}
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-xs font-bold cursor-pointer"
                    >
                      {copiedId === obj.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar URL
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === obj.id}
                      onClick={() => handleToggleStatus(obj)}
                      className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'border-red-500/30 text-red-300 hover:bg-red-500/10'
                          : 'border-[#1DB954]/40 text-[#1DB954] hover:bg-[#1DB954]/10'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {active ? 'Desativar' : 'Reativar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
