import { getSupabase, supabaseAnonKey, supabaseUrl } from '../lib/supabase';
import type {
  AdminOverview,
  Album,
  AlbumStatus,
  CatalogOrigin,
  ObjetoNfc,
  ObjetoNfcStatus,
  ProductionRequest,
  ProductionRequestStatus,
  Track,
  UserProfile,
} from '../types';
import { slugifyText } from '../utils/format';

function sanitizeText(value: unknown, maxLen = 4000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

// ---------- AUTH & PROFILE ----------

export async function fetchCurrentUserProfile(): Promise<UserProfile | null> {
  const sb = getSupabase();
  const {
    data: { session },
  } = await sb.auth.getSession();

  if (!session?.user) return null;

  const { data, error } = await sb
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error || !data) {
    return {
      id: session.user.id,
      email: session.user.email || '',
      full_name: '',
      role: 'member',
      subscription_status: 'inactive',
      subscription_expires_at: null,
    };
  }

  return data as UserProfile;
}

// ---------- PUBLIC STOREFRONT & PLAYER QUERIES ----------

export async function fetchStoreAlbums(): Promise<Album[]> {
  const sb = getSupabase();
  const { data: albumsData, error: albumsError } = await sb
    .from('albums')
    .select('*')
    .eq('status', 'published')
    .order('is_featured', { ascending: false })
    .order('created_at', { ascending: false });

  if (albumsError) throw new Error('Não foi possível carregar os álbuns no momento.');

  const albums = ((albumsData || []) as Album[]).filter(
    (a) => a.show_in_store !== false
  );
  if (albums.length === 0) return [];

  const albumIds = albums.map((a) => a.id);
  const { data: tracksData } = await sb
    .from('tracks')
    .select('*')
    .in('album_id', albumIds)
    .order('track_number', { ascending: true });

  const tracksByAlbum = new Map<string, Track[]>();
  for (const t of (tracksData || []) as Track[]) {
    const list = tracksByAlbum.get(t.album_id) || [];
    list.push(t);
    tracksByAlbum.set(t.album_id, list);
  }

  return albums.map((album) => {
    const albTracks = tracksByAlbum.get(album.id) || [];
    return {
      ...album,
      tracks: albTracks,
      track_count: albTracks.length,
      total_duration: albTracks.reduce((sum, t) => sum + (t.duration || 0), 0),
    };
  });
}

export async function fetchPublicAlbums(): Promise<Album[]> {
  return fetchStoreAlbums();
}

export async function fetchAlbumBySlug(slug: string, isAdmin: boolean): Promise<Album> {
  const cleanSlug = slugifyText(slug);
  if (!cleanSlug) throw new Error('Álbum não encontrado.');

  const sb = getSupabase();
  const { data: album, error } = await sb
    .from('albums')
    .select('*')
    .eq('slug', cleanSlug)
    .maybeSingle();

  if (error) throw new Error('Não foi possível carregar o álbum.');
  if (!album) {
    throw new Error('Este código NFC não corresponde a nenhum álbum cadastrado.');
  }
  if (album.status !== 'published' && !isAdmin) {
    throw new Error('Este álbum ainda está em preparação e não foi publicado.');
  }

  const { data: tracksData, error: tracksError } = await sb
    .from('tracks')
    .select('*')
    .eq('album_id', album.id)
    .order('track_number', { ascending: true });

  if (tracksError) throw new Error('Erro ao carregar as faixas do álbum.');

  return {
    ...(album as Album),
    tracks: (tracksData || []) as Track[],
  };
}

export async function trackAlbumAccess(slug: string): Promise<void> {
  const cleanSlug = slugifyText(slug);
  if (!cleanSlug) return;
  try {
    const sb = getSupabase();
    await sb.rpc('increment_album_access', { album_slug: cleanSlug });
  } catch {
    // Non-blocking analytics call; never interrupt playback
  }
}

