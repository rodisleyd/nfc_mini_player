import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileAudio,
  ImagePlus,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  addTrack,
  createAlbum,
  deleteTrack,
  fetchAdminAlbum,
  reorderTracks,
  updateAlbum,
  updateTrack,
  uploadMediaToStorage,
} from '../services/api';
import type { Album, AlbumStatus, CatalogOrigin, Track } from '../types';
import {
  buildNfcUrl,
  detectAudioDuration,
  formatDuration,
  slugifyText,
} from '../utils/format';
import { CoverImage } from './CoverImage';

interface AdminAlbumEditorProps {
  albumId: string | 'new';
  onNavigate: (path: string) => void;
  onSaved: () => void;
}

export function AdminAlbumEditor({
  albumId,
  onNavigate,
  onSaved,
}: AdminAlbumEditorProps) {
  const isNew = albumId === 'new';

  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Album fields
  const [currentId, setCurrentId] = useState<string | null>(isNew ? null : albumId);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [originalSlug, setOriginalSlug] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [description, setDescription] = useState('');
  const [releaseYear, setReleaseYear] = useState(String(new Date().getFullYear()));
  const [genre, setGenre] = useState('');
  const [editionNumber, setEditionNumber] = useState('');
  const [credits, setCredits] = useState('');
  const [production, setProduction] = useState('');
  const [creativeProcess, setCreativeProcess] = useState('');
  const [price, setPrice] = useState('');
  const [buyUrl, setBuyUrl] = useState('');
  const [artistBio, setArtistBio] = useState('');
  const [showInStore, setShowInStore] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [catalogOrigin, setCatalogOrigin] = useState<CatalogOrigin>('own');
  const [status, setStatus] = useState<AlbumStatus>('draft');

  // Cover upload state
  const [coverProgress, setCoverProgress] = useState<number | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  // Tracks state
  const [tracks, setTracks] = useState<Track[]>([]);
  const [copiedNfc, setCopiedNfc] = useState(false);

  // Add Track form
  const [showAddTrack, setShowAddTrack] = useState(false);
  const [newTrackTitle, setNewTrackTitle] = useState('');
  const [newTrackAudioUrl, setNewTrackAudioUrl] = useState('');
  const [newTrackDuration, setNewTrackDuration] = useState(0);
  const [newTrackLyrics, setNewTrackLyrics] = useState('');
  const [newTrackCredits, setNewTrackCredits] = useState('');
  const [newTrackUploadPct, setNewTrackUploadPct] = useState<number | null>(null);
  const [newTrackError, setNewTrackError] = useState<string | null>(null);
  const [savingTrack, setSavingTrack] = useState(false);

  // Edit Track inline modal
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [editUploadPct, setEditUploadPct] = useState<number | null>(null);
  const [editTrackError, setEditTrackError] = useState<string | null>(null);
  const [confirmDeleteTrackId, setConfirmDeleteTrackId] = useState<string | null>(null);

  // Inline test playback inside dashboard
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (isNew) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchAdminAlbum(albumId)
      .then((alb) => {
        if (cancelled) return;
        setCurrentId(alb.id);
        setTitle(alb.title);
        setArtist(alb.artist);
        setSlug(alb.slug);
        setOriginalSlug(alb.slug);
        setSlugTouched(true);
        setCoverUrl(alb.cover_url || '');
        setDescription(alb.description || '');
        setReleaseYear(alb.release_year || '');
        setGenre(alb.genre || '');
        setEditionNumber(alb.edition_number || '');
        setCredits(alb.credits || '');
        setProduction(alb.production || '');
        setCreativeProcess(alb.creative_process || '');
        setPrice(alb.price || '');
        setBuyUrl(alb.buy_url || '');
        setArtistBio(alb.artist_bio || '');
        setShowInStore(alb.show_in_store !== false);
        setIsFeatured(Boolean(alb.is_featured));
        setCatalogOrigin(alb.catalog_origin === 'partner' ? 'partner' : 'own');
        setStatus(alb.status);
        setTracks(alb.tracks || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar álbum.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [albumId, isNew]);

  useEffect(() => {
    if (!slugTouched && !currentId && title) {
      setSlug(slugifyText(title));
    }
  }, [title, slugTouched, currentId]);

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverError(null);
    setCoverProgress(1);
    try {
      const { url } = await uploadMediaToStorage('covers', file, (pct) => setCoverProgress(pct));
      setCoverUrl(url);
      setCoverProgress(null);
    } catch (err) {
      setCoverProgress(null);
      setCoverError(err instanceof Error ? err.message : 'Erro ao enviar capa.');
    }
  };

  const handleSaveAlbum = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!title.trim() || !artist.trim()) {
      setError('Informe o título do álbum e o nome do artista.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        artist: artist.trim(),
        slug: slug.trim() || slugifyText(title),
        cover_url: coverUrl.trim(),
        description: description.trim(),
        release_year: releaseYear.trim(),
        genre: genre.trim(),
        edition_number: editionNumber.trim(),
        credits: credits.trim(),
        production: production.trim(),
        creative_process: creativeProcess.trim(),
        price: price.trim(),
        buy_url: buyUrl.trim(),
        artist_bio: artistBio.trim(),
        show_in_store: showInStore,
        is_featured: isFeatured,
        catalog_origin: catalogOrigin,
        status,
      };

      const savedAlbum = currentId
        ? await updateAlbum(currentId, payload)
        : await createAlbum(payload);

      setCurrentId(savedAlbum.id);
      setSlug(savedAlbum.slug);
      setOriginalSlug(savedAlbum.slug);
      setSlugTouched(true);
      onSaved();

      if (isNew) {
        setSuccessMsg('Álbum criado! Agora você pode adicionar as faixas MP3 abaixo.');
        onNavigate(`/admin/albums/${savedAlbum.id}`);
      } else {
        setSuccessMsg('Alterações salvas com sucesso.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar álbum.');
    } finally {
      setSaving(false);
    }
  };

  const handleNewAudioFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewTrackError(null);
    setNewTrackUploadPct(1);

    if (!newTrackTitle.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
      setNewTrackTitle(cleanName);
    }

    try {
      const [detectedDur, uploadRes] = await Promise.all([
        detectAudioDuration(file),
        uploadMediaToStorage('audio', file, (pct) => setNewTrackUploadPct(pct)),
      ]);
      setNewTrackAudioUrl(uploadRes.url);
      if (detectedDur > 0) setNewTrackDuration(detectedDur);
      setNewTrackUploadPct(null);
    } catch (err) {
      setNewTrackUploadPct(null);
      setNewTrackError(err instanceof Error ? err.message : 'Erro ao enviar áudio.');
    }
  };

  const handleAddTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentId) return;
    setNewTrackError(null);

    if (!newTrackTitle.trim() || !newTrackAudioUrl) {
      setNewTrackError('Informe o título e envie o arquivo MP3 da faixa.');
      return;
    }

    setSavingTrack(true);
    try {
      const track = await addTrack(currentId, {
        title: newTrackTitle.trim(),
        audio_url: newTrackAudioUrl,
        duration: newTrackDuration,
        lyrics: newTrackLyrics.trim(),
        credits: newTrackCredits.trim(),
      });
      setTracks((prev) => [...prev, track]);
      setNewTrackTitle('');
      setNewTrackAudioUrl('');
      setNewTrackDuration(0);
      setNewTrackLyrics('');
      setNewTrackCredits('');
      setShowAddTrack(false);
      onSaved();
    } catch (err) {
      setNewTrackError(err instanceof Error ? err.message : 'Erro ao salvar faixa.');
    } finally {
      setSavingTrack(false);
    }
  };

  const handleReplaceTrackAudio = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingTrack) return;
    setEditTrackError(null);
    setEditUploadPct(1);
    try {
      const [detectedDur, uploadRes] = await Promise.all([
        detectAudioDuration(file),
        uploadMediaToStorage('audio', file, (pct) => setEditUploadPct(pct)),
      ]);
      setEditingTrack({
        ...editingTrack,
        audio_url: uploadRes.url,
        duration: detectedDur > 0 ? detectedDur : editingTrack.duration,
      });
      setEditUploadPct(null);
    } catch (err) {
      setEditUploadPct(null);
      setEditTrackError(err instanceof Error ? err.message : 'Erro ao substituir arquivo.');
    }
  };

  const handleSaveEditedTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTrack) return;
    setEditTrackError(null);

    if (!editingTrack.title.trim()) {
      setEditTrackError('O título da música é obrigatório.');
      return;
    }

    try {
      const updated = await updateTrack(editingTrack.id, {
        title: editingTrack.title.trim(),
        audio_url: editingTrack.audio_url,
        duration: editingTrack.duration,
        lyrics: editingTrack.lyrics,
        credits: editingTrack.credits,
      });
      setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setEditingTrack(null);
      onSaved();
    } catch (err) {
      setEditTrackError(err instanceof Error ? err.message : 'Erro ao salvar faixa.');
    }
  };

  const moveTrack = async (index: number, direction: -1 | 1) => {
    if (!currentId) return;
    const target = index + direction;
    if (target < 0 || target >= tracks.length) return;

    const reordered = [...tracks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updatedLocal = reordered.map((t, i) => ({ ...t, track_number: i + 1 }));
    setTracks(updatedLocal);

    try {
      const nextTracks = await reorderTracks(
        currentId,
        updatedLocal.map((t) => t.id)
      );
      if (Array.isArray(nextTracks) && nextTracks.length > 0) {
        setTracks(nextTracks);
      }
    } catch {
      // Keep local order on transient failure
    }
  };

  const handleDeleteTrack = async (trackId: string) => {
    try {
      await deleteTrack(trackId);
      setTracks((prev) =>
        prev
          .filter((t) => t.id !== trackId)
          .map((t, i) => ({ ...t, track_number: i + 1 }))
      );
      setConfirmDeleteTrackId(null);
      if (previewPlayingId === trackId) {
        previewAudioRef.current?.pause();
        setPreviewPlayingId(null);
      }
      onSaved();
    } catch {
      // Ignore
    }
  };

  const toggleTrackPreview = (track: Track) => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (previewPlayingId === track.id) {
      audio.pause();
      setPreviewPlayingId(null);
    } else {
      audio.src = track.audio_url;
      audio.play().catch(() => { });
      setPreviewPlayingId(track.id);
    }
  };

  const copyNfcLink = async () => {
    if (!slug) return;
    try {
      await navigator.clipboard.writeText(buildNfcUrl(slug));
      setCopiedNfc(true);
      setTimeout(() => setCopiedNfc(false), 2000);
    } catch {
      // Ignore
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center text-neutral-400">
        <Loader2 className="w-8 h-8 text-[#1DB954] animate-spin mb-3" />
        <p className="text-sm">Carregando dados do álbum...</p>
      </div>
    );
  }

  const nfcPreviewUrl = slug ? buildNfcUrl(slug) : '';
  const slugChangedAfterPublish = Boolean(currentId && originalSlug && slug !== originalSlug && status === 'published');

  return (
    <div className="space-y-8">
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewPlayingId(null)}
        onError={() => setPreviewPlayingId(null)}
      />

      {/* Editor Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/admin/albums')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-white/10 hover:bg-white/5 text-neutral-300 cursor-pointer"
            aria-label="Voltar para álbuns"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              {currentId ? title || 'Editar Álbum' : 'Novo Álbum Mini CD'}
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {currentId
                ? 'Atualize capa, músicas, letras e ficha técnica sem mudar o link NFC.'
                : 'Preencha os dados principais para gerar o endereço NFC exclusivo.'}
            </p>
          </div>
        </div>

        {currentId && slug && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={copyNfcLink}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-white/15 hover:border-white/30 text-xs font-medium text-neutral-200 cursor-pointer"
            >
              {copiedNfc ? <Check className="w-4 h-4 text-[#1DB954]" /> : <Copy className="w-4 h-4" />}
              {copiedNfc ? 'Link NFC copiado' : 'Copiar URL NFC'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate(`/album/${slug}`)}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              Visualizar Tocador
            </button>
          </div>
        )}
      </div>

      {/* Album Form */}
      <form onSubmit={handleSaveAlbum} className="bg-[#181818] border border-white/10 rounded-2xl p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Cover Upload Column */}
          <div className="lg:col-span-4 space-y-3">
            <label className="block text-xs font-semibold text-neutral-300">
              Capa principal do álbum
            </label>
            <div className="aspect-square w-full max-w-[280px] rounded-xl overflow-hidden border border-white/10 bg-[#121212]">
              <CoverImage
                src={coverUrl}
                alt={title || 'Pré-visualização da capa'}
                title={title || 'Pré-visualização'}
                className="w-full h-full"
              />
            </div>

            {coverProgress !== null && (
              <div className="max-w-[280px] space-y-1.5">
                <div className="flex justify-between text-xs text-neutral-400 tabular-nums">
                  <span>Enviando capa...</span>
                  <span>{coverProgress}%</span>
                </div>
                <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1DB954] transition-all"
                    style={{ width: `${coverProgress}%` }}
                  />
                </div>
              </div>
            )}

            {coverError && (
              <p className="text-xs text-red-300 max-w-[280px]">{coverError}</p>
            )}

            <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer transition-colors">
              <ImagePlus className="w-4 h-4 text-[#1DB954]" />
              {coverUrl ? 'Substituir imagem da capa' : 'Enviar imagem (JPG, PNG, WebP)'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleCoverUpload}
                className="sr-only"
              />
            </label>
            <p className="text-[11px] text-neutral-500">
              Recomendado: imagem quadrada (1:1), até 10 MB.
            </p>
          </div>

          {/* Fields Column */}
          <div className="lg:col-span-8 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="alb-title" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Título do álbum *
                </label>
                <input
                  id="alb-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Horizontes de Vidro"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="alb-artist" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Nome do artista *
                </label>
                <input
                  id="alb-artist"
                  type="text"
                  required
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="Ex: Clara Mendes"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>
            </div>

            {/* NFC Permanent Slug */}
            <div className="p-4 rounded-xl bg-[#141414] border border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="alb-slug" className="text-xs font-semibold text-neutral-300">
                  Identificador NFC (URL permanente)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-neutral-400">Status:</span>
                  <button
                    type="button"
                    onClick={() => setStatus((s) => (s === 'published' ? 'draft' : 'published'))}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${status === 'published'
                        ? 'bg-[#1DB954]/20 text-[#1DB954] border border-[#1DB954]/40'
                        : 'bg-white/10 text-neutral-300 border border-white/15'
                      }`}
                  >
                    {status === 'published' ? 'Publicado' : 'Rascunho'}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-500 font-mono-tabular hidden sm:inline">
                  /album/
                </span>
                <input
                  id="alb-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugifyText(e.target.value));
                  }}
                  placeholder="mini-cd-001"
                  className="flex-1 h-10 px-3 rounded-lg bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm font-mono-tabular text-white"
                />
              </div>

              {nfcPreviewUrl && (
                <p className="text-xs text-neutral-400 font-mono-tabular break-all">
                  Endereço para gravar no NFC: <span className="text-neutral-200">{nfcPreviewUrl}</span>
                </p>
              )}

              {slugChangedAfterPublish && (
                <p className="text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Atenção: alterar o identificador após gravar etiquetas NFC físicas fará as etiquetas antigas apontarem para o endereço anterior.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="alb-year" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Ano de lançamento
                </label>
                <input
                  id="alb-year"
                  type="text"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  placeholder="2026"
                  className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="alb-genre" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Gênero musical
                </label>
                <input
                  id="alb-genre"
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  placeholder="MPB / Indie"
                  className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="alb-edition" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Identificação da edição
                </label>
                <input
                  id="alb-edition"
                  type="text"
                  value={editionNumber}
                  onChange={(e) => setEditionNumber(e.target.value)}
                  placeholder="Edição #001"
                  className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="alb-desc" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                Descrição do álbum
              </label>
              <textarea
                id="alb-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Conte a história e a proposta desta edição colecionável..."
                className="w-full p-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="alb-credits" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Créditos de composição
                </label>
                <textarea
                  id="alb-credits"
                  rows={2}
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  placeholder="Compositores, instrumentistas..."
                  className="w-full p-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="alb-production" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Produção musical
                </label>
                <textarea
                  id="alb-production"
                  rows={2}
                  value={production}
                  onChange={(e) => setProduction(e.target.value)}
                  placeholder="Estúdio, mixagem, masterização..."
                  className="w-full p-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="alb-creative" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                Processo criativo (Encarte digital)
              </label>
              <textarea
                id="alb-creative"
                rows={2}
                value={creativeProcess}
                onChange={(e) => setCreativeProcess(e.target.value)}
                placeholder="Curiosidades da gravação ou notas para os colecionadores..."
                className="w-full p-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
              />
            </div>

            {/* Vitrine, Venda e Release do Artista */}
            <div className="p-4 rounded-xl bg-[#141414] border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#1DB954] uppercase tracking-wider">
                  Vitrine, Venda e Banner Rotativo
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showInStore}
                      onChange={(e) => setShowInStore(e.target.checked)}
                      className="w-4 h-4 accent-[#1DB954]"
                    />
                    Exibir na vitrine pública
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="w-4 h-4 accent-[#1DB954]"
                    />
                    Destaque no banner principal
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="alb-origin" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Origem na vitrine
                  </label>
                  <select
                    id="alb-origin"
                    value={catalogOrigin}
                    onChange={(e) => setCatalogOrigin(e.target.value as CatalogOrigin)}
                    className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  >
                    <option value="own">Produção Própria</option>
                    <option value="partner">Artista Parceiro</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="alb-price" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Preço de venda
                  </label>
                  <input
                    id="alb-price"
                    type="text"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="Ex: R$ 49,90"
                    className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="alb-buy-url" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Link de compra (Checkout / WhatsApp)
                  </label>
                  <input
                    id="alb-buy-url"
                    type="url"
                    value={buyUrl}
                    onChange={(e) => setBuyUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-10 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="alb-artist-bio" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Release do Artista (exibido na vitrine)
                </label>
                <textarea
                  id="alb-artist-bio"
                  rows={2}
                  value={artistBio}
                  onChange={(e) => setArtistBio(e.target.value)}
                  placeholder="Biografia resumida do artista ou banda para quem visitar a vitrine..."
                  className="w-full p-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 text-xs text-[#1DB954] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/admin/albums')}
            className="px-5 py-2.5 min-h-[44px] rounded-xl border border-white/15 hover:bg-white/5 text-sm font-medium text-neutral-300 cursor-pointer"
          >
            Voltar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {currentId ? 'Salvar Alterações' : 'Criar Álbum e Continuar'}
          </button>
        </div>
      </form>

      {/* ==================== TRACK MANAGER SECTION ==================== */}
      {currentId ? (
        <section className="bg-[#181818] border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Music className="w-5 h-5 text-[#1DB954]" />
                Faixas e Letras ({tracks.length})
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Envie arquivos MP3, cadastre as letras e ajuste a ordem das músicas do Mini CD.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddTrack((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showAddTrack ? 'Fechar formulário' : 'Adicionar Música'}
            </button>
          </div>

          {/* Add Track Form */}
          {showAddTrack && (
            <form
              onSubmit={handleAddTrack}
              className="p-5 rounded-xl bg-[#141414] border border-white/10 space-y-4"
            >
              <h3 className="text-sm font-bold text-white">Nova faixa MP3</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Arquivo de áudio (MP3) *
                  </label>
                  <label className="flex items-center gap-3 px-4 h-11 rounded-xl bg-[#121212] border border-dashed border-white/25 hover:border-[#1DB954] text-xs text-neutral-300 cursor-pointer transition-colors">
                    <Upload className="w-4 h-4 text-[#1DB954] shrink-0" />
                    <span className="truncate">
                      {newTrackAudioUrl
                        ? 'Áudio enviado com sucesso (clique para trocar)'
                        : 'Selecionar arquivo MP3...'}
                    </span>
                    <input
                      type="file"
                      accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,.mp3,.wav"
                      onChange={handleNewAudioFile}
                      className="sr-only"
                    />
                  </label>

                  {newTrackUploadPct !== null && (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between text-[11px] text-neutral-400 tabular-nums">
                        <span>Enviando áudio...</span>
                        <span>{newTrackUploadPct}%</span>
                      </div>
                      <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#1DB954] transition-all"
                          style={{ width: `${newTrackUploadPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="new-track-title" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Título da música *
                  </label>
                  <input
                    id="new-track-title"
                    type="text"
                    required
                    value={newTrackTitle}
                    onChange={(e) => setNewTrackTitle(e.target.value)}
                    placeholder="Nome da faixa"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="new-track-credits" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Créditos opcionais da faixa
                  </label>
                  <input
                    id="new-track-credits"
                    type="text"
                    value={newTrackCredits}
                    onChange={(e) => setNewTrackCredits(e.target.value)}
                    placeholder="Ex: Voz e violão por Clara Mendes"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="new-track-dur" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Duração (segundos)
                  </label>
                  <input
                    id="new-track-dur"
                    type="number"
                    min={0}
                    value={newTrackDuration}
                    onChange={(e) => setNewTrackDuration(Number(e.target.value))}
                    className="w-full h-10 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="new-track-lyrics" className="block text-xs font-semibold text-neutral-300 mb-1.5">
                  Letra da música (opcional)
                </label>
                <textarea
                  id="new-track-lyrics"
                  rows={4}
                  value={newTrackLyrics}
                  onChange={(e) => setNewTrackLyrics(e.target.value)}
                  placeholder="Cole ou digite a letra para o público acompanhar no smartphone..."
                  className="w-full p-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                />
              </div>

              {newTrackError && (
                <p className="text-xs text-red-300">{newTrackError}</p>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddTrack(false)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-neutral-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTrack || newTrackUploadPct !== null}
                  className="px-5 py-2 rounded-lg bg-[#1DB954] text-[#0B0B0B] text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {savingTrack ? 'Adicionando...' : 'Salvar Faixa'}
                </button>
              </div>
            </form>
          )}

          {/* Track List */}
          {tracks.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-white/10 rounded-xl">
              <FileAudio className="w-10 h-10 text-neutral-600 mx-auto mb-2.5" />
              <p className="text-sm font-medium text-neutral-300">Nenhuma música adicionada</p>
              <p className="text-xs text-neutral-500 mt-1">
                Clique em "Adicionar Música" para enviar os arquivos MP3 deste álbum.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10 border border-white/10 rounded-xl overflow-hidden">
              {tracks.map((track, idx) => (
                <div key={track.id} className="bg-[#151515] hover:bg-[#1A1A1A] transition-colors">
                  <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-6 text-center font-mono-tabular text-xs text-neutral-500">
                        {track.track_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleTrackPreview(track)}
                        aria-label={previewPlayingId === track.id ? 'Pausar prévia' : 'Ouvir prévia'}
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#1DB954] hover:text-[#0B0B0B] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        {previewPlayingId === track.id ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{track.title}</p>
                        <p className="text-xs text-neutral-400 truncate">
                          <span className="font-mono-tabular">{formatDuration(track.duration)}</span>
                          {track.lyrics ? ' · Com letra' : ' · Sem letra'}
                          {track.credits ? ` · ${track.credits}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveTrack(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Mover faixa para cima"
                        className="w-9 h-9 rounded-lg border border-white/10 hover:bg-white/10 flex items-center justify-center text-neutral-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTrack(idx, 1)}
                        disabled={idx === tracks.length - 1}
                        aria-label="Mover faixa para baixo"
                        className="w-9 h-9 rounded-lg border border-white/10 hover:bg-white/10 flex items-center justify-center text-neutral-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTrack(editingTrack?.id === track.id ? null : { ...track })
                        }
                        className="px-3 h-9 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-medium text-neutral-200 cursor-pointer"
                      >
                        {editingTrack?.id === track.id ? 'Fechar' : 'Editar'}
                      </button>

                      {confirmDeleteTrackId === track.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteTrack(track.id)}
                          className="px-3 h-9 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTrackId(track.id)}
                          aria-label="Excluir faixa"
                          className="w-9 h-9 rounded-lg border border-white/10 hover:border-red-500/40 hover:text-red-400 flex items-center justify-center text-neutral-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Edit Track Panel */}
                  {editingTrack?.id === track.id && (
                    <form
                      onSubmit={handleSaveEditedTrack}
                      className="px-4 pb-4 pt-2 border-t border-white/10 bg-[#121212] space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                            Título da música
                          </label>
                          <input
                            type="text"
                            required
                            value={editingTrack.title}
                            onChange={(e) =>
                              setEditingTrack({ ...editingTrack, title: e.target.value })
                            }
                            className="w-full h-10 px-3 rounded-lg bg-[#181818] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                            Substituir arquivo MP3
                          </label>
                          <label className="flex items-center gap-2 px-3 h-10 rounded-lg bg-[#181818] border border-white/15 hover:border-[#1DB954] text-xs text-neutral-300 cursor-pointer">
                            <Upload className="w-4 h-4 text-[#1DB954] shrink-0" />
                            <span className="truncate">Enviar novo áudio...</span>
                            <input
                              type="file"
                              accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,.mp3,.wav"
                              onChange={handleReplaceTrackAudio}
                              className="sr-only"
                            />
                          </label>
                          {editUploadPct !== null && (
                            <p className="text-[11px] text-[#1DB954] mt-1 tabular-nums">
                              Enviando: {editUploadPct}%
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                          Créditos da faixa
                        </label>
                        <input
                          type="text"
                          value={editingTrack.credits}
                          onChange={(e) =>
                            setEditingTrack({ ...editingTrack, credits: e.target.value })
                          }
                          className="w-full h-10 px-3 rounded-lg bg-[#181818] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                          Letra da música
                        </label>
                        <textarea
                          rows={4}
                          value={editingTrack.lyrics}
                          onChange={(e) =>
                            setEditingTrack({ ...editingTrack, lyrics: e.target.value })
                          }
                          className="w-full p-3 rounded-lg bg-[#181818] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                        />
                      </div>

                      {editTrackError && (
                        <p className="text-xs text-red-300">{editTrackError}</p>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTrack(null)}
                          className="px-3.5 py-2 rounded-lg border border-white/15 text-xs text-neutral-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={editUploadPct !== null}
                          className="px-4 py-2 rounded-lg bg-[#1DB954] text-[#0B0B0B] text-xs font-bold cursor-pointer"
                        >
                          Salvar Faixa
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="p-5 rounded-xl bg-[#161616] border border-white/10 text-xs text-neutral-400">
          Salve as informações principais do álbum acima para liberar o envio das faixas MP3 e letras.
        </div>
      )}
    </div>
  );
}
