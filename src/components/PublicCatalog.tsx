import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Disc3,
  ExternalLink,
  Headphones,
  Loader2,
  Nfc,
  Pause,
  Play,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { fetchStoreAlbums, submitProductionRequest } from '../services/api';
import type { Album, Track } from '../types';
import { formatDuration, formatTotalDuration } from '../utils/format';
import { CoverImage } from './CoverImage';

interface PublicCatalogProps {
  isAdmin: boolean;
  onNavigate: (path: string) => void;
}

const PREVIEW_LIMIT_SECONDS = 30;

export function PublicCatalog({ isAdmin, onNavigate }: PublicCatalogProps) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Rotating full-screen hero banners
  const [activeSlide, setActiveSlide] = useState(0);
  const [originFilter, setOriginFilter] = useState<'all' | 'own' | 'partner'>('all');

  // Product Release & 30s Preview Modal
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [previewTrack, setPreviewTrack] = useState<Track | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewEndedNotice, setPreviewEndedNotice] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Production Request Form
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqWhatsapp, setReqWhatsapp] = useState('');
  const [reqProject, setReqProject] = useState('');
  const [reqQuantity, setReqQuantity] = useState('50 unidades');
  const [reqWantsListing, setReqWantsListing] = useState(true);
  const [reqMessage, setReqMessage] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqSuccess, setReqSuccess] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchStoreAlbums()
      .then((loaded) => {
        if (!cancelled) {
          setAlbums(loaded);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar o catálogo.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const heroSlides = useMemo(() => {
    const featured = albums.filter((a) => a.is_featured);
    return (featured.length > 0 ? featured : albums).slice(0, 5);
  }, [albums]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const filteredAlbums = useMemo(() => {
    if (originFilter === 'all') return albums;
    return albums.filter((a) => (a.catalog_origin || 'own') === originFilter);
  }, [albums, originFilter]);

  const openAlbumModal = (album: Album, autoPlayFirst = false) => {
    setSelectedAlbum(album);
    setPreviewEndedNotice(false);
    setPreviewTime(0);
    const first = album.tracks?.[0] || null;
    setPreviewTrack(first);
    setIsPreviewPlaying(false);

    if (autoPlayFirst && first && previewAudioRef.current) {
      const audio = previewAudioRef.current;
      audio.src = first.audio_url;
      audio.currentTime = 0;
      audio
        .play()
        .then(() => setIsPreviewPlaying(true))
        .catch(() => setIsPreviewPlaying(false));
    }
  };

  const closeAlbumModal = () => {
    previewAudioRef.current?.pause();
    setIsPreviewPlaying(false);
    setSelectedAlbum(null);
    setPreviewTrack(null);
    setPreviewTime(0);
    setPreviewEndedNotice(false);
  };

  const toggleSampleTrack = (track: Track) => {
    const audio = previewAudioRef.current;
    if (!audio) return;

    if (previewTrack?.id === track.id && isPreviewPlaying) {
      audio.pause();
      setIsPreviewPlaying(false);
      return;
    }

    setPreviewEndedNotice(false);
    if (previewTrack?.id !== track.id) {
      setPreviewTrack(track);
      setPreviewTime(0);
      audio.src = track.audio_url;
      audio.currentTime = 0;
    } else if (audio.currentTime >= PREVIEW_LIMIT_SECONDS) {
      audio.currentTime = 0;
      setPreviewTime(0);
    }

    audio
      .play()
      .then(() => setIsPreviewPlaying(true))
      .catch(() => setIsPreviewPlaying(false));
  };

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReqError(null);
    setReqSuccess(false);
    setReqSubmitting(true);
    try {
      await submitProductionRequest({
        name: reqName,
        email: reqEmail,
        whatsapp: reqWhatsapp,
        artist_or_project: reqProject,
        quantity: reqQuantity,
        wants_store_listing: reqWantsListing,
        message: reqMessage,
      });
      setReqSuccess(true);
      setReqName('');
      setReqEmail('');
      setReqWhatsapp('');
      setReqProject('');
      setReqMessage('');
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Erro ao enviar solicitação.');
    } finally {
      setReqSubmitting(false);
    }
  };

  const currentHero = heroSlides[activeSlide] || null;

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-[#F5F5F5] flex flex-col">
      {/* Hidden Audio Element for 30s Storefront Samples */}
      <audio
        ref={previewAudioRef}
        preload="none"
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setPreviewTime(t);
          if (t >= PREVIEW_LIMIT_SECONDS) {
            e.currentTarget.pause();
            setIsPreviewPlaying(false);
            setPreviewEndedNotice(true);
          }
        }}
        onEnded={() => {
          setIsPreviewPlaying(false);
          setPreviewEndedNotice(true);
        }}
      />

      {/* Transparent Floating Top Navbar (No Admin Button for Visitors) */}
      <header className="fixed top-0 inset-x-0 z-40 bg-[#0D0D0D]/75 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/LOGO_NFC_5c11d995.png"
              alt="NFC Mini Player"
              className="h-9 w-auto object-contain"
            />
            <span className="font-display font-bold text-base tracking-tight text-white">
              NFC Mini Player
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-300">
            <a href="#lancamentos" className="hover:text-white transition-colors whitespace-nowrap">
              Mini CDs à Venda
            </a>
            <a href="#produzir" className="hover:text-white transition-colors whitespace-nowrap">
              Produza o Seu
            </a>
            <a href="#clube" className="hover:text-white transition-colors whitespace-nowrap">
              Clube de Membros
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="px-3.5 py-2 rounded-lg border border-white/20 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
              >
                Painel Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/membros')}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              Área de Membros
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ==================== FULL-SCREEN ROTATING HERO BANNER ==================== */}
        <section className="relative min-h-[88vh] pt-16 flex items-center overflow-hidden border-b border-white/10">
          {/* Full-bleed Background Image */}
          {currentHero?.cover_url ? (
            <div
              key={currentHero.id}
              className="absolute inset-0 transition-opacity duration-700"
            >
              <img
                src={currentHero.cover_url}
                alt={currentHero.title}
                className="w-full h-full object-cover object-center scale-105 opacity-45"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0D0D0D] via-[#0D0D0D]/80 to-[#0D0D0D]/40" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0D] via-transparent to-[#0D0D0D]/60" />
            </div>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#19281E] via-[#0D0D0D] to-[#121212]" />
          )}

          <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-[#1DB954]">
                <Sparkles className="w-3.5 h-3.5" />
                {currentHero
                  ? currentHero.catalog_origin === 'partner'
                    ? 'Artista Parceiro na Vitrine'
                    : currentHero.edition_number || 'Lançamento Colecionável NFC'
                  : 'Edições Físicas Colecionáveis com NFC'}
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                {currentHero
                  ? currentHero.title
                  : 'Música física colecionável conectada ao seu celular'}
              </h1>

              <p className="text-base sm:text-lg text-neutral-200 max-w-2xl leading-relaxed">
                {currentHero ? (
                  <>
                    <span className="font-semibold text-white">{currentHero.artist}</span>
                    {currentHero.description ? ` — ${currentHero.description}` : ''}
                  </>
                ) : (
                  'Ouça prévias exclusivas, adquira Mini CDs físicos com etiqueta NFC ou produza a sua própria edição personalizada com a gente.'
                )}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3.5">
                {currentHero ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openAlbumModal(currentHero, true)}
                      className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm sm:text-base transition-transform active:scale-[0.98] cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      Ouvir Amostra (30s)
                    </button>
                    <button
                      type="button"
                      onClick={() => openAlbumModal(currentHero, false)}
                      className="inline-flex items-center gap-2 px-6 py-3.5 min-h-[48px] rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white font-semibold text-sm sm:text-base cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      {currentHero.price ? `Comprar · ${currentHero.price}` : 'Ver Release & Comprar'}
                    </button>
                  </>
                ) : (
                  <a
                    href="#produzir"
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-base"
                  >
                    Produzir Meu Mini CD
                  </a>
                )}

                <a
                  href="#produzir"
                  className="inline-flex items-center gap-2 px-5 py-3.5 min-h-[48px] rounded-full border border-white/20 hover:border-white/40 text-neutral-200 hover:text-white text-sm font-medium transition-colors"
                >
                  Quero fazer meu Mini CD
                </a>
              </div>
            </div>

            {/* Featured Artwork Card on Desktop */}
            {currentHero && (
              <div className="hidden lg:flex lg:col-span-5 justify-end">
                <button
                  type="button"
                  onClick={() => openAlbumModal(currentHero, false)}
                  className="group relative w-full max-w-[360px] aspect-square rounded-2xl overflow-hidden border border-white/20 shadow-[0_25px_70px_rgba(0,0,0,0.75)] cursor-pointer text-left"
                >
                  <CoverImage
                    src={currentHero.cover_url}
                    alt={currentHero.title}
                    title={currentHero.title}
                    className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[#1DB954] font-semibold">
                        {currentHero.price || 'Edição Colecionável'}
                      </p>
                      <p className="font-display font-bold text-lg text-white truncate">
                        {currentHero.title}
                      </p>
                    </div>
                    <span className="w-12 h-12 rounded-full bg-[#1DB954] text-[#0B0B0B] flex items-center justify-center shrink-0 shadow-lg">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Banner Rotation Controls */}
          {heroSlides.length > 1 && (
            <div className="absolute bottom-6 inset-x-0 z-20 max-w-7xl mx-auto px-4 sm:px-8 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {heroSlides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Ir para destaque ${idx + 1}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === activeSlide ? 'w-8 bg-[#1DB954]' : 'w-2 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Banner anterior"
                  onClick={() =>
                    setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                  }
                  className="w-10 h-10 rounded-full bg-black/50 border border-white/15 hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Próximo banner"
                  onClick={() => setActiveSlide((prev) => (prev + 1) % heroSlides.length)}
                  className="w-10 h-10 rounded-full bg-black/50 border border-white/15 hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ==================== VITRINE DE MINI CDS À VENDA ==================== */}
        <section id="lancamentos" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold text-[#1DB954] uppercase tracking-wider">
                Vitrine Oficial
              </p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white mt-1">
                Mini CDs à Venda & Lançamentos
              </h2>
              <p className="text-sm text-neutral-400 mt-1.5 max-w-2xl">
                Clique em qualquer álbum para ler o release completo do artista, ouvir amostras de 30 segundos e garantir sua edição física com NFC.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#181818] border border-white/10 rounded-xl self-start">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'own', label: 'Originais' },
                  { id: 'partner', label: 'Artistas Parceiros' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOriginFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    originFilter === tab.id
                      ? 'bg-[#282828] text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="bg-[#181818] border border-white/10 rounded-xl p-4 animate-pulse"
                >
                  <div className="aspect-square rounded-lg bg-[#242424] mb-4" />
                  <div className="h-5 w-2/3 bg-[#242424] rounded mb-2" />
                  <div className="h-4 w-1/2 bg-[#242424] rounded" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="bg-[#181818] border border-red-500/30 rounded-xl p-8 text-center">
              <p className="text-base font-medium text-white">{error}</p>
            </div>
          ) : filteredAlbums.length === 0 ? (
            <div className="bg-[#181818] border border-white/10 rounded-xl p-10 text-center">
              <Disc3 className="w-12 h-12 text-neutral-500 mx-auto mb-3" />
              <p className="font-display text-lg font-semibold text-white">
                Nenhum Mini CD disponível nesta categoria
              </p>
              <p className="text-sm text-neutral-400 mt-1">
                Em breve novos lançamentos e edições de artistas parceiros estarão por aqui.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredAlbums.map((album) => (
                <div
                  key={album.id}
                  onClick={() => openAlbumModal(album, false)}
                  className="group bg-[#181818] hover:bg-[#202020] border border-white/10 rounded-2xl p-4 transition-colors cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden mb-4 shadow-md">
                    <CoverImage
                      src={album.cover_url}
                      alt={`Capa de ${album.title}`}
                      title={album.title}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {album.catalog_origin === 'partner' && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/75 backdrop-blur-sm border border-white/15 text-[11px] font-semibold text-white">
                        Artista Parceiro
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Ouvir amostra de ${album.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openAlbumModal(album, true);
                      }}
                      className="absolute bottom-3 right-3 w-12 h-12 rounded-full bg-[#1DB954] text-[#0B0B0B] flex items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-white truncate">
                        {album.title}
                      </h3>
                      <p className="text-sm text-neutral-300 truncate">{album.artist}</p>
                    </div>
                    {album.price && (
                      <span className="px-2.5 py-1 rounded-lg bg-[#1DB954]/15 border border-[#1DB954]/30 text-xs font-bold text-[#1DB954] shrink-0">
                        {album.price}
                      </span>
                    )}
                  </div>

                  {album.description && (
                    <p className="text-xs text-neutral-400 mt-2.5 line-clamp-2 leading-relaxed">
                      {album.description}
                    </p>
                  )}

                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
                    <span>
                      {album.track_count || 0} {album.track_count === 1 ? 'faixa' : 'faixas'}
                      {album.total_duration ? ` · ${formatTotalDuration(album.total_duration)}` : ''}
                    </span>
                    <span className="text-[#1DB954] font-semibold group-hover:underline">
                      Ouvir prévia & Release →
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ==================== CLUBE / ÁREA DE MEMBROS ==================== */}
        <section id="clube" className="border-y border-white/10 bg-gradient-to-r from-[#141E17] via-[#151515] to-[#141414]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1DB954] uppercase tracking-wider">
                <Crown className="w-4 h-4" />
                Clube de Assinantes
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Quer ouvir todos os álbuns completos sem esperar o correio?
              </h2>
              <p className="text-sm sm:text-base text-neutral-300 max-w-2xl leading-relaxed">
                Na Área de Membros você assina um plano mensal e libera a reprodução completa de todas as músicas, letras e encartes exclusivos da nossa vitrine.
              </p>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <button
                type="button"
                onClick={() => onNavigate('/membros')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm sm:text-base cursor-pointer"
              >
                <Headphones className="w-5 h-5" />
                Acessar Área de Membros
              </button>
            </div>
          </div>
        </section>

        {/* ==================== PRODUZA SEU PRÓPRIO MINI CD ==================== */}
        <section id="produzir" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#1DB954] uppercase tracking-wider">
                  Produção Sob Demanda
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-bold text-white mt-1">
                  Produza o seu próprio Mini CD com NFC
                </h2>
                <p className="text-sm sm:text-base text-neutral-400 mt-2 leading-relaxed">
                  É artista, banda ou produtor? Cuidamos de toda a produção do seu Mini CD colecionável — do físico ao player digital — e ainda podemos expor seu lançamento aqui na vitrine.
                </p>
              </div>

              <div className="space-y-4">
                <div className="bg-[#181818] border border-white/10 rounded-xl p-4 flex items-start gap-3.5">
                  <Nfc className="w-6 h-6 text-[#1DB954] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display font-bold text-sm text-white">
                      1. Produção Física + Tag NFC
                    </h3>
                    <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                      Prensagem, encarte gráfico e gravação da etiqueta NFC exclusiva para cada unidade.
                    </p>
                  </div>
                </div>
                <div className="bg-[#181818] border border-white/10 rounded-xl p-4 flex items-start gap-3.5">
                  <Headphones className="w-6 h-6 text-[#1DB954] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display font-bold text-sm text-white">
                      2. Tocador Digital Personalizado
                    </h3>
                    <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                      Página exclusiva com capa, faixas, letras e ficha técnica pronta para abrir no celular.
                    </p>
                  </div>
                </div>
                <div className="bg-[#181818] border border-white/10 rounded-xl p-4 flex items-start gap-3.5">
                  <ShoppingBag className="w-6 h-6 text-[#1DB954] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display font-bold text-sm text-white">
                      3. Exposição na Vitrine do Site
                    </h3>
                    <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                      Opcionalmente, deixe seu Mini CD exposto em nossa vitrine oficial para alcançar novos colecionadores.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#181818] border border-white/10 rounded-2xl p-6 sm:p-8">
              <h3 className="font-display text-xl font-bold text-white mb-1">
                Solicitar Atendimento & Orçamento
              </h3>
              <p className="text-xs text-neutral-400 mb-6">
                Preencha seus dados abaixo e nossa equipe entrará em contato para produzir o seu Mini CD.
              </p>

              <form onSubmit={handleRequestSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Seu nome *
                    </label>
                    <input
                      type="text"
                      required
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      E-mail *
                    </label>
                    <input
                      type="email"
                      required
                      value={reqEmail}
                      onChange={(e) => setReqEmail(e.target.value)}
                      placeholder="seu@email.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      WhatsApp
                    </label>
                    <input
                      type="text"
                      value={reqWhatsapp}
                      onChange={(e) => setReqWhatsapp(e.target.value)}
                      placeholder="(00) 90000-0000"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Artista / Projeto
                    </label>
                    <input
                      type="text"
                      value={reqProject}
                      onChange={(e) => setReqProject(e.target.value)}
                      placeholder="Nome artístico ou álbum"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Quantidade estimada
                    </label>
                    <select
                      value={reqQuantity}
                      onChange={(e) => setReqQuantity(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                    >
                      <option value="20 a 50 unidades">20 a 50 unidades</option>
                      <option value="50 unidades">50 unidades</option>
                      <option value="100 unidades">100 unidades</option>
                      <option value="300+ unidades">300+ unidades</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                    Detalhes do projeto
                  </label>
                  <textarea
                    rows={3}
                    value={reqMessage}
                    onChange={(e) => setReqMessage(e.target.value)}
                    placeholder="Conte quantas faixas tem seu álbum, se já possui capa ou precisa de criação completa..."
                    className="w-full p-3.5 rounded-xl bg-[#121212] border border-white/15 focus:border-[#1DB954] focus:outline-none text-sm text-white"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqWantsListing}
                    onChange={(e) => setReqWantsListing(e.target.checked)}
                    className="w-4 h-4 accent-[#1DB954]"
                  />
                  Tenho interesse em expor meu Mini CD para venda na vitrine do site após a produção
                </label>

                {reqError && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200">
                    {reqError}
                  </div>
                )}
                {reqSuccess && (
                  <div className="p-3.5 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 text-xs text-[#1DB954] flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    Solicitação enviada com sucesso! Nossa equipe entrará em contato em breve.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {reqSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  Enviar Solicitação de Produção
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Public Footer (No Admin Link Exposed) */}
      <footer className="border-t border-white/10 bg-[#0D0D0D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1DB954]" />
            <span>NFC Mini Player · Álbuns musicais colecionáveis e produção sob demanda</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/membros')}
            className="text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            Área de Membros
          </button>
        </div>
      </footer>

      {/* ==================== MODAL DE RELEASE, AMOSTRA (30s) & COMPRA ==================== */}
      {selectedAlbum && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={closeAlbumModal}
        >
          <div
            className="w-full max-w-3xl bg-[#161616] border border-white/15 rounded-2xl overflow-hidden shadow-2xl my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#1DB954] uppercase tracking-wider">
                  {selectedAlbum.catalog_origin === 'partner'
                    ? 'Artista Parceiro'
                    : selectedAlbum.edition_number || 'Edição Colecionável'}
                </p>
                <h3 className="font-display text-lg font-bold text-white truncate">
                  {selectedAlbum.title} — {selectedAlbum.artist}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeAlbumModal}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
                <div className="sm:col-span-5 aspect-square rounded-xl overflow-hidden border border-white/10">
                  <CoverImage
                    src={selectedAlbum.cover_url}
                    alt={selectedAlbum.title}
                    title={selectedAlbum.title}
                    className="w-full h-full"
                    spinning={isPreviewPlaying}
                  />
                </div>

                <div className="sm:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    {selectedAlbum.release_year && <span>{selectedAlbum.release_year}</span>}
                    {selectedAlbum.genre && <span>· {selectedAlbum.genre}</span>}
                    <span>· {selectedAlbum.tracks?.length || 0} faixas</span>
                  </div>

                  {selectedAlbum.description && (
                    <div>
                      <h4 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                        Release do Álbum
                      </h4>
                      <p className="text-sm text-neutral-200 leading-relaxed whitespace-pre-line">
                        {selectedAlbum.description}
                      </p>
                    </div>
                  )}

                  {selectedAlbum.artist_bio && (
                    <div>
                      <h4 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                        Sobre o Artista
                      </h4>
                      <p className="text-sm text-neutral-300 leading-relaxed whitespace-pre-line">
                        {selectedAlbum.artist_bio}
                      </p>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    {selectedAlbum.buy_url ? (
                      <a
                        href={selectedAlbum.buy_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        {selectedAlbum.price
                          ? `Comprar Mini CD (${selectedAlbum.price})`
                          : 'Comprar Mini CD Físico'}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <a
                        href="#produzir"
                        onClick={closeAlbumModal}
                        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-bold text-sm"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        {selectedAlbum.price
                          ? `Encomendar (${selectedAlbum.price})`
                          : 'Solicitar Compra'}
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        closeAlbumModal();
                        onNavigate('/membros');
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-white/15 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Crown className="w-4 h-4 text-[#1DB954]" />
                      Ouvir completo (Membros)
                    </button>
                  </div>
                </div>
              </div>

              {/* 30s Sample Player */}
              <div className="bg-[#111111] border border-white/10 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#1DB954]" />
                    Amostras de até 30 segundos
                  </span>
                  {previewTrack && (
                    <span className="text-xs font-mono-tabular text-neutral-400">
                      {formatDuration(Math.min(previewTime, PREVIEW_LIMIT_SECONDS))} / 0:30
                    </span>
                  )}
                </div>

                {previewEndedNotice && (
                  <div className="p-3 rounded-lg bg-[#1DB954]/15 border border-[#1DB954]/30 text-xs text-[#1DB954] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Prévia de 30s encerrada! Adquira o Mini CD físico ou assine a Área de Membros para ouvir completo.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        closeAlbumModal();
                        onNavigate('/membros');
                      }}
                      className="px-3 py-1 rounded-md bg-[#1DB954] text-[#0B0B0B] font-bold cursor-pointer"
                    >
                      Ser Membro
                    </button>
                  </div>
                )}

                {selectedAlbum.tracks && selectedAlbum.tracks.length > 0 ? (
                  <div className="divide-y divide-white/10">
                    {selectedAlbum.tracks.map((track) => {
                      const active = previewTrack?.id === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => toggleSampleTrack(track)}
                          className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-white/5 rounded-lg text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                active && isPreviewPlaying
                                  ? 'bg-[#1DB954] text-[#0B0B0B]'
                                  : 'bg-white/10 text-white'
                              }`}
                            >
                              {active && isPreviewPlaying ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              )}
                            </span>
                            <span
                              className={`text-sm font-medium truncate ${
                                active ? 'text-[#1DB954]' : 'text-white'
                              }`}
                            >
                              {track.track_number}. {track.title}
                            </span>
                          </div>
                          <span className="text-xs text-neutral-500 font-mono-tabular shrink-0">
                            Prévia 0:30
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">Nenhuma faixa cadastrada para prévia.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
