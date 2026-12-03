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
  ShoppingBag,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import clubShowcaseImgA from '../assets/images/album_cover_horizontes_1795784971649.jpg';
import clubShowcaseImgB from '../assets/images/album_cover_sessao_acustica_1795784972374.jpg';
import heroFallbackImg from '../assets/images/album_cover_sinal_noturno_1795784971624.jpg';
import { fetchStoreAlbums, submitProductionRequest } from '../services/api';
import type { Album, Track } from '../types';
import { formatDuration, formatTotalDuration } from '../utils/format';
import { CoverImage } from './CoverImage';

interface PublicCatalogProps {
  isAdmin: boolean;
  onNavigate: (path: string) => void;
}

const PREVIEW_LIMIT_SECONDS = 30;

function trimSummaryWords(text: string, maxWords = 18): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords).join(' ')}...`;
}

export function PublicCatalog({ isAdmin, onNavigate }: PublicCatalogProps) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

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
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
  const heroImageSrc = currentHero?.cover_url || heroFallbackImg;
  const clubLeadCover = albums[0]?.cover_url || clubShowcaseImgA;
  const clubSecondCover = albums[1]?.cover_url || clubShowcaseImgB;

  return (
    <div className="min-h-screen bg-[#0B0C0B] text-[#F4F5F2] flex flex-col">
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

      {/* Borderless Header at y=0, gaining surface separation on scroll */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-[background-color,border-color] duration-200 ${
          scrolled
            ? 'bg-[#0B0C0B]/92 backdrop-blur-md border-b border-white/10'
            : 'bg-transparent border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-6">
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
            <span className="font-display font-bold text-[1.125rem] tracking-[-0.02em] text-[#F4F5F2]">
              NFC Mini Player
            </span>
          </button>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-8 text-[0.875rem] font-medium text-[#C8CEC9]"
          >
            <a
              href="#lancamentos"
              className="hover:text-[#F4F5F2] transition-colors duration-200 whitespace-nowrap"
            >
              Vitrine
            </a>
            <a
              href="#clube"
              className="hover:text-[#F4F5F2] transition-colors duration-200 whitespace-nowrap"
            >
              Clube de membros
            </a>
            <a
              href="#produzir"
              className="hover:text-[#F4F5F2] transition-colors duration-200 whitespace-nowrap"
            >
              Produzir Mini CD
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="px-3.5 py-2 rounded-full border border-white/20 hover:border-white/40 text-[0.875rem] font-medium text-[#F4F5F2] transition-colors duration-200 cursor-pointer whitespace-nowrap"
              >
                Painel Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/membros')}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] text-[0.875rem] font-bold transition-colors duration-200 whitespace-nowrap cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              Área de Membros
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ==================== FULL-BLEED HORIZON HERO ==================== */}
        <section className="relative min-h-[100dvh] flex flex-col justify-end overflow-hidden bg-[#0B0C0B]">
          {/* Edge-to-edge hero imagery bleeding to y=0 */}
          <div
            key={currentHero ? currentHero.id : 'studio-hero'}
            className="absolute inset-0 transition-opacity duration-500 ease-out"
          >
            <img
              src={heroImageSrc}
              alt={currentHero ? currentHero.title : 'Mini CD colecionável com tecnologia NFC'}
              className="w-full h-full object-cover object-center opacity-70"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(11,12,11,0.52) 0%, rgba(11,12,11,0.18) 38%, rgba(11,12,11,0.82) 74%, #0B0C0B 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(11,12,11,0.72) 0%, rgba(11,12,11,0.28) 54%, transparent 100%)',
              }}
            />
          </div>

          {/* Subtle Optical Mini CD Disc Depth Accent (Non-interactive studio geometry) */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute -right-24 top-20 w-[440px] h-[440px] rounded-full mini-cd-disc opacity-60 border border-white/15 shadow-[0_30px_100px_rgba(0,0,0,0.8)]"
          >
            <div className="absolute inset-[34%] rounded-full border border-white/20 bg-[#0B0C0B]/85 backdrop-blur-sm flex items-center justify-center">
              <div className="w-10 h-10 rounded-full border border-white/25 bg-[#0B0C0B]" />
            </div>
          </div>

          <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pt-32 pb-12 sm:pb-16">
            <div className="max-w-5xl animate-lp-enter">
              <h1 className="font-display font-bold text-[#F4F5F2] text-[clamp(2.85rem,7.2vw,6.25rem)] leading-[0.94] tracking-[-0.04em] [text-wrap:balance]">
                {currentHero
                  ? currentHero.title
                  : 'Sua música em Mini CD com toque NFC'}
              </h1>

              <p className="mt-5 text-[1rem] text-[#D7DDD8] max-w-[54ch] leading-relaxed">
                {currentHero ? (
                  <>
                    <span className="font-semibold text-[#F4F5F2]">{currentHero.artist}</span>
                    {currentHero.description
                      ? ` · ${trimSummaryWords(currentHero.description, 16)}`
                      : ' · Edição colecionável com etiqueta NFC e player digital instantâneo.'}
                    {currentHero.price ? ` · ${currentHero.price}` : ''}
                  </>
                ) : (
                  'Ouça amostras, garanta edições físicas colecionáveis com chip NFC ou produza seu próprio lançamento.'
                )}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-6">
                {currentHero ? (
                  <button
                    type="button"
                    onClick={() => openAlbumModal(currentHero, true)}
                    className="inline-flex items-center gap-3 px-7 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[1rem] transition-[transform,background-color] duration-200 active:scale-[0.98] cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    Ouvir amostra e ver edição
                  </button>
                ) : (
                  <a
                    href="#produzir"
                    className="inline-flex items-center gap-3 px-7 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[1rem] transition-colors duration-200"
                  >
                    Produzir meu Mini CD
                  </a>
                )}

                {heroSlides.length > 1 && (
                  <div className="flex items-center gap-4">
                    <div
                      role="tablist"
                      aria-label="Selecionar lançamento em destaque"
                      className="flex items-center gap-2"
                    >
                      {heroSlides.map((slide, idx) => {
                        const selected = idx === activeSlide;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-label={`Destaque ${idx + 1}: ${slide.title}`}
                            onClick={() => setActiveSlide(idx)}
                            className={`h-1.5 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                              selected
                                ? 'w-10 bg-[#1DB954]'
                                : 'w-3 bg-white/30 hover:bg-white/60'
                            }`}
                          />
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Banner anterior"
                        onClick={() =>
                          setActiveSlide(
                            (prev) => (prev - 1 + heroSlides.length) % heroSlides.length
                          )
                        }
                        className="w-10 h-10 rounded-full border border-white/20 hover:border-white/45 bg-black/35 flex items-center justify-center text-[#F4F5F2] transition-colors duration-200 cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Próximo banner"
                        onClick={() => setActiveSlide((prev) => (prev + 1) % heroSlides.length)}
                        className="w-10 h-10 rounded-full border border-white/20 hover:border-white/45 bg-black/35 flex items-center justify-center text-[#F4F5F2] transition-colors duration-200 cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== VITRINE DE MINI CDS À VENDA ==================== */}
        <section id="lancamentos" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
            <div>
              <h2 className="font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-bold tracking-[-0.03em] leading-[1.08] text-[#F4F5F2]">
                Mini CDs à venda
              </h2>
              <p className="mt-3 text-[1rem] text-[#A3ABA5] max-w-[60ch] leading-relaxed">
                Abra qualquer edição para ouvir amostras de 30 segundos, ler o release do artista e garantir sua cópia física com NFC.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filtrar catálogo por origem"
              className="inline-flex items-center gap-6 border-b border-white/10 self-start md:self-end"
            >
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'own', label: 'Originais' },
                  { id: 'partner', label: 'Artistas parceiros' },
                ] as const
              ).map((tab) => {
                const active = originFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOriginFilter(tab.id)}
                    className={`pb-3 -mb-px text-[0.875rem] font-medium border-b-2 transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[#1DB954] text-[#F4F5F2]'
                        : 'border-transparent text-[#A3ABA5] hover:text-[#F4F5F2]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-10">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="animate-pulse">
                    <div className="aspect-square rounded-xl bg-[#131614] mb-4" />
                    <div className="h-5 w-2/3 bg-[#131614] rounded mb-2" />
                    <div className="h-4 w-1/2 bg-[#131614] rounded" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="py-12 border-y border-red-500/30 text-center">
                <p className="text-[1rem] font-medium text-[#F4F5F2]">{error}</p>
              </div>
            ) : filteredAlbums.length === 0 ? (
              <div className="py-16 border-y border-white/10 text-center">
                <Disc3 className="w-10 h-10 text-[#A3ABA5] mx-auto mb-4" />
                <p className="font-display text-[1rem] font-bold text-[#F4F5F2]">
                  Nenhum Mini CD disponível nesta seleção
                </p>
                <p className="text-[1rem] text-[#A3ABA5] mt-1.5">
                  Novos lançamentos e edições de artistas parceiros serão publicados em breve.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {filteredAlbums.map((album) => (
                  <article
                    key={album.id}
                    onClick={() => openAlbumModal(album, false)}
                    className="group cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#131614]">
                      <CoverImage
                        src={album.cover_url}
                        alt={`Capa de ${album.title}`}
                        title={album.title}
                        className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                      <button
                        type="button"
                        aria-label={`Ouvir amostra de ${album.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openAlbumModal(album, true);
                        }}
                        className="absolute bottom-4 right-4 w-12 h-12 rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-transform duration-200 ease-out group-hover:scale-105 cursor-pointer"
                      >
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </button>
                    </div>

                    <div className="pt-4 flex items-baseline justify-between gap-4">
                      <h3 className="font-display text-[1rem] font-bold text-[#F4F5F2] truncate">
                        {album.title}
                      </h3>
                      {album.price && (
                        <span className="text-[1rem] font-bold text-[#1DB954] tabular-nums shrink-0">
                          {album.price}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-[0.875rem] text-[#A3ABA5] truncate">
                      {album.artist}
                      {album.catalog_origin === 'partner' ? ' · Artista parceiro' : ''}
                    </p>

                    {album.description && (
                      <p className="mt-2.5 text-[1rem] text-[#A3ABA5] line-clamp-2 leading-relaxed">
                        {album.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[0.875rem] text-[#A3ABA5] tabular-nums">
                      <span>
                        {album.track_count || 0} {album.track_count === 1 ? 'faixa' : 'faixas'}
                        {album.total_duration
                          ? ` · ${formatTotalDuration(album.total_duration)}`
                          : ''}
                      </span>
                      <span className="font-medium text-[#F4F5F2] group-hover:text-[#1DB954] transition-colors duration-200">
                        Ouvir prévia →
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ==================== CLUBE DE MEMBROS (EDITORIAL SPLIT) ==================== */}
        <section id="clube" className="border-y border-white/10 bg-[#131614]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            {/* Tactile Mini CD Jewel & NFC Wave Visual */}
            <div className="lg:col-span-6 relative">
              <div className="relative aspect-[3/2] w-full flex items-center justify-center">
                {/* Back sleeve layer */}
                <div className="absolute left-3 sm:left-8 top-4 bottom-4 w-[56%] rounded-xl overflow-hidden border border-white/15 shadow-2xl">
                  <img
                    src={clubSecondCover}
                    alt="Edição do catálogo para membros"
                    className="w-full h-full object-cover opacity-55"
                  />
                </div>

                {/* Spinning optical disc extending from the front sleeve */}
                <div className="relative z-10 flex items-center w-full max-w-[440px] pl-6 sm:pl-12">
                  <div className="relative w-[56%] aspect-square rounded-xl overflow-hidden border border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.75)] bg-[#0B0C0B] z-20 shrink-0">
                    <img
                      src={clubLeadCover}
                      alt="Encarte colecionável NFC"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="relative -ml-20 w-[52%] aspect-square rounded-full mini-cd-disc border border-white/20 shadow-2xl z-10 flex items-center justify-center"
                  >
                    <div className="w-[34%] aspect-square rounded-full border border-white/25 bg-[#0B0C0B] flex items-center justify-center">
                      <Nfc className="w-5 h-5 text-[#1DB954]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <h2 className="font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-bold tracking-[-0.03em] leading-[1.08] text-[#F4F5F2]">
                Ouça os álbuns completos na Área de Membros
              </h2>
              <p className="text-[1rem] text-[#A3ABA5] max-w-[54ch] leading-relaxed">
                Assinantes mensais desbloqueiam todas as faixas na íntegra direto pelo navegador, com letras completas, créditos de gravação e acesso imediato a cada novo lançamento da vitrine.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/membros')}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[1rem] transition-colors duration-200 cursor-pointer"
                >
                  <Headphones className="w-5 h-5" />
                  Acessar Área de Membros
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== PRODUZA SEU PRÓPRIO MINI CD ==================== */}
        <section id="produzir" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-[clamp(1.75rem,3.4vw,2.625rem)] font-bold tracking-[-0.03em] leading-[1.08] text-[#F4F5F2]">
                Produza seu próprio Mini CD com NFC
              </h2>
              <p className="mt-4 text-[1rem] text-[#A3ABA5] max-w-[52ch] leading-relaxed">
                Para artistas, bandas e selos independentes que querem transformar música em peça física colecionável, com player web integrado e vitrine opcional.
              </p>

              <ul className="mt-10 divide-y divide-white/10 border-y border-white/10">
                <li className="py-5 flex items-start gap-4">
                  <Nfc className="w-5 h-5 text-[#1DB954] shrink-0 mt-1" />
                  <div>
                    <h3 className="font-display font-bold text-[1rem] text-[#F4F5F2]">
                      Prensagem física com etiqueta NFC
                    </h3>
                    <p className="mt-1 text-[1rem] text-[#A3ABA5] leading-relaxed">
                      Produção do Mini CD, encarte gráfico e gravação individual da tag para abrir direto no celular.
                    </p>
                  </div>
                </li>
                <li className="py-5 flex items-start gap-4">
                  <Headphones className="w-5 h-5 text-[#1DB954] shrink-0 mt-1" />
                  <div>
                    <h3 className="font-display font-bold text-[1rem] text-[#F4F5F2]">
                      Player web exclusivo do álbum
                    </h3>
                    <p className="mt-1 text-[1rem] text-[#A3ABA5] leading-relaxed">
                      Página personalizada com capa, faixas completas, letras e ficha técnica sem precisar instalar aplicativo.
                    </p>
                  </div>
                </li>
                <li className="py-5 flex items-start gap-4">
                  <ShoppingBag className="w-5 h-5 text-[#1DB954] shrink-0 mt-1" />
                  <div>
                    <h3 className="font-display font-bold text-[1rem] text-[#F4F5F2]">
                      Exposição opcional na vitrine
                    </h3>
                    <p className="mt-1 text-[1rem] text-[#A3ABA5] leading-relaxed">
                      Deixe seu lançamento exposto em nossa vitrine para que colecionadores ouçam prévias e comprem com você.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 bg-[#131614] border border-white/10 rounded-2xl p-6 sm:p-10">
              <h3 className="font-display text-[1rem] font-bold text-[#F4F5F2]">
                Solicitar orçamento de produção
              </h3>
              <p className="text-[1rem] text-[#A3ABA5] mt-1.5 mb-8">
                Preencha os dados do seu projeto para nossa equipe retornar com valores e prazos.
              </p>

              <form onSubmit={handleRequestSubmit} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="req-name"
                      className="block text-[0.875rem] font-medium text-[#D7DDD8] mb-2"
                    >
                      Seu nome *
                    </label>
                    <input
                      id="req-name"
                      type="text"
                      required
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full h-12 px-4 rounded-xl bg-[#0B0C0B] border border-white/15 focus:border-[#1DB954] focus:outline-none text-[1rem] text-[#F4F5F2] placeholder:text-[#6E7771] transition-colors duration-200"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="req-email"
                      className="block text-[0.875rem] font-medium text-[#D7DDD8] mb-2"
                    >
                      E-mail *
                    </label>
                    <input
                      id="req-email"
                      type="email"
                      required
                      value={reqEmail}
                      onChange={(e) => setReqEmail(e.target.value)}
                      placeholder="seu@email.com"
                      className="w-full h-12 px-4 rounded-xl bg-[#0B0C0B] border border-white/15 focus:border-[#1DB954] focus:outline-none text-[1rem] text-[#F4F5F2] placeholder:text-[#6E7771] transition-colors duration-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div>
                    <label
                      htmlFor="req-whatsapp"
                      className="block text-[0.875rem] font-medium text-[#D7DDD8] mb-2"
                    >
                      WhatsApp
                    </label>
                    <input
                      id="req-whatsapp"
                      type="text"
                      value={reqWhatsapp}
                      onChange={(e) => setReqWhatsapp(e.target.value)}
                      placeholder="(00) 90000-0000"
                      className="w-full h-12 px-4 rounded-xl bg-[#0B0C0B] border border-white/15 focus:border-[#1DB954] focus:outline-none text-[1rem] text-[#F4F5F2] placeholder:text-[#6E7771] tabular-nums transition-colors duration-200"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="req-project"
                      className="block text-[0.875rem] font-medium text-[#D7DDD8] mb-2"
                    >
                      Artista ou projeto
                    </label>
                    <input
                      id="req-project"
                      type="text"
                      value={reqProject}
                      onChange={(e) => setReqProject(e.target.value)}
                      placeholder="Nome artístico ou álbum"
                      className="w-full h-12 px-4 rounded-xl bg-[#0B0C0B] border border-white/15 focus:border-[#1DB954] focus:outline-none text-[1rem] text-[#F4F5F2] placeholder:text-[#6E7771] transition-colors duration-200"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="req-quantity"
                      className="block text-[0.875rem] font-medium text-[#D7DDD8] mb-2"
                    >
                      Quantidade estimada
                    </label>
                    <select
                      id="req-quantity"
                      value={reqQuantity}
                      onChange={(e) => setReqQuantity(e.target.value)}
                      className="w-full h-12 px-3.5 rounded-xl bg-[#0B0C0B] border border-white/15 focus:border-[#1DB954] focus:outline-none text-[1rem] text-[#F4F5F2] tabular-nums transition-colors duration-200"
                    >
                      <option value="20 a 50 unidades">20 a 50 unidades</option>
                      <option value="50 unidades">50 unidades</option>
                      <option value="100 unidades">100 unidades</option>
                      <option value="300+ unidades">300+ unidades</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="req-message"
                    className="block text-[0.875rem] font-medium text-[#D7DDD8] mb-2"
                  >
                    Detalhes do projeto
                  </label>
                  <textarea
                    id="req-message"
                    rows={3}
                    value={reqMessage}
                    onChange={(e) => setReqMessage(e.target.value)}
                    placeholder="Conte quantas faixas tem seu álbum, se já possui capa ou precisa de criação completa."
                    className="w-full p-4 rounded-xl bg-[#0B0C0B] border border-white/15 focus:border-[#1DB954] focus:outline-none text-[1rem] text-[#F4F5F2] placeholder:text-[#6E7771] transition-colors duration-200"
                  />
                </div>

                <label className="flex items-start gap-3 text-[0.875rem] text-[#C8CEC9] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqWantsListing}
                    onChange={(e) => setReqWantsListing(e.target.checked)}
                    className="w-4 h-4 mt-1 accent-[#1DB954] shrink-0"
                  />
                  <span>
                    Quero expor meu Mini CD para venda na vitrine do site após a produção
                  </span>
                </label>

                {reqError && (
                  <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-[0.875rem] text-red-200">
                    {reqError}
                  </div>
                )}
                {reqSuccess && (
                  <div className="p-4 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 text-[0.875rem] text-[#1DB954] flex items-center gap-2.5">
                    <Check className="w-4 h-4 shrink-0" />
                    Solicitação enviada com sucesso. Nossa equipe entrará em contato em breve.
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={reqSubmitting}
                    className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[1rem] transition-colors duration-200 cursor-pointer disabled:opacity-60"
                  >
                    {reqSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Enviar solicitação
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Minimalist Public Footer (No Admin Link Exposed) */}
      <footer className="border-t border-white/10 bg-[#0B0C0B]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[0.875rem] text-[#A3ABA5]">
          <span>NFC Mini Player · Edições musicais colecionáveis e produção sob demanda</span>
          <div className="flex items-center gap-6">
            <a href="#lancamentos" className="hover:text-[#F4F5F2] transition-colors duration-200">
              Vitrine
            </a>
            <a href="#produzir" className="hover:text-[#F4F5F2] transition-colors duration-200">
              Produzir
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/membros')}
              className="text-[#F4F5F2] hover:text-[#1DB954] transition-colors duration-200 cursor-pointer"
            >
              Área de Membros
            </button>
          </div>
        </div>
      </footer>

      {/* ==================== MODAL DE RELEASE, AMOSTRA (30s) & COMPRA ==================== */}
      {selectedAlbum && (
        <div
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={closeAlbumModal}
        >
          <div
            className="w-full max-w-3xl bg-[#131614] border border-white/15 rounded-2xl overflow-hidden shadow-2xl my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[0.875rem] font-medium text-[#1DB954]">
                  {selectedAlbum.catalog_origin === 'partner'
                    ? 'Artista parceiro'
                    : selectedAlbum.edition_number || 'Edição colecionável'}
                </p>
                <h3 className="font-display text-[1rem] font-bold text-[#F4F5F2] truncate mt-0.5">
                  {selectedAlbum.title} · {selectedAlbum.artist}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeAlbumModal}
                aria-label="Fechar"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#F4F5F2] transition-colors duration-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
                <div className="sm:col-span-5 aspect-square rounded-xl overflow-hidden border border-white/10 bg-[#0B0C0B]">
                  <CoverImage
                    src={selectedAlbum.cover_url}
                    alt={selectedAlbum.title}
                    title={selectedAlbum.title}
                    className="w-full h-full"
                    spinning={isPreviewPlaying}
                  />
                </div>

                <div className="sm:col-span-7 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-[0.875rem] text-[#A3ABA5] tabular-nums">
                    {selectedAlbum.release_year && <span>{selectedAlbum.release_year}</span>}
                    {selectedAlbum.genre && <span>· {selectedAlbum.genre}</span>}
                    <span>· {selectedAlbum.tracks?.length || 0} faixas</span>
                  </div>

                  {selectedAlbum.description && (
                    <div>
                      <h4 className="text-[0.875rem] font-bold text-[#F4F5F2] mb-1">
                        Release do álbum
                      </h4>
                      <p className="text-[1rem] text-[#C8CEC9] leading-relaxed whitespace-pre-line">
                        {selectedAlbum.description}
                      </p>
                    </div>
                  )}

                  {selectedAlbum.artist_bio && (
                    <div>
                      <h4 className="text-[0.875rem] font-bold text-[#F4F5F2] mb-1">
                        Sobre o artista
                      </h4>
                      <p className="text-[1rem] text-[#A3ABA5] leading-relaxed whitespace-pre-line">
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
                        className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[0.875rem] transition-colors duration-200"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        {selectedAlbum.price
                          ? `Comprar Mini CD (${selectedAlbum.price})`
                          : 'Comprar Mini CD físico'}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <a
                        href="#produzir"
                        onClick={closeAlbumModal}
                        className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[0.875rem] transition-colors duration-200"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        {selectedAlbum.price
                          ? `Encomendar (${selectedAlbum.price})`
                          : 'Solicitar compra'}
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        closeAlbumModal();
                        onNavigate('/membros');
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-full border border-white/20 hover:border-white/40 text-[0.875rem] font-medium text-[#F4F5F2] transition-colors duration-200 cursor-pointer"
                    >
                      <Crown className="w-4 h-4 text-[#1DB954]" />
                      Ouvir completo
                    </button>
                  </div>
                </div>
              </div>

              {/* 30s Sample Player */}
              <div className="bg-[#0B0C0B] border border-white/10 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[0.875rem] font-semibold text-[#F4F5F2] flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#1DB954]" />
                    Amostras de até 30 segundos
                  </span>
                  {previewTrack && (
                    <span className="text-[0.875rem] tabular-nums text-[#A3ABA5]">
                      {formatDuration(Math.min(previewTime, PREVIEW_LIMIT_SECONDS))} / 0:30
                    </span>
                  )}
                </div>

                {previewEndedNotice && (
                  <div className="p-3.5 rounded-lg bg-[#1DB954]/15 border border-[#1DB954]/30 text-[0.875rem] text-[#F4F5F2] flex flex-wrap items-center justify-between gap-3">
                    <span>
                      Prévia encerrada. Adquira o Mini CD físico ou assine a Área de Membros para ouvir completo.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        closeAlbumModal();
                        onNavigate('/membros');
                      }}
                      className="px-4 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#22D366] text-[#08100A] font-bold text-[0.875rem] transition-colors duration-200 cursor-pointer"
                    >
                      Ser membro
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
                          className="w-full py-3 px-2 flex items-center justify-between gap-3 hover:bg-white/5 rounded-lg text-left transition-colors duration-150 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 ${
                                active && isPreviewPlaying
                                  ? 'bg-[#1DB954] text-[#08100A]'
                                  : 'bg-white/10 text-[#F4F5F2]'
                              }`}
                            >
                              {active && isPreviewPlaying ? (
                                <Pause className="w-4 h-4 fill-current" />
                              ) : (
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              )}
                            </span>
                            <span
                              className={`text-[1rem] font-medium truncate ${
                                active ? 'text-[#1DB954]' : 'text-[#F4F5F2]'
                              }`}
                            >
                              {track.track_number}. {track.title}
                            </span>
                          </div>
                          <span className="text-[0.875rem] text-[#A3ABA5] tabular-nums shrink-0">
                            0:30
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[0.875rem] text-[#A3ABA5]">
                    Nenhuma faixa cadastrada para prévia.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