// ---------- PRODUCTION REQUESTS (PUBLIC FORM + ADMIN) ----------

export async function submitProductionRequest(input: {
  name: string;
  email: string;
  whatsapp: string;
  artist_or_project: string;
  quantity: string;
  wants_store_listing: boolean;
  message: string;
}): Promise<void> {
  const sb = getSupabase();
  const name = sanitizeText(input.name, 120);
  const email = sanitizeText(input.email, 160);
  if (!name || !email) {
    throw new Error('Informe seu nome e e-mail para contato.');
  }

  const { error } = await sb.from('production_requests').insert({
    name,
    email,
    whatsapp: sanitizeText(input.whatsapp, 40),
    artist_or_project: sanitizeText(input.artist_or_project, 160),
    quantity: sanitizeText(input.quantity, 80),
    wants_store_listing: Boolean(input.wants_store_listing),
    message: sanitizeText(input.message, 2500),
    status: 'new',
  });

  if (error) {
    throw new Error('Não foi possível enviar sua solicitação. Tente novamente em instantes.');
  }
}

export async function fetchProductionRequests(): Promise<ProductionRequest[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('production_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message || 'Erro ao carregar solicitações.');
  return (data || []) as ProductionRequest[];
}

export async function updateProductionRequestStatus(
  id: string,
  status: ProductionRequestStatus
): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from('production_requests')
    .update({ status })
    .eq('id', id);

  if (error) throw new Error(error.message || 'Erro ao atualizar status da solicitação.');
}

export async function deleteProductionRequest(id: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from('production_requests').delete().eq('id', id);
  if (error) throw new Error(error.message || 'Erro ao excluir solicitação.');
}

// ---------- ADMIN OVERVIEW & ALBUMS ----------

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const sb = getSupabase();
  const [{ data: albumsData, error: albumsError }, { data: tracksData, error: tracksError }] =
    await Promise.all([
      sb.from('albums').select('*').order('updated_at', { ascending: false }),
      sb.from('tracks').select('id, album_id, duration'),
    ]);

  if (albumsError) throw new Error(albumsError.message || 'Erro ao carregar álbuns.');
  if (tracksError) throw new Error(tracksError.message || 'Erro ao carregar faixas.');

  const rawAlbums = (albumsData || []) as Album[];
  const rawTracks = (tracksData || []) as Array<{ id: string; album_id: string; duration: number }>;

  const statsMap = new Map<string, { count: number; duration: number }>();
  for (const t of rawTracks) {
    const prev = statsMap.get(t.album_id) || { count: 0, duration: 0 };
    statsMap.set(t.album_id, {
      count: prev.count + 1,
      duration: prev.duration + (t.duration || 0),
    });
  }

  const albums = rawAlbums.map((album) => {
    const stats = statsMap.get(album.id) || { count: 0, duration: 0 };
    return {
      ...album,
      track_count: stats.count,
      total_duration: stats.duration,
    };
  });

  const publishedAlbums = albums.filter((a) => a.status === 'published').length;
  const totalAccesses = albums.reduce((sum, a) => sum + (a.access_count || 0), 0);
  return {
    metrics: {
      totalAlbums: albums.length,
      publishedAlbums,
      draftAlbums: albums.length - publishedAlbums,
      totalTracks: rawTracks.length,
      totalAccesses,
    },
    albums,
  };
}

export async function fetchAdminAlbum(id: string): Promise<Album> {
  const sb = getSupabase();
  const { data: album, error } = await sb.from('albums').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message || 'Erro ao carregar álbum.');
  if (!album) throw new Error('Álbum não encontrado.');

  const { data: tracksData, error: tracksError } = await sb
    .from('tracks')
    .select('*')
    .eq('album_id', id)
    .order('track_number', { ascending: true });

  if (tracksError) throw new Error(tracksError.message || 'Erro ao carregar faixas.');

  return {
    ...(album as Album),
    tracks: (tracksData || []) as Track[],
  };
}

