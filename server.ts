import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'database.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const COVERS_DIR = path.join(UPLOADS_DIR, 'covers');
const AUDIO_DIR = path.join(UPLOADS_DIR, 'audio');
const SEEDED_AUDIO_DIR = path.join(DATA_DIR, 'seeded-audio');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

type AlbumStatus = 'draft' | 'published';

interface StoredAlbum {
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
}

interface StoredTrack {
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

interface DatabaseSchema {
  adminAuth?: {
    salt: string;
    passwordHash: string;
    updatedAt: string;
  };
  albums: StoredAlbum[];
  tracks: StoredTrack[];
}

// Write mutex to guarantee atomic JSON persistence without race conditions
let writeQueue: Promise<void> = Promise.resolve();

function generateHarmonicWav(
  filePath: string,
  frequencies: number[],
  durationSeconds: number,
  tempoBpm: number
): void {
  if (fs.existsSync(filePath)) return;
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const dataSize = numSamples * 2; // 16-bit mono
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const beatPeriod = 60 / tempoBpm;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, (durationSeconds - t) / 2.2);
    const env = fadeIn * fadeOut;

    const chordIndex = Math.floor(t / (beatPeriod * 4)) % frequencies.length;
    const rootFreq = frequencies[chordIndex];
    const thirdFreq = rootFreq * 1.25;
    const fifthFreq = rootFreq * 1.5;

    // Gentle arpeggio pulse synced to tempo
    const beatPhase = (t % beatPeriod) / beatPeriod;
    const pulse = 0.55 + 0.45 * Math.exp(-beatPhase * 3.2);

    const s1 = Math.sin(2 * Math.PI * rootFreq * t) * 0.36;
    const s2 = Math.sin(2 * Math.PI * thirdFreq * t) * 0.24 * pulse;
    const s3 = Math.sin(2 * Math.PI * fifthFreq * t) * 0.22;
    const warmth = Math.sin(2 * Math.PI * (rootFreq * 0.5) * t) * 0.18;

    const sample = Math.max(-0.95, Math.min(0.95, (s1 + s2 + s3 + warmth) * env * 0.45));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  fs.writeFileSync(filePath, buffer);
}

