import { Disc3, Headphones, Nfc, Play, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchPublicAlbums } from '../services/api';
import type { Album } from '../types';
import { formatTotalDuration } from '../utils/format';
import { CoverImage } from './CoverImage';

interface PublicCatalogProps {
  onNavigate: (path: string) => void;
}

export function PublicCatalog({ onNavigate }: PublicCatalogProps) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublicAlbums()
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

  const featuredAlbum = albums[0];

  return (
    <div className="min-h-screen bg-[#121212] text-[#F5F5F5] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#121212]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] rounded-md"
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
            <a
              href="#colecao"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Coleção
            </a>
            <a
              href="#como-funciona"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Como funciona
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Painel do Criador
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Spotlight */}
        <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16 border-b border-white/10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-sm font-medium text-[#1DB954] tracking-wide">
                Álbuns musicais colecionáveis com NFC
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                Aproxime o Mini CD do celular e ouça a edição completa
              </h1>
              <p className="text-base sm:text-lg text-neutral-300 max-w-2xl leading-relaxed">
                Cada Mini CD físico abre uma página exclusiva no navegador do seu smartphone — sem
                instalar aplicativos, com músicas, letras e encarte completo do artista.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                {featuredAlbum ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/album/${featuredAlbum.slug}`)}
                    className="inline-flex items-center gap-3 px-6 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-semibold text-base transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    Ouvir {featuredAlbum.title}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin')}
                    className="inline-flex items-center gap-3 px-6 py-3.5 min-h-[48px] rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-[#0B0B0B] font-semibold text-base transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    Cadastrar Primeiro Álbum
                  </button>
                )}

                <a
                  href="#colecao"
                  className="inline-flex items-center gap-2 px-5 py-3.5 min-h-[48px] rounded-full border border-white/15 hover:border-white/35 text-neutral-200 hover:text-white text-sm font-medium transition-colors whitespace-nowrap"
                >
                  Explorar edições
                </a>
              </div>
            </div>

            {/* Featured Mini CD Visual */}
            <div className="lg:col-span-5">
              {featuredAlbum ? (
                <button
                  type="button"
                  onClick={() => onNavigate(`/album/${featuredAlbum.slug}`)}
                  className="w-full text-left group bg-[#181818] hover:bg-[#202020] border border-white/10 rounded-2xl p-5 transition-colors cursor-pointer"
                >
                  <div className="relative aspect-square w-full max-w-[340px] mx-auto rounded-xl overflow-hidden shadow-2xl">
                    <CoverImage
                      src={featuredAlbum.cover_url}
                      alt={`Capa de ${featuredAlbum.title}`}
                      title={featuredAlbum.title}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-neutral-300 truncate">
                          /album/{featuredAlbum.slug}
                        </p>
                        <p className="font-display font-bold text-lg text-white truncate">
                          {featuredAlbum.title}
                        </p>
                      </div>
                      <span className="w-12 h-12 rounded-full bg-[#1DB954] text-[#0B0B0B] flex items-center justify-center shrink-0 shadow-lg group-hover:scale-105 transition-transform">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="aspect-square max-w-[340px] mx-auto rounded-2xl bg-[#181818] border border-white/10 flex flex-col items-center justify-center p-8 text-center">
                  <Disc3 className="w-16 h-16 text-[#1DB954] mb-4" />
                  <p className="font-display font-semibold text-lg text-white">
                    Nenhum Mini CD publicado
                  </p>
                  <p className="text-sm text-neutral-400 mt-1">
                    Acesse o Painel do Criador para publicar seu primeiro álbum.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Published Editions Grid */}
        <section id="colecao" className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Edições Publicadas
              </h2>
              <p className="text-sm text-neutral-400 mt-1">
                Selecione um Mini CD abaixo para abrir o tocador musical e acompanhar o encarte.
              </p>
            </div>
            {!loading && !error && (
              <span className="text-sm text-neutral-400 tabular-nums">
                {albums.length} {albums.length === 1 ? 'álbum disponível' : 'álbuns disponíveis'}
              </span>
            )}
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
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : albums.length === 0 ? (
            <div className="bg-[#181818] border border-white/10 rounded-xl p-10 text-center">
              <Disc3 className="w-12 h-12 text-neutral-500 mx-auto mb-3" />
              <p className="font-display text-lg font-semibold text-white">
                Ainda não há álbuns publicados
              </p>
              <p className="text-sm text-neutral-400 mt-1 max-w-md mx-auto">
                Os álbuns salvos como rascunho ficam ocultos ao público até serem publicados no painel administrativo.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="mt-5 px-5 py-2.5 rounded-lg bg-[#1DB954] text-[#0B0B0B] text-sm font-semibold cursor-pointer"
              >
                Ir para o Painel
              </button>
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
                  <div className="relative aspect-square w-full rounded-lg overflow-hidden mb-4 shadow-md">
                    <CoverImage
                      src={album.cover_url}
                      alt={`Capa do álbum ${album.title}`}
                      title={album.title}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute bottom-3 right-3 w-12 h-12 rounded-full bg-[#1DB954] text-[#0B0B0B] flex items-center justify-center shadow-lg opacity-95 sm:opacity-0 sm:translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {album.title}
                  </h3>
                  <p className="text-sm text-neutral-300 truncate mt-0.5">{album.artist}</p>

                  <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-neutral-400 tabular-nums">
                    <span className="truncate">
                      {[
                        album.release_year,
                        `${album.track_count || 0} ${album.track_count === 1 ? 'faixa' : 'faixas'}`,
                        album.total_duration ? formatTotalDuration(album.total_duration) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className="font-mono-tabular text-neutral-500 shrink-0">
                      /{album.slug}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* How NFC Works Section */}
        <section id="como-funciona" className="border-t border-white/10 bg-[#161616]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl font-bold text-white">
                Pensado para ouvir sem complicação
              </h2>
              <p className="text-sm sm:text-base text-neutral-400 mt-1.5">
                Experiência direta do objeto físico para a tela do celular, mantendo o endereço NFC permanente mesmo quando o artista atualiza faixas ou letras.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#1B1B1B] border border-white/10 rounded-xl p-6">
                <Nfc className="w-7 h-7 text-[#1DB954] mb-4" />
                <h3 className="font-display text-base font-bold text-white">
                  1. Aproxime o Mini CD
                </h3>
                <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
                  Encoste a etiqueta NFC do Mini CD na parte traseira do smartphone. O link permanente abre automaticamente no navegador.
                </p>
              </div>

              <div className="bg-[#1B1B1B] border border-white/10 rounded-xl p-6">
                <Headphones className="w-7 h-7 text-[#1DB954] mb-4" />
                <h3 className="font-display text-base font-bold text-white">
                  2. Toque no Play
                </h3>
                <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
                  Botões grandes e diretos para ouvir as músicas na hora, avançar faixas, ajustar o volume e acompanhar o progresso.
                </p>
              </div>

              <div className="bg-[#1B1B1B] border border-white/10 rounded-xl p-6">
                <Smartphone className="w-7 h-7 text-[#1DB954] mb-4" />
                <h3 className="font-display text-base font-bold text-white">
                  3. Explore letras e encarte
                </h3>
                <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
                  Leia as letras completas e a ficha técnica da edição colecionável sem interromper a música que está tocando.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-[#121212]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1DB954]" />
            <span>NFC Mini Player · Edições musicais colecionáveis</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            Acesso Administrativo
          </button>
        </div>
      </footer>
    </div>
  );
}