export interface AlbumUpsertInput {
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
}

export async function createAlbum(input: AlbumUpsertInput): Promise<Album> {
  const sb = getSupabase();
  const title = sanitizeText(input.title, 140);
  const artist = sanitizeText(input.artist, 140);
  if (!title || !artist) {
    throw new Error('Título do álbum e nome do artista são obrigatórios.');
  }

  const baseSlug = slugifyText(input.slug || title) || `mini-cd-${Date.now().toString().slice(-4)}`;
  const { data: existingSlugs } = await sb
    .from('albums')
    .select('slug')
    .like('slug', `${baseSlug}%`);

  const used = new Set((existingSlugs || []).map((r: { slug: string }) => r.slug));
  let finalSlug = baseSlug;
  let suffix = 2;
  while (used.has(finalSlug)) {
    finalSlug = `${baseSlug}-${suffix++}`;
  }

  const { data, error } = await sb
    .from('albums')
    .insert({
      title,
      artist,
      slug: finalSlug,
      cover_url: sanitizeText(input.cover_url, 1000),
      description: sanitizeText(input.description, 2000),
      release_year: sanitizeText(input.release_year, 16),
      genre: sanitizeText(input.genre, 80),
      credits: sanitizeText(input.credits, 2000),
      production: sanitizeText(input.production, 1000),
      creative_process: sanitizeText(input.creative_process, 2000),
      edition_number: sanitizeText(input.edition_number, 100),
      price: sanitizeText(input.price, 40),
      buy_url: sanitizeText(input.buy_url, 1000),
      artist_bio: sanitizeText(input.artist_bio, 2000),
      show_in_store: input.show_in_store ?? true,
      is_featured: Boolean(input.is_featured),
      catalog_origin: input.catalog_origin === 'partner' ? 'partner' : 'own',
      status: input.status === 'published' ? 'published' : 'draft',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Erro ao criar álbum.');
  }

  return { ...(data as Album), tracks: [] };
}

export async function updateAlbum(id: string, input: AlbumUpsertInput): Promise<Album> {
  const sb = getSupabase();
  const title = sanitizeText(input.title, 140);
  const artist = sanitizeText(input.artist, 140);
  if (!title || !artist) {
    throw new Error('Título do álbum e nome do artista são obrigatórios.');
  }

  const nextSlug = slugifyText(input.slug);
  if (nextSlug) {
    const { data: conflict } = await sb
      .from('albums')
      .select('id')
      .eq('slug', nextSlug)
      .neq('id', id)
      .maybeSingle();

    if (conflict) {
      throw new Error('Este código NFC já está em uso por outro álbum.');
    }
  }

  const updatePayload: Record<string, unknown> = {
    title,
    artist,
    cover_url: sanitizeText(input.cover_url, 1000),
    description: sanitizeText(input.description, 2000),
    release_year: sanitizeText(input.release_year, 16),
    genre: sanitizeText(input.genre, 80),
    credits: sanitizeText(input.credits, 2000),
    production: sanitizeText(input.production, 1000),
    creative_process: sanitizeText(input.creative_process, 2000),
    edition_number: sanitizeText(input.edition_number, 100),
    price: sanitizeText(input.price, 40),
    buy_url: sanitizeText(input.buy_url, 1000),
    artist_bio: sanitizeText(input.artist_bio, 2000),
    show_in_store: input.show_in_store ?? true,
    is_featured: Boolean(input.is_featured),
    catalog_origin: input.catalog_origin === 'partner' ? 'partner' : 'own',
    status: input.status === 'published' ? 'published' : 'draft',
  };
  if (nextSlug) updatePayload.slug = nextSlug;

  const { data, error } = await sb
    .from('albums')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Erro ao atualizar álbum.');
  }

  const { data: tracksData } = await sb
    .from('tracks')
    .select('*')
    .eq('album_id', id)
    .order('track_number', { ascending: true });

  return { ...(data as Album), tracks: (tracksData || []) as Track[] };
}