async function ensureDirectoriesAndSeed(): Promise<void> {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  await fsp.mkdir(COVERS_DIR, { recursive: true });
  await fsp.mkdir(AUDIO_DIR, { recursive: true });
  await fsp.mkdir(SEEDED_AUDIO_DIR, { recursive: true });

  // Generate playable warm ambient WAV tracks for seeded collector albums
  const audioSpecs: Array<{ name: string; freqs: number[]; dur: number; bpm: number }> = [
    { name: 'horizontes-01.wav', freqs: [220, 261.63, 293.66, 246.94], dur: 28, bpm: 78 },
    { name: 'horizontes-02.wav', freqs: [261.63, 293.66, 329.63, 261.63], dur: 32, bpm: 84 },
    { name: 'horizontes-03.wav', freqs: [196, 246.94, 293.66, 220], dur: 26, bpm: 72 },
    { name: 'horizontes-04.wav', freqs: [246.94, 293.66, 329.63, 220], dur: 34, bpm: 80 },
    { name: 'sinal-01.wav', freqs: [174.61, 220, 261.63, 196], dur: 30, bpm: 68 },
    { name: 'sinal-02.wav', freqs: [196, 233.08, 293.66, 261.63], dur: 36, bpm: 74 },
    { name: 'sinal-03.wav', freqs: [164.81, 196, 246.94, 220], dur: 29, bpm: 66 },
    { name: 'acustica-01.wav', freqs: [220, 277.18, 329.63, 246.94], dur: 30, bpm: 88 },
  ];

  for (const spec of audioSpecs) {
    generateHarmonicWav(path.join(SEEDED_AUDIO_DIR, spec.name), spec.freqs, spec.dur, spec.bpm);
  }

  if (!fs.existsSync(DB_PATH)) {
    const now = new Date().toISOString();
    const album1Id = 'alb-horizontes-001';
    const album2Id = 'alb-sinal-002';
    const album3Id = 'alb-acustica-003';

    const initialDb: DatabaseSchema = {
      albums: [
        {
          id: album1Id,
          title: 'Horizontes de Vidro',
          artist: 'Clara Mendes',
          slug: 'mini-cd-001',
          cover_url: '/src/assets/images/album_cover_horizontes_1795784971649.jpg',
          description:
            'Um mini álbum gravado entre a madrugada e o amanhecer em Belo Horizonte, unindo violões preparados, sintetizadores analógicos e ecos de arquitetura.',
          release_year: '2026',
          genre: 'MPB Contemporânea / Indie',
          credits: 'Composição e voz por Clara Mendes. Arranjos de cordas por Rafael Tavares.',
          production: 'Produzido por Clara Mendes & Estúdio Serra no Inverno de 2026.',
          creative_process:
            'Cada faixa nasceu de notas de voz gravadas no celular ao caminhar pela cidade vazia antes das seis da manhã. Este Mini CD reúne as quatro gravações finais sem cortes digitais.',
          edition_number: 'Edição #001 · Tiragem de 300 cópias',
          status: 'published',
          created_at: now,
          updated_at: now,
        },
        {
          id: album2Id,
          title: 'Sinal Noturno',
          artist: 'Estúdio Meridiano',
          slug: 'mini-cd-002',
          cover_url: '/src/assets/images/album_cover_sinal_noturno_1795784971624.jpg',
          description:
            'Três peças instrumentais e vocais para escuta contínua em fones de ouvido, inspiradas em transmissões de rádio em ondas curtas.',
          release_year: '2026',
          genre: 'Ambient / Eletrônica Orgânica',
          credits: 'Sintetizadores e programação por Bruno Lemos. Mixagem por Helena Duarte.',
          production: 'Masterização em fita magnética por Estúdio Meridiano, São Paulo.',
          creative_process:
            'Desenvolvido especialmente para o formato físico em Mini CD com tag NFC, convidando o ouvinte a desacelerar e acompanhar as notas do encarte.',
          edition_number: 'Edição #002 · Série Prisma',
          status: 'published',
          created_at: now,
          updated_at: now,
        },
        {
          id: album3Id,
          title: 'Sessão Acústica No. 3',
          artist: 'Mateus & O Trio',
          slug: 'mini-cd-003',
          cover_url: '/src/assets/images/album_cover_sessao_acustica_1795784972374.jpg',
          description:
            'Registro íntimo em sala de madeira com apenas um microfone valvulado central. Álbum em preparação para o próximo lançamento colecionável.',
          release_year: '2026',
          genre: 'Folk / Acústico',
          credits: 'Voz e violão aço por Mateus Ribeiro. Baixo acústico por Lucas Prado.',
          production: 'Gravação ao vivo sem overdubs na Casa Amarela.',
          creative_process: 'Ainda em revisão final de letras antes da gravação das etiquetas NFC.',
          edition_number: 'Edição #003 · Pré-lançamento',
          status: 'draft',
          created_at: now,
          updated_at: now,
        },
      ],
      tracks: [
        {
          id: 'trk-001-1',
          album_id: album1Id,
          title: 'Porta Amarela',
          audio_url: '/seeded-audio/horizontes-01.wav',
          lyrics:
            'Quando a rua ainda dorme em cinza\nHá uma fresta acesa no portão\nO café esfria sobre a mesa\nEnquanto o vento muda a direção\n\nGuardei o som da chuva no compasso\nDe quem aprende a andar devagar\nSe o dia demorar para abrir espaço\nA melodia sabe esperar',
          credits: 'Voz, violão e Rhodes: Clara Mendes · Percussão leve: Tiago Costa',
          track_number: 1,
          duration: 28,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-001-2',
          album_id: album1Id,
          title: 'Vidro e Neblina',
          audio_url: '/seeded-audio/horizontes-02.wav',
          lyrics:
            'Na janela embaçada da varanda\nDesenhei mapas sem fronteira\nCada nota cai como garoa branda\nSobre a calçada inteira\n\nNão há pressa no relógio da sala\nQuando o disco gira em rotação\nO silêncio também tem sua fala\nNo meio da canção',
          credits: 'Voz e sintetizador analógico: Clara Mendes',
          track_number: 2,
          duration: 32,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-001-3',
          album_id: album1Id,
          title: 'Escadaria Sul',
          audio_url: '/seeded-audio/horizontes-03.wav',
          lyrics:
            'Subindo os degraus de pedra antiga\nO eco devolve o meu sinal\nToda memória é uma velha amiga\nQue volta no ponto final',
          credits: 'Violoncelo: Marina Alves · Violão nylon: Clara Mendes',
          track_number: 3,
          duration: 26,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-001-4',
          album_id: album1Id,
          title: 'Última Luz do Pátio',
          audio_url: '/seeded-audio/horizontes-04.wav',
          lyrics:
            'Fica só o brilho do entardecer\nRefletido na borda do metal\nQuem escuta aprende a perceber\nQue o simples é essencial',
          credits: 'Voz, piano vertical e arranjo: Clara Mendes',
          track_number: 4,
          duration: 34,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-002-1',
          album_id: album2Id,
          title: 'Frequência 432',
          audio_url: '/seeded-audio/sinal-01.wav',
          lyrics:
            '(Faixa instrumental com fragmentos de voz em rádio)\n\nSintonize o silêncio entre as estações\nOnde a noite encontra o sinal claro.',
          credits: 'Sintetizador modular e fita: Bruno Lemos',
          track_number: 1,
          duration: 30,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-002-2',
          album_id: album2Id,
          title: 'Refração Verde',
          audio_url: '/seeded-audio/sinal-02.wav',
          lyrics:
            'Atravessa o prisma devagar\nLuz partida em três direções\nCada pulso volta pro lugar\nRespirando em novas pulsações',
          credits: 'Produção e teclados: Estúdio Meridiano',
          track_number: 2,
          duration: 36,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-002-3',
          album_id: album2Id,
          title: 'Órbita Baixa',
          audio_url: '/seeded-audio/sinal-03.wav',
          lyrics: '',
          credits: 'Instrumental · Guitarra ambient e pads: Estúdio Meridiano',
          track_number: 3,
          duration: 29,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'trk-003-1',
          album_id: album3Id,
          title: 'Janela da Tarde (Demo)',
          audio_url: '/seeded-audio/acustica-01.wav',
          lyrics: 'Tarde quieta no estúdio de madeira\nCordas novas afinadas em ré.',
          credits: 'Mateus Ribeiro & Lucas Prado',
          track_number: 1,
          duration: 30,
          created_at: now,
          updated_at: now,
        },
      ],
    };

    await fsp.writeFile(DB_PATH, JSON.stringify(initialDb, null, 2), 'utf8');
  }
}

