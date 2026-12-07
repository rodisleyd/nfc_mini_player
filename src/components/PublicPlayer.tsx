import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  Disc3,
  FileText,
  Info,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchAlbumBySlug, trackAlbumAccess } from '../services/api';
import type { Album, Track } from '../types';
import { buildNfcUrl, formatDuration, formatTotalDuration } from '../utils/format';
import { CoverImage } from './CoverImage';

interface PublicPlayerProps {
  slug: string;
  isAdmin: boolean;
  onNavigate: (path: string) => void;
}

type DetailTab = 'tracks' | 'lyrics' | 'info';
type RepeatMode = 'off' | 'all' | 'one';

export function PublicPlayer({ slug, isAdmin, onNavigate }: PublicPlayerProps) {
  const [album, setAlbum] = useState<Album | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);

  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [activeTab, setActiveTab] = useState<DetailTab>('tracks');
  const [desktopSideTab, setDesktopSideTab] = useState<'lyrics' | 'info'>('lyrics');
  const [copiedLink, setCopiedLink] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shouldPlayOnLoadRef = useRef(false);
  const trackedSlugRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFoundError(null);
    setIsPlaying(false);
    setCurrentTrackIndex(0);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);

    fetchAlbumBySlug(slug, isAdmin)
      .then((loadedAlbum) => {
        if (!cancelled) {
          setAlbum(loadedAlbum);
          const firstDuration = loadedAlbum.tracks?.[0]?.duration || 0;
          setDuration(firstDuration);
          if (loadedAlbum.status === 'published' && trackedSlugRef.current !== loadedAlbum.slug) {
            trackedSlugRef.current = loadedAlbum.slug;
            void trackAlbumAccess(loadedAlbum.slug);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAlbum(null);
          setNotFoundError(err instanceof Error ? err.message : 'Não foi possível abrir o álbum.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, isAdmin]);

  const tracks: Track[] = useMemo(() => album?.tracks || [], [album]);
  const currentTrack: Track | undefined = tracks[currentTrackIndex];
  const totalAlbumDuration = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.duration || 0), 0),
    [tracks]
  );

  // Sync volume with audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Load new track source when track changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    setAudioError(null);
    setCurrentTime(0);
    setDuration(currentTrack.duration || 0);
    audio.src = currentTrack.audio_url;
    audio.load();

    if (shouldPlayOnLoadRef.current) {
      shouldPlayOnLoadRef.current = false;
      setIsBuffering(true);
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setAudioError('Toque no botão Play para iniciar a reprodução neste navegador.');
        });
    }
  }, [currentTrack]);

  // Update browser tab title cleanly while listening
  useEffect(() => {
    if (album && currentTrack) {
      document.title = `${currentTrack.title} · ${album.artist} — NFC Mini Player`;
    } else if (album) {
      document.title = `${album.title} — NFC Mini Player`;
    }
    return () => {
      document.title = 'NFC Mini Player — Álbuns Musicais Colecionáveis';
    };
  }, [album, currentTrack]);

  const selectAndPlayTrack = (index: number) => {
    if (index < 0 || index >= tracks.length) return;
    if (index === currentTrackIndex) {
      togglePlayPause();
      return;
    }
    shouldPlayOnLoadRef.current = true;
    setCurrentTrackIndex(index);
  };

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      setAudioError(null);
      setIsBuffering(true);
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setAudioError('Não foi possível reproduzir este áudio. Verifique a conexão e tente novamente.');
        });
    }
  };

  const handleNext = (autoAdvance = false) => {
    if (tracks.length === 0) return;

    if (autoAdvance && repeatMode === 'one') {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
      return;
    }

    if (shuffle && tracks.length > 1) {
      let nextIdx = currentTrackIndex;
      while (nextIdx === currentTrackIndex) {
        nextIdx = Math.floor(Math.random() * tracks.length);
      }
      shouldPlayOnLoadRef.current = true;
      setCurrentTrackIndex(nextIdx);
      return;
    }

    if (currentTrackIndex < tracks.length - 1) {
      shouldPlayOnLoadRef.current = true;
      setCurrentTrackIndex(currentTrackIndex + 1);
    } else if (repeatMode === 'all' || !autoAdvance) {
      shouldPlayOnLoadRef.current = true;
      setCurrentTrackIndex(0);
    } else {
      setIsPlaying(false);
      setCurrentTime(0);
    }
  };

  const handlePrev = () => {
    if (tracks.length === 0) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const prevIdx = currentTrackIndex > 0 ? currentTrackIndex - 1 : tracks.length - 1;
    shouldPlayOnLoadRef.current = true;
    setCurrentTrackIndex(prevIdx);
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const cycleRepeat = () => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  const handleShare = async () => {
    if (!album) return;
    const url = buildNfcUrl(album.slug);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${album.title} — ${album.artist}`,
          text: `Ouça o Mini CD "${album.title}" no NFC Mini Player`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const effectiveDuration = duration > 0 ? duration : currentTrack?.duration || 0;
  const progressPercent =
    effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const volumePercent = isMuted ? 0 : Math.round(volume * 100);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center p-6">
        <Loader2 className="w-10 h-10 text-[#1DB954] animate-spin mb-4" />
        <p className="text-base font-medium text-neutral-200">Abrindo seu Mini CD...</p>
        <p className="text-sm text-neutral-500 mt-1">Carregando faixas e encarte digital</p>
      </div>
    );
  }

  if (notFoundError || !album) {
    return (
      <div className="min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[#181818] border border-white/10 rounded-2xl p-8">
          <Disc3 className="w-12 h-12 text-neutral-500 mx-auto mb-4" />
          <h1 className="font-display text-xl font-bold text-white">Álbum indisponível</h1>
          <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
            {notFoundError || 'Não encontramos um álbum publicado para este endereço NFC.'}
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-5 py-3 min-h-[44px] rounded-full bg-[#1DB954] text-[#0B0B0B] text-sm font-semibold cursor-pointer"
            >
              Ver álbuns publicados
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="px-5 py-3 min-h-[44px] rounded-full border border-white/15 text-neutral-200 text-sm font-medium cursor-pointer"
            >
              Painel Administrativo
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasInfo = Boolean(
    album.description ||
      album.release_year ||
      album.genre ||
      album.credits ||
      album.production ||
      album.creative_process ||
      album.edition_number
  );

  return (
    <div className="min-h-screen bg-[#121212] text-[#F5F5F5] flex flex-col">
      {/* Persistent Audio Element */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onEnded={() => handleNext(true)}
        onError={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setAudioError('Erro ao carregar o arquivo de áudio desta faixa.');
        }}
      />

      {/* Draft Admin Preview Banner */}
      {album.status === 'draft' && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 flex items-center justify-between gap-4 text-xs sm:text-sm text-amber-200">
          <span>
            Modo de pré-visualização: este álbum está salvo como <strong>Rascunho</strong> e oculto ao público.
          </span>
          <button
            type="button"
            onClick={() => onNavigate(`/admin/albums/${album.id}`)}
            className="px-3 py-1.5 rounded-md bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Voltar ao Editor
          </button>
        </div>
      )}

      {/* ==================== MOBILE PLAYER VIEW (< lg) ==================== */}
      <div className="lg:hidden flex flex-col flex-1 pb-10">
        {/* Compact Mobile Top Bar (matches Ref 1 & 2) */}
        <header className="sticky top-0 z-20 bg-[#121212]/90 backdrop-blur-md px-3 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            aria-label="Voltar para a coleção"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="min-w-0 text-center">
            <p className="text-[11px] font-medium tracking-wider text-neutral-400 uppercase">
              Tocando do Mini CD
            </p>
            <p className="text-sm font-semibold text-white truncate">{album.title}</p>
          </div>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Compartilhar link do álbum"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            {copiedLink ? <Check className="w-5 h-5 text-[#1DB954]" /> : <Share2 className="w-5 h-5" />}
          </button>
        </header>

        <div className="px-5 pt-3 flex-1 flex flex-col max-w-md w-full mx-auto">
          {/* Dominant Album Cover */}
          <div className="relative w-full aspect-square max-w-[340px] mx-auto rounded-xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.65)] border border-white/10">
            <CoverImage
              src={album.cover_url}
              alt={`Capa de ${album.title}`}
              title={album.title}
              className="w-full h-full"
              spinning={isPlaying}
            />
          </div>

          {/* Track Title & Artist */}
          <div className="mt-6 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-bold text-white truncate">
                {currentTrack ? currentTrack.title : album.title}
              </h1>
              <p className="text-base text-neutral-300 truncate mt-0.5">{album.artist}</p>
            </div>
            {currentTrack?.lyrics && (
              <button
                type="button"
                onClick={() => setActiveTab((prev) => (prev === 'lyrics' ? 'tracks' : 'lyrics'))}
                className={`min-h-[44px] px-3.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  activeTab === 'lyrics'
                    ? 'bg-[#1DB954] border-[#1DB954] text-[#0B0B0B]'
                    : 'border-white/15 text-neutral-200 hover:bg-white/10'
                }`}
              >
                <FileText className="w-4 h-4" />
                Letra
              </button>
            )}
          </div>

          {audioError && (
            <div className="mt-3 px-3.5 py-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{audioError}</span>
            </div>
          )}

          {/* Progress Scrubber */}
          <div className="mt-5">
            <input
              type="range"
              aria-label="Progresso da música"
              min={0}
              max={effectiveDuration || 100}
              step={0.5}
              value={Math.min(currentTime, effectiveDuration || 100)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              disabled={!currentTrack}
              style={{
                background: `linear-gradient(to right, #1DB954 ${progressPercent}%, rgba(255,255,255,0.18) ${progressPercent}%)`,
              }}
              className="w-full nfc-range h-1.5 rounded-full"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-neutral-400 font-mono-tabular">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(effectiveDuration)}</span>
            </div>
          </div>

          {/* Primary Transport Controls (matches Ref 1 & 2) */}
          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShuffle((s) => !s)}
              aria-label="Ordem aleatória"
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer transition-colors ${
                shuffle ? 'text-[#1DB954]' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handlePrev}
              disabled={tracks.length === 0}
              aria-label="Faixa anterior"
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              <SkipBack className="w-7 h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlayPause}
              disabled={!currentTrack}
              aria-label={isPlaying ? 'Pausar música' : 'Reproduzir música'}
              className="w-16 h-16 rounded-full bg-white text-[#121212] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center shadow-xl disabled:opacity-40 cursor-pointer"
            >
              {isBuffering ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-1" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNext(false)}
              disabled={tracks.length === 0}
              aria-label="Próxima faixa"
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              <SkipForward className="w-7 h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={cycleRepeat}
              aria-label="Repetir"
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer transition-colors ${
                repeatMode !== 'off' ? 'text-[#1DB954]' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
            </button>
          </div>

          {/* Mobile Volume Control */}
          <div className="mt-4 flex items-center gap-3 px-1">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Ativar som' : 'Silenciar'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                setIsMuted(false);
                setVolume(Number(e.target.value));
              }}
              style={{
                background: `linear-gradient(to right, #f5f5f5 ${volumePercent}%, rgba(255,255,255,0.18) ${volumePercent}%)`,
              }}
              className="flex-1 nfc-range h-1 rounded-full"
            />
          </div>

          {/* Segmented Content Tabs (Tracks | Lyrics | Info) */}
          <div className="mt-6 grid grid-cols-3 gap-1 p-1 bg-[#1B1B1B] border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('tracks')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'tracks' ? 'bg-[#2A2A2A] text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              Faixas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lyrics')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'lyrics' ? 'bg-[#2A2A2A] text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4" />
              Letra
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('info')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'info' ? 'bg-[#2A2A2A] text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Info className="w-4 h-4" />
              Encarte
            </button>
          </div>

          {/* Tab Body */}
          <div className="mt-4 bg-[#181818] border border-white/10 rounded-2xl p-4">
            {activeTab === 'tracks' && (
              <TrackListView
                tracks={tracks}
                currentTrackIndex={currentTrackIndex}
                isPlaying={isPlaying}
                onSelectTrack={selectAndPlayTrack}
              />
            )}
            {activeTab === 'lyrics' && (
              <LyricsView track={currentTrack} />
            )}
            {activeTab === 'info' && (
              <AlbumInfoView album={album} trackCount={tracks.length} totalDuration={totalAlbumDuration} hasInfo={hasInfo} />
            )}
          </div>
        </div>
      </div>

      {/* ==================== DESKTOP PLAYER VIEW (>= lg) ==================== */}
      <div className="hidden lg:flex flex-col flex-1 pb-[96px]">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 bg-[#121212]/90 backdrop-blur-md border-b border-white/10">
          <div className="max-w-7xl mx-auto px-8 h-16 flex items-center justify-between gap-8">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-2 text-sm font-medium text-neutral-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Coleção
              </button>
              <span className="text-neutral-600" aria-hidden="true">/</span>
              <span className="text-sm font-semibold text-white truncate">{album.title}</span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 hover:border-white/30 text-sm font-medium text-neutral-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-4 h-4 text-[#1DB954]" /> : <Share2 className="w-4 h-4" />}
                {copiedLink ? 'Link NFC copiado' : 'Copiar link NFC'}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate(`/admin/albums/${album.id}`)}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Editar no Painel
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main 12-Column Listening Studio */}
        <main className="max-w-7xl w-full mx-auto px-8 py-8 grid grid-cols-12 gap-8 items-start">
          {/* Left 8 Columns: Album Hero + Tracklist */}
          <div className="col-span-8 space-y-8">
            <section className="flex items-end gap-7">
              <div className="w-56 h-56 rounded-xl overflow-hidden shadow-2xl border border-white/10 shrink-0">
                <CoverImage
                  src={album.cover_url}
                  alt={`Capa de ${album.title}`}
                  title={album.title}
                  className="w-full h-full"
                  spinning={isPlaying}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <p className="text-xs font-medium text-[#1DB954] tracking-wide">
                  {album.edition_number || 'Mini CD Colecionável NFC'}
                </p>
                <h1 className="font-display text-4xl xl:text-5xl font-bold text-white tracking-tight leading-[1.1] [text-wrap:balance]">
                  {album.title}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-300">
                  <span className="font-semibold text-white">{album.artist}</span>
                  {album.release_year && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{album.release_year}</span>
                    </>
                  )}
                  {album.genre && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{album.genre}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {tracks.length} {tracks.length === 1 ? 'faixa' : 'faixas'}
                    {totalAlbumDuration > 0 ? ` (${formatTotalDuration(totalAlbumDuration)})` : ''}
                  </span>
                </div>

                <div className="pt-2 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    disabled={!currentTrack}
                    className="inline-flex items-center gap-2.5 px-7 py-3 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm transition-transform active:scale-[0.98] disabled:opacity-40 cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-5 h-5 fill-current" />
                        Pausar
                      </>
                    ) : (
                      <>
                        <Play className="w-5 h-5 fill-current" />
                        Reproduzir
                      </>
                    )}
                  </button>

                  {audioError && (
                    <span className="text-xs text-red-300 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      {audioError}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Tracklist Table */}
            <section className="bg-[#181818] border border-white/10 rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white">Lista de Faixas</h2>
                <span className="text-xs text-neutral-400 font-mono-tabular">
                  /album/{album.slug}
                </span>
              </div>
              <div className="p-2">
                <TrackListView
                  tracks={tracks}
                  currentTrackIndex={currentTrackIndex}
                  isPlaying={isPlaying}
                  onSelectTrack={selectAndPlayTrack}
                />
              </div>
            </section>
          </div>

          {/* Right 4 Columns: Lyrics & Album Credits Panel (inspired by Ref 4) */}
          <aside className="col-span-4 bg-[#181818] border border-white/10 rounded-2xl overflow-hidden sticky top-24">
            <div className="p-2 border-b border-white/10 grid grid-cols-2 gap-1 bg-[#141414]">
              <button
                type="button"
                onClick={() => setDesktopSideTab('lyrics')}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  desktopSideTab === 'lyrics'
                    ? 'bg-[#262626] text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4" />
                Letra da Faixa
              </button>
              <button
                type="button"
                onClick={() => setDesktopSideTab('info')}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  desktopSideTab === 'info'
                    ? 'bg-[#262626] text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Info className="w-4 h-4" />
                Ficha Técnica
              </button>
            </div>

            <div className="p-6 max-h-[calc(100vh-260px)] overflow-y-auto">
              {desktopSideTab === 'lyrics' ? (
                <LyricsView track={currentTrack} />
              ) : (
                <AlbumInfoView
                  album={album}
                  trackCount={tracks.length}
                  totalDuration={totalAlbumDuration}
                  hasInfo={hasInfo}
                />
              )}
            </div>
          </aside>
        </main>

        {/* Persistent Desktop Bottom Playback Bar (matches Ref 3, 4, 5, 6) */}
        <footer className="fixed bottom-0 left-0 right-0 z-30 h-[86px] bg-[#181818]/95 backdrop-blur-md border-t border-white/10 px-6">
          <div className="max-w-7xl mx-auto h-full grid grid-cols-12 items-center gap-6">
            {/* Left: Current Track Cover & Title */}
            <div className="col-span-3 flex items-center gap-3.5 min-w-0">
              <div className="w-13 h-13 rounded-md overflow-hidden border border-white/10 shrink-0">
                <CoverImage
                  src={album.cover_url}
                  alt={album.title}
                  className="w-full h-full"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {currentTrack ? currentTrack.title : album.title}
                </p>
                <p className="text-xs text-neutral-400 truncate">{album.artist}</p>
              </div>
            </div>

            {/* Center: Transport + Progress */}
            <div className="col-span-6 flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setShuffle((s) => !s)}
                  aria-label="Ordem aleatória"
                  className={`p-2 rounded-full cursor-pointer transition-colors ${
                    shuffle ? 'text-[#1DB954]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={tracks.length === 0}
                  aria-label="Faixa anterior"
                  className="p-2 rounded-full text-neutral-200 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={!currentTrack}
                  aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
                  className="w-10 h-10 rounded-full bg-white text-[#121212] hover:scale-105 transition-transform flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  {isBuffering ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleNext(false)}
                  disabled={tracks.length === 0}
                  aria-label="Próxima faixa"
                  className="p-2 rounded-full text-neutral-200 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Repetir"
                  className={`p-2 rounded-full cursor-pointer transition-colors ${
                    repeatMode !== 'off' ? 'text-[#1DB954]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-4 h-4" />
                  ) : (
                    <Repeat className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="w-full max-w-xl flex items-center gap-3">
                <span className="text-[11px] text-neutral-400 font-mono-tabular w-9 text-right">
                  {formatDuration(currentTime)}
                </span>
                <input
                  type="range"
                  aria-label="Progresso da música"
                  min={0}
                  max={effectiveDuration || 100}
                  step={0.5}
                  value={Math.min(currentTime, effectiveDuration || 100)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  disabled={!currentTrack}
                  style={{
                    background: `linear-gradient(to right, #1DB954 ${progressPercent}%, rgba(255,255,255,0.18) ${progressPercent}%)`,
                  }}
                  className="flex-1 nfc-range h-1 rounded-full"
                />
                <span className="text-[11px] text-neutral-400 font-mono-tabular w-9">
                  {formatDuration(effectiveDuration)}
                </span>
              </div>
            </div>

            {/* Right: Volume & Quick Lyrics Focus */}
            <div className="col-span-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDesktopSideTab('lyrics')}
                aria-label="Mostrar letra"
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  desktopSideTab === 'lyrics'
                    ? 'text-[#1DB954] bg-white/5'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Ativar som' : 'Silenciar'}
                className="p-2 text-neutral-400 hover:text-white cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                aria-label="Controle de volume"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  setIsMuted(false);
                  setVolume(Number(e.target.value));
                }}
                style={{
                  background: `linear-gradient(to right, #f5f5f5 ${volumePercent}%, rgba(255,255,255,0.18) ${volumePercent}%)`,
                }}
                className="w-28 nfc-range h-1 rounded-full"
              />
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

function TrackListView({
  tracks,
  currentTrackIndex,
  isPlaying,
  onSelectTrack,
}: {
  tracks: Track[];
  currentTrackIndex: number;
  isPlaying: boolean;
  onSelectTrack: (index: number) => void;
}) {
  if (tracks.length === 0) {
    return (
      <div className="py-10 px-4 text-center text-sm text-neutral-400">
        Nenhuma música cadastrada neste álbum ainda.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-white/5">
      {tracks.map((track, idx) => {
        const isActive = idx === currentTrackIndex;
        return (
          <li key={track.id}>
            <button
              type="button"
              onClick={() => onSelectTrack(idx)}
              className={`w-full min-h-[58px] px-3 sm:px-4 py-3 flex items-center gap-3.5 text-left rounded-xl transition-colors cursor-pointer ${
                isActive ? 'bg-white/10' : 'hover:bg-white/5'
              }`}
            >
              <span className="w-7 text-center shrink-0 font-mono-tabular text-sm">
                {isActive && isPlaying ? (
                  <Pause className="w-4 h-4 text-[#1DB954] mx-auto fill-current" />
                ) : isActive ? (
                  <Play className="w-4 h-4 text-[#1DB954] mx-auto fill-current" />
                ) : (
                  <span className="text-neutral-400">{track.track_number}</span>
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm sm:text-base font-semibold truncate ${
                    isActive ? 'text-[#1DB954]' : 'text-white'
                  }`}
                >
                  {track.title}
                </p>
                {track.credits && (
                  <p className="text-xs text-neutral-400 truncate mt-0.5">{track.credits}</p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {track.lyrics && (
                  <FileText
                    className="w-3.5 h-3.5 text-neutral-500"
                    aria-label="Possui letra"
                  />
                )}
                <span className="text-xs sm:text-sm text-neutral-400 font-mono-tabular">
                  {formatDuration(track.duration)}
                </span>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function LyricsView({ track }: { track?: Track }) {
  if (!track) {
    return (
      <p className="text-sm text-neutral-400 py-6 text-center">
        Selecione uma música para acompanhar a letra.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-[#1DB954] font-medium">
          Faixa {track.track_number}
        </p>
        <h3 className="font-display text-lg font-bold text-white mt-0.5">{track.title}</h3>
      </div>

      {track.lyrics ? (
        <div className="text-[15px] sm:text-base text-neutral-200 leading-[1.85] whitespace-pre-line">
          {track.lyrics}
        </div>
      ) : (
        <p className="text-sm text-neutral-400 py-4 leading-relaxed">
          Esta faixa é instrumental ou não possui letra cadastrada no encarte.
        </p>
      )}

      {track.credits && (
        <div className="pt-4 border-t border-white/10">
          <p className="text-xs font-semibold text-neutral-400">Créditos da faixa</p>
          <p className="text-sm text-neutral-200 mt-1 leading-relaxed">{track.credits}</p>
        </div>
      )}
    </div>
  );
}

function AlbumInfoView({
  album,
  trackCount,
  totalDuration,
  hasInfo,
}: {
  album: Album;
  trackCount: number;
  totalDuration: number;
  hasInfo: boolean;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-display text-lg font-bold text-white">{album.title}</h3>
        <p className="text-sm text-neutral-300 mt-0.5">
          {album.artist}
          {album.release_year ? ` · ${album.release_year}` : ''}
        </p>
      </div>

      {!hasInfo ? (
        <p className="text-sm text-neutral-400">
          Nenhuma informação adicional cadastrada para este álbum.
        </p>
      ) : (
        <dl className="space-y-4 text-sm">
          {album.description && (
            <div>
              <dt className="text-xs font-semibold text-neutral-400">Sobre o álbum</dt>
              <dd className="text-neutral-200 mt-1 leading-relaxed">{album.description}</dd>
            </div>
          )}

          {(album.genre || album.edition_number || trackCount > 0) && (
            <div className="pt-3 border-t border-white/10 grid grid-cols-1 gap-3">
              {album.edition_number && (
                <div>
                  <dt className="text-xs font-semibold text-neutral-400">Edição colecionável</dt>
                  <dd className="text-neutral-200 mt-0.5">{album.edition_number}</dd>
                </div>
              )}
              {album.genre && (
                <div>
                  <dt className="text-xs font-semibold text-neutral-400">Gênero musical</dt>
                  <dd className="text-neutral-200 mt-0.5">{album.genre}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs font-semibold text-neutral-400">Conteúdo</dt>
                <dd className="text-neutral-200 mt-0.5 tabular-nums">
                  {trackCount} {trackCount === 1 ? 'faixa' : 'faixas'}
                  {totalDuration > 0 ? ` · ${formatTotalDuration(totalDuration)}` : ''}
                </dd>
              </div>
            </div>
          )}

          {album.credits && (
            <div className="pt-3 border-t border-white/10">
              <dt className="text-xs font-semibold text-neutral-400">Composição e créditos</dt>
              <dd className="text-neutral-200 mt-1 leading-relaxed whitespace-pre-line">
                {album.credits}
              </dd>
            </div>
          )}

          {album.production && (
            <div className="pt-3 border-t border-white/10">
              <dt className="text-xs font-semibold text-neutral-400">Produção musical</dt>
              <dd className="text-neutral-200 mt-1 leading-relaxed whitespace-pre-line">
                {album.production}
              </dd>
            </div>
          )}

          {album.creative_process && (
            <div className="pt-3 border-t border-white/10">
              <dt className="text-xs font-semibold text-neutral-400">Processo criativo</dt>
              <dd className="text-neutral-200 mt-1 leading-relaxed whitespace-pre-line">
                {album.creative_process}
              </dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}