export async function updateAlbumStatus(id: string, status: AlbumStatus): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from('albums')
    .update({ status: status === 'published' ? 'published' : 'draft' })
    .eq('id', id);

  if (error) throw new Error(error.message || 'Erro ao alterar status do álbum.');
}

export async function deleteAlbum(id: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from('albums').delete().eq('id', id);
  if (error) throw new Error(error.message || 'Erro ao excluir álbum.');
}

// ---------- TRACKS ----------

export async function addTrack(
  albumId: string,
  input: { title: string; audio_url: string; duration: number; lyrics: string; credits: string }
): Promise<Track> {
  const sb = getSupabase();
  const title = sanitizeText(input.title, 160);
  const audio_url = sanitizeText(input.audio_url, 1000);
  if (!title || !audio_url) {
    throw new Error('Título da música e arquivo de áudio válido são obrigatórios.');
  }

  const { data: existing } = await sb
    .from('tracks')
    .select('track_number')
    .eq('album_id', albumId)
    .order('track_number', { ascending: false })
    .limit(1);

  const nextNumber = existing && existing.length > 0 ? existing[0].track_number + 1 : 1;

  const { data, error } = await sb
    .from('tracks')
    .insert({
      album_id: albumId,
      title,
      audio_url,
      lyrics: sanitizeText(input.lyrics, 12000),
      credits: sanitizeText(input.credits, 500),
      track_number: nextNumber,
      duration: Math.max(0, Math.round(Number(input.duration) || 0)),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Não foi possível adicionar a faixa.');
  }

  await sb.from('albums').update({ updated_at: new Date().toISOString() }).eq('id', albumId);
  return data as Track;
}

export async function updateTrack(
  trackId: string,
  input: { title: string; audio_url: string; duration: number; lyrics: string; credits: string }
): Promise<Track> {
  const sb = getSupabase();
  const title = sanitizeText(input.title, 160);
  const audio_url = sanitizeText(input.audio_url, 1000);
  if (!title || !audio_url) {
    throw new Error('Título e áudio válido são obrigatórios.');
  }

  const { data, error } = await sb
    .from('tracks')
    .update({
      title,
      audio_url,
      lyrics: sanitizeText(input.lyrics, 12000),
      credits: sanitizeText(input.credits, 500),
      duration: Math.max(0, Math.round(Number(input.duration) || 0)),
    })
    .eq('id', trackId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Erro ao atualizar faixa.');
  }

  const updated = data as Track;
  await sb
    .from('albums')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', updated.album_id);

  return updated;
}

export async function reorderTracks(albumId: string, trackIds: string[]): Promise<Track[]> {
  const sb = getSupabase();
  await Promise.all(
    trackIds.map((id, index) =>
      sb.from('tracks').update({ track_number: index + 1 }).eq('id', id).eq('album_id', albumId)
    )
  );
  await sb.from('albums').update({ updated_at: new Date().toISOString() }).eq('id', albumId);

  const { data } = await sb
    .from('tracks')
    .select('*')
    .eq('album_id', albumId)
    .order('track_number', { ascending: true });

  return (data || []) as Track[];
}

export async function deleteTrack(trackId: string): Promise<void> {
  const sb = getSupabase();
  const { data: target } = await sb
    .from('tracks')
    .select('album_id')
    .eq('id', trackId)
    .maybeSingle();

  const { error } = await sb.from('tracks').delete().eq('id', trackId);
  if (error) throw new Error(error.message || 'Erro ao excluir faixa.');

  if (target?.album_id) {
    const { data: remaining } = await sb
      .from('tracks')
      .select('id')
      .eq('album_id', target.album_id)
      .order('track_number', { ascending: true });

    if (remaining && remaining.length > 0) {
      await Promise.all(
        remaining.map((t: { id: string }, idx: number) =>
          sb.from('tracks').update({ track_number: idx + 1 }).eq('id', t.id)
        )
      );
    }
  }
}

// ---------- DIRECT STORAGE UPLOAD WITH PROGRESS ----------

export async function uploadMediaToStorage(
  bucket: 'covers' | 'audio',
  file: File,
  onProgress: (percent: number) => void
): Promise<{ url: string }> {
  const sb = getSupabase();

  const maxBytes = bucket === 'covers' ? 10 * 1024 * 1024 : 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      bucket === 'covers'
        ? 'A capa deve ter no máximo 10 MB.'
        : 'O arquivo de áudio deve ter no máximo 50 MB.'
    );
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || (bucket === 'covers' ? 'jpg' : 'mp3');
  const filePath = `${crypto.randomUUID()}.${ext}`;

  const {
    data: { session },
  } = await sb.auth.getSession();

  if (!session?.access_token) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  const endpoint = `${supabaseUrl}/storage/v1/object/${bucket}/${filePath}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    xhr.setRequestHeader('apikey', supabaseAnonKey);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        let msg = 'Falha ao enviar arquivo para o Storage.';
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (parsed.message || parsed.error) msg = parsed.message || parsed.error;
        } catch {
          // Ignore parse error
        }
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => reject(new Error('Erro de conexão durante o envio do arquivo.'));
    xhr.send(file);
  });

  const { data } = sb.storage.from(bucket).getPublicUrl(filePath);
  return { url: data.publicUrl };
}

// ---------- BACKUP & RESTORE ----------

export async function exportBackupJson(): Promise<{
  exported_at: string;
  version: string;
  albums: Album[];
  tracks: Track[];
}> {
  const sb = getSupabase();
  const [{ data: albums, error: albErr }, { data: tracks, error: trkErr }] = await Promise.all([
    sb.from('albums').select('*').order('created_at', { ascending: true }),
    sb.from('tracks').select('*').order('track_number', { ascending: true }),
  ]);

  if (albErr || trkErr) {
    throw new Error('Falha ao exportar dados do banco.');
  }

  return {
    exported_at: new Date().toISOString(),
    version: '1.0',
    albums: (albums || []) as Album[],
    tracks: (tracks || []) as Track[],
  };
}

export async function restoreBackupJson(payload: {
  albums?: unknown;
  tracks?: unknown;
}): Promise<{ albumsCount: number; tracksCount: number }> {
  if (!Array.isArray(payload.albums) || !Array.isArray(payload.tracks)) {
    throw new Error('Arquivo de backup inválido. Verifique o formato JSON.');
  }

  const sb = getSupabase();

  const safeAlbums = payload.albums
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a) => ({
      id: sanitizeText(a.id, 80) || crypto.randomUUID(),
      title: sanitizeText(a.title, 140) || 'Álbum sem título',
      artist: sanitizeText(a.artist, 140) || 'Artista',
      slug: slugifyText(sanitizeText(a.slug, 64)) || `album-${crypto.randomUUID().slice(0, 6)}`,
      cover_url: sanitizeText(a.cover_url, 1000),
      description: sanitizeText(a.description, 2000),
      release_year: sanitizeText(a.release_year, 16),
      genre: sanitizeText(a.genre, 80),
      credits: sanitizeText(a.credits, 2000),
      production: sanitizeText(a.production, 1000),
      creative_process: sanitizeText(a.creative_process, 2000),
      edition_number: sanitizeText(a.edition_number, 100),
      price: sanitizeText(a.price, 40),
      buy_url: sanitizeText(a.buy_url, 1000),
      artist_bio: sanitizeText(a.artist_bio, 2000),
      show_in_store: a.show_in_store !== false,
      is_featured: Boolean(a.is_featured),
      catalog_origin: a.catalog_origin === 'partner' ? 'partner' : 'own',
      status: a.status === 'published' ? 'published' : 'draft',
      access_count: typeof a.access_count === 'number' ? Math.max(0, Math.round(a.access_count)) : 0,
    }));

  if (safeAlbums.length > 0) {
    const { error: albErr } = await sb.from('albums').upsert(safeAlbums, { onConflict: 'id' });
    if (albErr) throw new Error(albErr.message || 'Erro ao restaurar álbuns.');
  }

  const albumIds = new Set(safeAlbums.map((a) => a.id));
  const safeTracks = payload.tracks
    .filter(
      (t): t is Record<string, unknown> =>
        Boolean(t && typeof t === 'object' && typeof t.album_id === 'string' && albumIds.has(t.album_id))
    )
    .map((t, index) => ({
      id: sanitizeText(t.id, 80) || crypto.randomUUID(),
      album_id: String(t.album_id),
      title: sanitizeText(t.title, 160) || `Faixa ${index + 1}`,
      audio_url: sanitizeText(t.audio_url, 1000),
      lyrics: sanitizeText(t.lyrics, 12000),
      credits: sanitizeText(t.credits, 500),
      track_number: Math.max(1, Math.round(Number(t.track_number) || index + 1)),
      duration: Math.max(0, Math.round(Number(t.duration) || 0)),
    }))
    .filter((t) => Boolean(t.audio_url));

  if (safeTracks.length > 0) {
    const { error: trkErr } = await sb.from('tracks').upsert(safeTracks, { onConflict: 'id' });
    if (trkErr) throw new Error(trkErr.message || 'Erro ao restaurar faixas.');
  }

  return { albumsCount: safeAlbums.length, tracksCount: safeTracks.length };
}

// ---------- OBJETOS NFC (CÓDIGO ÚNICO POR OBJETO FÍSICO) ----------

const NFC_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateObjetoCode(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += NFC_CODE_ALPHABET[bytes[i] % NFC_CODE_ALPHABET.length];
  }
  return code;
}

export async function fetchObjetosNfc(): Promise<ObjetoNfc[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('objetos_nfc')
    .select('*')
    .order('criado_em', { ascending: false });

  if (error) throw new Error(error.message || 'Erro ao carregar objetos NFC.');
  return (data || []) as ObjetoNfc[];
}

export async function createObjetosNfc(
  conteudoId: string,
  rotulos: string[]
): Promise<ObjetoNfc[]> {
  const sb = getSupabase();
  const {
    data: { session },
  } = await sb.auth.getSession();

  const clienteId = session?.user?.id || null;
  const created: ObjetoNfc[] = [];

  for (const rawRotulo of rotulos) {
    const rotulo = sanitizeText(rawRotulo, 120);
    let inserted: ObjetoNfc | null = null;
    let lastError: string | null = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const codigo = generateObjetoCode(8);
      const { data, error } = await sb
        .from('objetos_nfc')
        .insert({
          codigo,
          cliente_id: clienteId,
          rotulo,
          conteudo_id: conteudoId,
          status: 'ativo',
        })
        .select('*')
        .single();

      if (!error && data) {
        inserted = data as ObjetoNfc;
        break;
      }
      if (error?.code !== '23505') {
        lastError = error?.message || 'Erro ao criar objeto NFC.';
        break;
      }
    }

    if (!inserted) {
      throw new Error(lastError || 'Não foi possível gerar um código único. Tente novamente.');
    }
    created.push(inserted);
  }

  return created;
}

export async function updateObjetoNfcStatus(
  id: string,
  status: ObjetoNfcStatus
): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from('objetos_nfc')
    .update({ status })
    .eq('id', id);

  if (error) throw new Error(error.message || 'Erro ao atualizar status do objeto.');
}

export async function resolverObjetoNfc(codigo: string): Promise<string | null> {
  const clean = sanitizeText(codigo, 32).toUpperCase();
  if (!clean) return null;
  const sb = getSupabase();
  const { data, error } = await sb.rpc('resolver_objeto_nfc', { p_codigo: clean });
  if (error || typeof data !== 'string' || !data) return null;
  return data;
}