async function readDb(): Promise<DatabaseSchema> {
  const raw = await fsp.readFile(DB_PATH, 'utf8');
  return JSON.parse(raw) as DatabaseSchema;
}

async function mutateDb<T>(fn: (db: DatabaseSchema) => Promise<T> | T): Promise<T> {
  let result!: T;
  const task = writeQueue.then(async () => {
    const db = await readDb();
    result = await fn(db);
    const tmpPath = `${DB_PATH}.tmp.${crypto.randomUUID()}`;
    await fsp.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    await fsp.rename(tmpPath, DB_PATH);
  });
  writeQueue = task.catch(() => {});
  await task;
  return result;
}

function normalizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function sanitizeText(value: unknown, maxLen = 4000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isSafeMediaUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/uploads/') || url.startsWith('/seeded-audio/') || url.startsWith('/src/assets/') || url.startsWith('/assets/')) {
    return !url.includes('..');
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function signSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + TOKEN_TTL_MS, jti: crypto.randomUUID() })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return undefined;
  return auth.slice(7).trim();
}

function verifyPasswordHash(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  return derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf);
}

function verifyEnvPasscode(candidate: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
    return;
  }
  next();
}

function streamMediaFile(baseDir: string, req: Request, res: Response): void {
  const rawName = path.basename(req.params.filename || '');
  if (!rawName || rawName.includes('..')) {
    res.status(400).send('Nome de arquivo inválido.');
    return;
  }
  const resolved = path.resolve(baseDir, rawName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    res.status(403).send('Acesso negado.');
    return;
  }
  if (!fs.existsSync(resolved)) {
    res.status(404).send('Arquivo não encontrado.');
    return;
  }

  const stat = fs.statSync(resolved);
  const ext = path.extname(resolved).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  };
  const contentType = mimeMap[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (Number.isNaN(start) || start >= stat.size || end >= stat.size || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
    });
    fs.createReadStream(resolved, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Content-Type': contentType,
    'Cache-Control': 'public, max-age=86400',
  });
  fs.createReadStream(resolved).pipe(res);
}

