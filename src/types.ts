export type AlbumStatus = 'draft' | 'published';
export type CatalogOrigin = 'own' | 'partner';
export type UserRole = 'admin' | 'member';
export type SubscriptionStatus = 'inactive' | 'active' | 'past_due' | 'canceled';
export type ProductionRequestStatus = 'new' | 'contacted' | 'in_production' | 'completed';
export type ObjetoNfcStatus = 'ativo' | 'desativado';

export interface ObjetoNfc {
  id: string;
  codigo: string;
  cliente_id: string | null;
  rotulo: string;
  conteudo_id: string;
  status: ObjetoNfcStatus;
  acessos: number;
  ultimo_acesso: string | null;
  criado_em: string;
}

export interface Track {
  id: string;
  album_id: string;
  title: string;
  audio_url: string;
  lyrics: string;
  credits: string;
  track_number: number;
  duration: number;
  created_at: string;
  updated_at: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  slug: string;
  cover_url: string;
  description: string;
  release_year: string;
  genre: string;
  credits: string;
  production: string;
  creative_process: string;
  edition_number: string;
  price?: string;
  buy_url?: string;
  artist_bio?: string;
  show_in_store?: boolean;
  is_featured?: boolean;
  catalog_origin?: CatalogOrigin;
  status: AlbumStatus;
  access_count?: number;
  created_at: string;
  updated_at: string;
  tracks?: Track[];
  track_count?: number;
  total_duration?: number;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  subscription_status: SubscriptionStatus;
  subscription_expires_at: string | null;
}

export interface ProductionRequest {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  artist_or_project: string;
  quantity: string;
  wants_store_listing: boolean;
  message: string;
  status: ProductionRequestStatus;
  created_at: string;
}

export interface AuthStatus {
  initialized: boolean;
  requiresSetup: boolean;
  usesEnvPasscode: boolean;
  authenticated: boolean;
}

export interface AdminOverview {
  metrics: {
    totalAlbums: number;
    publishedAlbums: number;
    draftAlbums: number;
    totalTracks: number;
    totalAccesses: number;
  };
  albums: Album[];
}
