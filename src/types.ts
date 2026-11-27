export type AlbumStatus = 'draft' | 'published';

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
  status: AlbumStatus;
  created_at: string;
  updated_at: string;
  tracks?: Track[];
  track_count?: number;
  total_duration?: number;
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
  };
  albums: Album[];
}