// Multer configurations for cover images and MP3/audio tracks
const coverUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, COVERS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(file.mimetype) || ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato de capa inválido. Envie JPG, PNG ou WebP.'));
    }
  },
});

const audioUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, AUDIO_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ['.mp3', '.wav', '.ogg', '.m4a'].includes(ext) ? ext : '.mp3';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/ogg', 'audio/mp4'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(file.mimetype) || ['.mp3', '.wav', '.ogg', '.m4a'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato de áudio inválido. Envie arquivos MP3 (ou WAV/OGG).'));
    }
  },
});

async function startServer(): Promise<void> {
  await ensureDirectoriesAndSeed();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Serve uploaded & seeded media with Range request support
  app.get('/uploads/covers/:filename', (req, res) => streamMediaFile(COVERS_DIR, req, res));
  app.get('/uploads/audio/:filename', (req, res) => streamMediaFile(AUDIO_DIR, req, res));
  app.get('/seeded-audio/:filename', (req, res) => streamMediaFile(SEEDED_AUDIO_DIR, req, res));

  // ---------- AUTH ROUTES ----------
  app.get('/api/auth/status', async (req, res) => {
    const db = await readDb();
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const usesEnvPasscode = envPass.length > 0;
    const hasStoredHash = Boolean(db.adminAuth?.passwordHash);
    const requiresSetup = !usesEnvPasscode && !hasStoredHash;
    const authenticated = verifySessionToken(extractBearerToken(req));
    res.json({
      initialized: !requiresSetup,
      requiresSetup,
      usesEnvPasscode,
      authenticated,
    });
  });

  app.post('/api/auth/setup', async (req, res) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPass.length > 0) {
      res.status(409).json({ error: 'A senha administrativa já é gerenciada pelas configurações do servidor.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }

    const result = await mutateDb((db) => {
      if (db.adminAuth?.passwordHash) {
        return { conflict: true };
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
      db.adminAuth = {
        salt,
        passwordHash,
        updatedAt: new Date().toISOString(),
      };
      return { conflict: false };
    });

    if (result.conflict) {
      res.status(409).json({ error: 'O acesso administrativo já foi configurado anteriormente.' });
      return;
    }

    res.status(201).json({ token: signSessionToken() });
  });

  app.post('/api/auth/login', async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Informe a senha de acesso.' });
      return;
    }

    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPass.length > 0) {
      if (!verifyEnvPasscode(password, envPass)) {
        res.status(401).json({ error: 'Senha incorreta. Tente novamente.' });
        return;
      }
      res.json({ token: signSessionToken() });
      return;
    }

    const db = await readDb();
    if (!db.adminAuth?.passwordHash || !db.adminAuth?.salt) {
      res.status(400).json({ error: 'Nenhuma senha administrativa cadastrada ainda.' });
      return;
    }

    if (!verifyPasswordHash(password, db.adminAuth.salt, db.adminAuth.passwordHash)) {
      res.status(401).json({ error: 'Senha incorreta. Tente novamente.' });
      return;
    }

    res.json({ token: signSessionToken() });
  });

  // ---------- PUBLIC PLAYER ROUTES ----------
  app.get('/api/public/albums', async (_req, res) => {
    const db = await readDb();
    const published = db.albums
      .filter((a) => a.status === 'published')
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((album) => {
        const albumTracks = db.tracks.filter((t) => t.album_id === album.id);
        return {
          ...album,
          track_count: albumTracks.length,
          total_duration: albumTracks.reduce((acc, t) => acc + (t.duration || 0), 0),
        };
      });
    res.json({ albums: published });
  });

  app.get('/api/public/albums/:slug', async (req, res) => {
    const slug = normalizeSlug(req.params.slug || '');
    if (!slug) {
      res.status(404).json({ error: 'Álbum não encontrado.' });
      return;
    }

    const db = await readDb();
    const album = db.albums.find((a) => a.slug === slug);
    if (!album) {
      res.status(404).json({ error: 'Este código NFC não corresponde a nenhum álbum cadastrado.' });
      return;
    }

    const isAdminPreview = verifySessionToken(extractBearerToken(req));
    if (album.status !== 'published' && !isAdminPreview) {
      res.status(404).json({ error: 'Este álbum ainda está em preparação e não foi publicado.' });
      return;
    }

    const tracks = db.tracks
      .filter((t) => t.album_id === album.id)
      .sort((a, b) => a.track_number - b.track_number);

    res.json({
      album: {
        ...album,
        tracks,
      },
    });
  });

  // ---------- ADMIN ROUTES (PROTECTED) ----------
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const db = await readDb();
    const albums = [...db.albums]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((album) => {
        const albumTracks = db.tracks.filter((t) => t.album_id === album.id);
        return {
          ...album,
          track_count: albumTracks.length,
          total_duration: albumTracks.reduce((acc, t) => acc + (t.duration || 0), 0),
        };
      });

    const publishedAlbums = albums.filter((a) => a.status === 'published').length;
    res.json({
      metrics: {
        totalAlbums: albums.length,
        publishedAlbums,
        draftAlbums: albums.length - publishedAlbums,
        totalTracks: db.tracks.length,
      },
      albums,
    });
  });

  app.get('/api/admin/albums', requireAdmin, async (_req, res) => {
    const db = await readDb();
    const albums = [...db.albums]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((album) => {
        const tracks = db.tracks
          .filter((t) => t.album_id === album.id)
          .sort((a, b) => a.track_number - b.track_number);
        return {
          ...album,
          track_count: tracks.length,
          total_duration: tracks.reduce((acc, t) => acc + (t.duration || 0), 0),
          tracks,
        };
      });
    res.json({ albums });
  });

  app.get('/api/admin/albums/:id', requireAdmin, async (req, res) => {
    const db = await readDb();
    const album = db.albums.find((a) => a.id === req.params.id);
    if (!album) {
      res.status(404).json({ error: 'Álbum não encontrado.' });
      return;
    }
    const tracks = db.tracks
      .filter((t) => t.album_id === album.id)
      .sort((a, b) => a.track_number - b.track_number);

    res.json({ album: { ...album, tracks } });
  });

  app.post('/api/admin/albums', requireAdmin, async (req, res) => {
    const title = sanitizeText(req.body?.title, 140);
    const artist = sanitizeText(req.body?.artist, 140);
    if (!title || !artist) {
      res.status(400).json({ error: 'Título do álbum e nome do artista são obrigatórios.' });
      return;
    }

    const rawSlug = sanitizeText(req.body?.slug, 64) || `${title}`;
    const baseSlug = normalizeSlug(rawSlug) || `mini-cd-${Date.now().toString().slice(-4)}`;
    const cover_url = sanitizeText(req.body?.cover_url, 500);
    if (!isSafeMediaUrl(cover_url)) {
      res.status(400).json({ error: 'URL de capa inválida.' });
      return;
    }

    const status: AlbumStatus = req.body?.status === 'published' ? 'published' : 'draft';
    const now = new Date().toISOString();

    const created = await mutateDb((db) => {
      let finalSlug = baseSlug;
      let suffix = 2;
      while (db.albums.some((a) => a.slug === finalSlug)) {
        finalSlug = `${baseSlug}-${suffix++}`;
      }

      const newAlbum: StoredAlbum = {
        id: `alb-${crypto.randomUUID().slice(0, 8)}`,
        title,
        artist,
        slug: finalSlug,
        cover_url,
        description: sanitizeText(req.body?.description, 2000),
        release_year: sanitizeText(req.body?.release_year, 16),
        genre: sanitizeText(req.body?.genre, 80),
        credits: sanitizeText(req.body?.credits, 2000),
        production: sanitizeText(req.body?.production, 1000),
        creative_process: sanitizeText(req.body?.creative_process, 2000),
        edition_number: sanitizeText(req.body?.edition_number, 100),
        status,
        created_at: now,
        updated_at: now,
      };
      db.albums.push(newAlbum);
      return newAlbum;
    });

    res.status(201).json({ album: { ...created, tracks: [] } });
  });

  app.put('/api/admin/albums/:id', requireAdmin, async (req, res) => {
    const title = sanitizeText(req.body?.title, 140);
    const artist = sanitizeText(req.body?.artist, 140);
    if (!title || !artist) {
      res.status(400).json({ error: 'Título do álbum e nome do artista são obrigatórios.' });
      return;
    }

    const cover_url = sanitizeText(req.body?.cover_url, 500);
    if (!isSafeMediaUrl(cover_url)) {
      res.status(400).json({ error: 'URL de capa inválida.' });
      return;
    }

    const requestedSlug = normalizeSlug(sanitizeText(req.body?.slug, 64));

    const outcome = await mutateDb((db) => {
      const idx = db.albums.findIndex((a) => a.id === req.params.id);
      if (idx === -1) return { error: 'Álbum não encontrado.', code: 404 as const };

      const current = db.albums[idx];
      const nextSlug = requestedSlug || current.slug;
      if (nextSlug !== current.slug && db.albums.some((a) => a.slug === nextSlug && a.id !== current.id)) {
        return { error: 'Este código NFC já está em uso por outro álbum.', code: 409 as const };
      }

      const nextStatus: AlbumStatus = req.body?.status === 'published' ? 'published' : 'draft';
      const updated: StoredAlbum = {
        ...current,
        title,
        artist,
        slug: nextSlug,
        cover_url,
        description: sanitizeText(req.body?.description, 2000),
        release_year: sanitizeText(req.body?.release_year, 16),
        genre: sanitizeText(req.body?.genre, 80),
        credits: sanitizeText(req.body?.credits, 2000),
        production: sanitizeText(req.body?.production, 1000),
        creative_process: sanitizeText(req.body?.creative_process, 2000),
        edition_number: sanitizeText(req.body?.edition_number, 100),
        status: nextStatus,
        updated_at: new Date().toISOString(),
      };
      db.albums[idx] = updated;
      const tracks = db.tracks
        .filter((t) => t.album_id === updated.id)
        .sort((a, b) => a.track_number - b.track_number);

      return { album: { ...updated, tracks } };
    });

    if ('error' in outcome && outcome.error) {
      res.status(outcome.code ?? 400).json({ error: outcome.error });
      return;
    }
    res.json({ album: 'album' in outcome ? outcome.album : null });
  });

  app.patch('/api/admin/albums/:id/status', requireAdmin, async (req, res) => {
    const status: AlbumStatus = req.body?.status === 'published' ? 'published' : 'draft';
    const updated = await mutateDb((db) => {
      const album = db.albums.find((a) => a.id === req.params.id);
      if (!album) return null;
      album.status = status;
      album.updated_at = new Date().toISOString();
      return album;
    });

    if (!updated) {
      res.status(404).json({ error: 'Álbum não encontrado.' });
      return;
    }
    res.json({ album: updated });
  });

  app.delete('/api/admin/albums/:id', requireAdmin, async (req, res) => {
    const deleted = await mutateDb((db) => {
      const exists = db.albums.some((a) => a.id === req.params.id);
      if (!exists) return false;
      db.albums = db.albums.filter((a) => a.id !== req.params.id);
      db.tracks = db.tracks.filter((t) => t.album_id !== req.params.id);
      return true;
    });

    if (!deleted) {
      res.status(404).json({ error: 'Álbum não encontrado.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------- TRACK ROUTES ----------
  app.post('/api/admin/albums/:id/tracks', requireAdmin, async (req, res) => {
    const title = sanitizeText(req.body?.title, 160);
    const audio_url = sanitizeText(req.body?.audio_url, 500);
    if (!title || !audio_url || !isSafeMediaUrl(audio_url)) {
      res.status(400).json({ error: 'Título da música e arquivo de áudio válido são obrigatórios.' });
      return;
    }

    const duration = Math.max(0, Math.round(Number(req.body?.duration) || 0));
    const now = new Date().toISOString();

    const created = await mutateDb((db) => {
      const album = db.albums.find((a) => a.id === req.params.id);
      if (!album) return null;

      const existingTracks = db.tracks.filter((t) => t.album_id === album.id);
      const nextNumber = existingTracks.length > 0 ? Math.max(...existingTracks.map((t) => t.track_number)) + 1 : 1;

      const track: StoredTrack = {
        id: `trk-${crypto.randomUUID().slice(0, 8)}`,
        album_id: album.id,
        title,
        audio_url,
        lyrics: sanitizeText(req.body?.lyrics, 12000),
        credits: sanitizeText(req.body?.credits, 500),
        track_number: nextNumber,
        duration,
        created_at: now,
        updated_at: now,
      };
      db.tracks.push(track);
      album.updated_at = now;
      return track;
    });

    if (!created) {
      res.status(404).json({ error: 'Álbum não encontrado.' });
      return;
    }
    res.status(201).json({ track: created });
  });

  app.put('/api/admin/tracks/:trackId', requireAdmin, async (req, res) => {
    const title = sanitizeText(req.body?.title, 160);
    const audio_url = sanitizeText(req.body?.audio_url, 500);
    if (!title || !audio_url || !isSafeMediaUrl(audio_url)) {
      res.status(400).json({ error: 'Título e áudio válido são obrigatórios.' });
      return;
    }

    const duration = Math.max(0, Math.round(Number(req.body?.duration) || 0));
    const now = new Date().toISOString();

    const updated = await mutateDb((db) => {
      const idx = db.tracks.findIndex((t) => t.id === req.params.trackId);
      if (idx === -1) return null;

      const current = db.tracks[idx];
      db.tracks[idx] = {
        ...current,
        title,
        audio_url,
        lyrics: sanitizeText(req.body?.lyrics, 12000),
        credits: sanitizeText(req.body?.credits, 500),
        duration: duration > 0 ? duration : current.duration,
        updated_at: now,
      };
      const album = db.albums.find((a) => a.id === current.album_id);
      if (album) album.updated_at = now;
      return db.tracks[idx];
    });

    if (!updated) {
      res.status(404).json({ error: 'Faixa não encontrada.' });
      return;
    }
    res.json({ track: updated });
  });

  app.post('/api/admin/albums/:id/tracks/reorder', requireAdmin, async (req, res) => {
    const trackIds = Array.isArray(req.body?.trackIds) ? req.body.trackIds : null;
    if (!trackIds) {
      res.status(400).json({ error: 'Lista de faixas inválida.' });
      return;
    }

    const tracks = await mutateDb((db) => {
      const album = db.albums.find((a) => a.id === req.params.id);
      if (!album) return null;

      const orderMap = new Map<string, number>();
      trackIds.forEach((id: unknown, index: number) => {
        if (typeof id === 'string') orderMap.set(id, index + 1);
      });

      const albumTracks = db.tracks.filter((t) => t.album_id === album.id);
      albumTracks.forEach((t) => {
        const nextNum = orderMap.get(t.id);
        if (nextNum !== undefined) {
          t.track_number = nextNum;
          t.updated_at = new Date().toISOString();
        }
      });

      album.updated_at = new Date().toISOString();
      return albumTracks.sort((a, b) => a.track_number - b.track_number);
    });

    if (!tracks) {
      res.status(404).json({ error: 'Álbum não encontrado.' });
      return;
    }
    res.json({ tracks });
  });

  app.delete('/api/admin/tracks/:trackId', requireAdmin, async (req, res) => {
    const ok = await mutateDb((db) => {
      const target = db.tracks.find((t) => t.id === req.params.trackId);
      if (!target) return false;
      db.tracks = db.tracks.filter((t) => t.id !== req.params.trackId);
      const remaining = db.tracks
        .filter((t) => t.album_id === target.album_id)
        .sort((a, b) => a.track_number - b.track_number);
      remaining.forEach((t, idx) => {
        t.track_number = idx + 1;
      });
      return true;
    });

    if (!ok) {
      res.status(404).json({ error: 'Faixa não encontrada.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------- UPLOAD ROUTES ----------
  app.post('/api/admin/upload/cover', requireAdmin, (req, res) => {
    coverUpload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar capa.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Nenhum arquivo de imagem recebido.' });
        return;
      }
      res.status(201).json({ url: `/uploads/covers/${req.file.filename}` });
    });
  });

  app.post('/api/admin/upload/audio', requireAdmin, (req, res) => {
    audioUpload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar áudio.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Nenhum arquivo de áudio recebido.' });
        return;
      }
      res.status(201).json({ url: `/uploads/audio/${req.file.filename}` });
    });
  });

  // ---------- BACKUP & RESTORE ROUTES ----------
  app.get('/api/admin/backup', requireAdmin, async (_req, res) => {
    const db = await readDb();
    res.setHeader('Content-Disposition', `attachment; filename="nfc-mini-player-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({
      exported_at: new Date().toISOString(),
      version: '1.0',
      albums: db.albums,
      tracks: db.tracks,
    });
  });

  app.post('/api/admin/restore', requireAdmin, async (req, res) => {
    const incomingAlbums = req.body?.albums;
    const incomingTracks = req.body?.tracks;
    if (!Array.isArray(incomingAlbums) || !Array.isArray(incomingTracks)) {
      res.status(400).json({ error: 'Arquivo de backup inválido. Verifique o formato JSON.' });
      return;
    }

    // Validate & sanitize restored records
    const safeAlbums: StoredAlbum[] = incomingAlbums
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => ({
        id: sanitizeText(a.id, 80) || `alb-${crypto.randomUUID().slice(0, 8)}`,
        title: sanitizeText(a.title, 140) || 'Álbum sem título',
        artist: sanitizeText(a.artist, 140) || 'Artista',
        slug: normalizeSlug(sanitizeText(a.slug, 64)) || `album-${crypto.randomUUID().slice(0, 6)}`,
        cover_url: isSafeMediaUrl(sanitizeText(a.cover_url, 500)) ? sanitizeText(a.cover_url, 500) : '',
        description: sanitizeText(a.description, 2000),
        release_year: sanitizeText(a.release_year, 16),
        genre: sanitizeText(a.genre, 80),
        credits: sanitizeText(a.credits, 2000),
        production: sanitizeText(a.production, 1000),
        creative_process: sanitizeText(a.creative_process, 2000),
        edition_number: sanitizeText(a.edition_number, 100),
        status: a.status === 'published' ? 'published' : 'draft',
        created_at: sanitizeText(a.created_at, 40) || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));

    const albumIds = new Set(safeAlbums.map((a) => a.id));
    const safeTracks: StoredTrack[] = incomingTracks
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof t.album_id === 'string' && albumIds.has(t.album_id)))
      .map((t, index) => ({
        id: sanitizeText(t.id, 80) || `trk-${crypto.randomUUID().slice(0, 8)}`,
        album_id: String(t.album_id),
        title: sanitizeText(t.title, 160) || `Faixa ${index + 1}`,
        audio_url: isSafeMediaUrl(sanitizeText(t.audio_url, 500)) ? sanitizeText(t.audio_url, 500) : '',
        lyrics: sanitizeText(t.lyrics, 12000),
        credits: sanitizeText(t.credits, 500),
        track_number: Math.max(1, Math.round(Number(t.track_number) || index + 1)),
        duration: Math.max(0, Math.round(Number(t.duration) || 0)),
        created_at: sanitizeText(t.created_at, 40) || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }))
      .filter((t) => Boolean(t.audio_url));

    await mutateDb((db) => {
      db.albums = safeAlbums;
      db.tracks = safeTracks;
    });

    res.json({ ok: true, albumsCount: safeAlbums.length, tracksCount: safeTracks.length });
  });

  // ---------- VITE DEV / PROD STATIC SERVING ----------
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NFC Mini Player server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NFC Mini Player server:', err);
  process.exit(1);
});
