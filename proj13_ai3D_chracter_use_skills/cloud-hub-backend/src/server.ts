import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { Collection, MongoClient } from 'mongodb';
import {
  type GoogleUserInfo,
  extractBearerToken,
  isSkillOwner,
  validateChatPayload,
  validateCognitiveMemoryPayload,
  validateSkillPayload,
  verifyGoogleBearerToken,
} from './auth.js';
import crypto from 'node:crypto';
import {
  type ChatSyncDocument,
  type CognitiveMemorySyncDocument,
  type CommunitySkillDocument,
  type EnglishVocabDocument,
  buildSkillFilter,
  buildVocabFilter,
  connectMongo,
} from './mongo.js';
import { webCompanionHtml } from './webUi.js';

interface AuthedRequest extends Request {
  googleUser?: GoogleUserInfo;
}

const PORT = Number(process.env.PORT || 8787);
const MONGODB_URI = String(process.env.MONGODB_URI || '').trim();
const MONGODB_DB = String(process.env.MONGODB_DB || 'duck_ai_manager').trim();
const MONGODB_COLLECTION = String(process.env.MONGODB_COLLECTION || 'community_skills').trim();
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();

const app = express();
app.use(cors());
const defaultJsonParser = express.json({ limit: '256kb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/live-apps/share') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

interface SharedLiveAppEntry {
  id: string;
  title: string;
  html: string;
  createdAt: number;
  expiresAt: number;
}
const SHARED_LIVE_APP_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sharedLiveApps = new Map<string, SharedLiveAppEntry>();

function pruneSharedLiveApps(): void {
  const now = Date.now();
  for (const [k, v] of sharedLiveApps.entries()) {
    if (v.expiresAt <= now) sharedLiveApps.delete(k);
  }
  while (sharedLiveApps.size > 200) {
    const firstKey = sharedLiveApps.keys().next().value;
    if (!firstKey) break;
    sharedLiveApps.delete(firstKey);
  }
}

let mongoCollection: Collection<CommunitySkillDocument> | null = null;
let chatCollection: Collection<ChatSyncDocument> | null = null;
let vocabCollection: Collection<EnglishVocabDocument> | null = null;
let memoryCollection: Collection<CognitiveMemorySyncDocument> | null = null;
let mongoClient: MongoClient | null = null;
let mongoInitPromise: Promise<boolean> | null = null;
let mongoRetryTimer: NodeJS.Timeout | null = null;
let mongoRetryAttempts = 0;
let isShuttingDown = false;
const sseClients = new Map<string, Set<Response>>();
const mobilePairCodes = new Map<
  string,
  { token: string; email: string; expiresAt: number }
>();

function pruneExpiredPairCodes(): void {
  const now = Date.now();
  for (const [k, v] of mobilePairCodes.entries()) {
    if (v.expiresAt <= now) mobilePairCodes.delete(k);
  }
}

function broadcastSse(userSub: string, eventName: string, payload: unknown): void {
  const clients = sseClients.get(userSub);
  if (!clients || clients.size === 0) return;
  const line = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(line);
    } catch {
      clients.delete(res);
    }
  }
}

async function initMongo(): Promise<boolean> {
  if (mongoCollection && chatCollection && vocabCollection) {
    return true;
  }
  if (!MONGODB_URI) {
    if (mongoRetryAttempts === 0) {
      console.warn('[WARN] MONGODB_URI chua duoc cau hinh. Chi chay endpoint /api/health.');
    }
    return false;
  }
  if (mongoInitPromise) {
    return mongoInitPromise;
  }

  mongoInitPromise = (async () => {
    try {
      const conn = await connectMongo({
        uri: MONGODB_URI,
        dbName: MONGODB_DB,
        collectionName: MONGODB_COLLECTION,
      });
      mongoClient = conn.client;
      mongoCollection = conn.collection;
      chatCollection = conn.chatCollection;
      vocabCollection = conn.vocabCollection;
      memoryCollection = conn.memoryCollection;
      mongoRetryAttempts = 0;
      if (mongoRetryTimer) {
        clearTimeout(mongoRetryTimer);
        mongoRetryTimer = null;
      }
      console.log(`[INFO] Ket noi MongoDB thanh cong (${MONGODB_DB}.${MONGODB_COLLECTION}).`);
      return true;
    } catch (err) {
      mongoRetryAttempts += 1;
      console.error(
        `[ERROR] Khong ket noi duoc MongoDB (lan ${mongoRetryAttempts}):`,
        (err as Error).message
      );
      if (!isShuttingDown && mongoRetryAttempts < 12) {
        if (mongoRetryTimer) clearTimeout(mongoRetryTimer);
        mongoRetryTimer = setTimeout(() => {
          mongoRetryTimer = null;
          void initMongo();
        }, 15_000);
      }
      return false;
    } finally {
      mongoInitPromise = null;
    }
  })();

  return mongoInitPromise;
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await verifyGoogleBearerToken(req.headers.authorization, GOOGLE_CLIENT_ID);
    req.googleUser = user;
    next();
  } catch (err) {
    res.status(401).json({ ok: false, error: (err as Error).message });
  }
}

async function requireMongo(_req: Request, res: Response, next: NextFunction): Promise<void> {
  if ((!mongoCollection || !chatCollection || !vocabCollection) && MONGODB_URI) {
    try {
      await initMongo();
    } catch {
      // ignore; fallback 503 below
    }
  }
  if (!mongoCollection || !chatCollection || !vocabCollection) {
    res.status(503).json({
      ok: false,
      error: 'MongoDB chua san sang tren backend online.',
    });
    return;
  }
  next();
}

app.get('/', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(webCompanionHtml);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'duck-ai-cloud-hub',
    mongo_connected: Boolean(mongoCollection),
    vocab_ready: Boolean(vocabCollection),
    google_client_configured: Boolean(GOOGLE_CLIENT_ID),
  });
});

app.get('/api/vocab/stats', requireMongo, async (_req: Request, res: Response) => {
  try {
    const total_words = await vocabCollection!.estimatedDocumentCount();
    res.json({ ok: true, total_words });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/vocab/random', requireMongo, async (req: Request, res: Response) => {
  try {
    const topic = typeof req.query.topic === 'string' ? req.query.topic : 'random';
    const level = typeof req.query.level === 'string' ? req.query.level : 'all';
    const limit = Math.max(1, Math.min(12, Number(req.query.limit || 1) || 1));
    const rawExclude = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    const excludeList = rawExclude
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 150);

    const runSample = async (t: string, lv: string, withExcl: boolean) => {
      const f = buildVocabFilter({ topic: t, level: lv });
      if (withExcl && excludeList.length > 0) {
        f.word = { $nin: excludeList };
      }
      return vocabCollection!
        .aggregate<EnglishVocabDocument>([
          { $match: f },
          { $sample: { size: limit } },
          { $project: { _id: 0 } },
        ])
        .toArray();
    };

    let items = await runSample(topic, level, true);
    if (items.length === 0 && level !== 'all') {
      items = await runSample(topic, 'all', true);
    }
    if (items.length === 0) {
      items = await runSample('random', 'all', true);
    }
    if (items.length === 0) {
      items = await runSample('random', 'all', false);
    }
    res.json({ ok: true, item: items[0] || null, items });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/vocab/search', requireMongo, async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const topic = typeof req.query.topic === 'string' ? req.query.topic : 'all';
    const level = typeof req.query.level === 'string' ? req.query.level : 'all';
    const limit = Math.max(1, Math.min(40, Number(req.query.limit || 20) || 20));
    const baseFilter = buildVocabFilter({ topic, level });

    if (!q) {
      const items = await vocabCollection!
        .find(baseFilter, { projection: { _id: 0 } })
        .sort({ freq_rank: 1, word: 1 })
        .limit(limit)
        .toArray();
      res.json({ ok: true, items });
      return;
    }

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefixFilter = {
      ...baseFilter,
      word: { $regex: `^${escaped}`, $options: 'i' },
    };
    const prefixItems = await vocabCollection!
      .find(prefixFilter, { projection: { _id: 0 } })
      .sort({ freq_rank: 1, word: 1 })
      .limit(limit)
      .toArray();

    const seen = new Set(prefixItems.map((it) => it.word));
    let combined = [...prefixItems];
    if (combined.length < limit) {
      const broadFilter = buildVocabFilter({ query: q, topic, level });
      const extra = await vocabCollection!
        .find(broadFilter, { projection: { _id: 0 } })
        .sort({ freq_rank: 1, word: 1 })
        .limit(limit * 2)
        .toArray();
      for (const it of extra) {
        if (!seen.has(it.word)) {
          seen.add(it.word);
          combined.push(it);
          if (combined.length >= limit) break;
        }
      }
    }
    res.json({ ok: true, items: combined });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/vocab/word/:word', requireMongo, async (req: Request, res: Response) => {
  try {
    const word = String(req.params.word || '').trim().toLowerCase();
    if (!word) {
      res.status(400).json({ ok: false, error: 'Thieu tu can tra.' });
      return;
    }
    const item = await vocabCollection!.findOne({ word }, { projection: { _id: 0 } });
    if (!item) {
      res.status(404).json({ ok: false, error: 'Khong tim thay tu nay trong kho MongoDB.' });
      return;
    }
    res.json({ ok: true, item });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/skills', requireMongo, async (req: Request, res: Response) => {
  try {
    const filter = buildSkillFilter({
      query: typeof req.query.q === 'string' ? req.query.q : '',
      language: typeof req.query.lang === 'string' ? req.query.lang : 'all',
      pack: typeof req.query.pack === 'string' ? req.query.pack : 'all',
      kind: typeof req.query.kind === 'string' ? req.query.kind : 'all',
    });
    const limit = Math.max(1, Math.min(250, Number(req.query.limit || 120) || 120));
    const items = await mongoCollection!
      .find(filter, { projection: { _id: 0 } })
      .sort({ stars: -1, downloads: -1, updated_at_ms: -1 })
      .limit(limit)
      .toArray();
    res.json({ ok: true, items });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get(
  '/api/skills/:skillKey',
  requireMongo,
  async (req: Request, res: Response) => {
    try {
      const item = await mongoCollection!.findOne(
        { skill_key: String(req.params.skillKey || '').trim() },
        { projection: { _id: 0 } }
      );
      if (!item) {
        res.status(404).json({ ok: false, error: 'Khong tim thay Skill nay tren MongoDB.' });
        return;
      }
      res.json({ ok: true, item });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  }
);

app.post('/api/skills', requireAuth, requireMongo, async (req: AuthedRequest, res: Response) => {
  const checked = validateSkillPayload(req.body);
  if (!checked.ok) {
    res.status(400).json({ ok: false, error: checked.error });
    return;
  }
  try {
    const user = req.googleUser!;
    const authorTag = user.sub || user.email;
    const skillKey = `${authorTag}:${checked.clean.id}`;
    const now = Date.now();
    const doc = {
      ...checked.clean,
      skill_key: skillKey,
      author_sub: user.sub,
      author_email: user.email,
      author_name: user.name,
      updated_at_ms: now,
    };

    await mongoCollection!.updateOne(
      { skill_key: skillKey },
      {
        $set: doc,
        $setOnInsert: { downloads: 0, stars: 0, starred_by: [], created_at_ms: now },
      },
      { upsert: true }
    );

    const saved = await mongoCollection!.findOne(
      { skill_key: skillKey },
      { projection: { _id: 0 } }
    );
    res.json({ ok: true, item: saved || { ...doc, downloads: 0, stars: 0, starred_by: [] } });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.delete(
  '/api/skills/:skillKey',
  requireAuth,
  requireMongo,
  async (req: AuthedRequest, res: Response) => {
    try {
      const skillKey = String(req.params.skillKey || '').trim();
      const existing = await mongoCollection!.findOne({ skill_key: skillKey });
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Khong tim thay Skill nay tren MongoDB.' });
        return;
      }
      if (!isSkillOwner(existing, req.googleUser!)) {
        res.status(403).json({
          ok: false,
          error: 'Chi tac gia da dang Skill nay moi co quyen xoa khoi MongoDB.',
        });
        return;
      }
      await mongoCollection!.deleteOne({ skill_key: skillKey });
      res.json({ ok: true, deleted_key: skillKey });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  }
);

app.post(
  '/api/skills/:skillKey/star',
  requireAuth,
  requireMongo,
  async (req: AuthedRequest, res: Response) => {
    try {
      const skillKey = String(req.params.skillKey || '').trim();
      const userTag = req.googleUser!.sub || req.googleUser!.email;
      const existing = await mongoCollection!.findOne({ skill_key: skillKey });
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Khong tim thay Skill.' });
        return;
      }
      const list = Array.isArray(existing.starred_by) ? [...existing.starred_by] : [];
      const idx = list.indexOf(userTag);
      let starred = false;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(userTag);
        starred = true;
      }
      await mongoCollection!.updateOne(
        { skill_key: skillKey },
        { $set: { starred_by: list, stars: list.length } }
      );
      res.json({ ok: true, stars: list.length, starred });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  }
);

app.post(
  '/api/skills/:skillKey/download',
  requireMongo,
  async (req: Request, res: Response) => {
    try {
      await mongoCollection!.updateOne(
        { skill_key: String(req.params.skillKey || '').trim() },
        { $inc: { downloads: 1 } }
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  }
);

app.post('/api/pair/create', requireAuth, (req: AuthedRequest, res: Response) => {
  pruneExpiredPairCodes();
  const bearer = extractBearerToken(req.headers.authorization);
  if (!bearer) {
    res.status(401).json({ ok: false, error: 'Thiếu Google Bearer token.' });
    return;
  }
  const code = crypto.randomBytes(5).toString('hex');
  const ttlSec = 600;
  mobilePairCodes.set(code, {
    token: bearer,
    email: req.googleUser!.email,
    expiresAt: Date.now() + ttlSec * 1000,
  });
  res.json({ ok: true, code, expires_in_sec: ttlSec });
});

app.get('/api/pair/claim', (req: Request, res: Response) => {
  pruneExpiredPairCodes();
  const code = String(req.query.code || '').trim().toLowerCase();
  if (!code) {
    res.status(400).json({ ok: false, error: 'Thiếu mã ghép nối QR.' });
    return;
  }
  const entry = mobilePairCodes.get(code);
  if (!entry || entry.expiresAt <= Date.now()) {
    mobilePairCodes.delete(code);
    res.status(404).json({
      ok: false,
      error: 'Mã QR đã hết hạn (sau 10 phút). Hãy mở lại tab Mobile QR Deck trên PC để lấy mã mới.',
    });
    return;
  }
  res.json({ ok: true, token: entry.token, email: entry.email });
});

app.get('/api/chat', requireAuth, requireMongo, async (req: AuthedRequest, res: Response) => {
  try {
    const userSub = req.googleUser!.sub || req.googleUser!.email;
    const sinceMs = Number(req.query.since_ms || 0) || 0;
    let items: Omit<ChatSyncDocument, 'user_sub'>[];
    if (sinceMs > 0) {
      items = await chatCollection!
        .find(
          { user_sub: userSub, created_at_ms: { $gt: sinceMs } },
          { projection: { _id: 0, user_sub: 0 } }
        )
        .sort({ created_at_ms: 1 })
        .limit(80)
        .toArray();
    } else {
      const latest = await chatCollection!
        .find({ user_sub: userSub }, { projection: { _id: 0, user_sub: 0 } })
        .sort({ created_at_ms: -1 })
        .limit(80)
        .toArray();
      items = latest.reverse();
    }
    res.json({ ok: true, email: req.googleUser!.email, items });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/chat/stream', async (req: Request, res: Response) => {
  try {
    const rawTok =
      typeof req.query.token === 'string' && req.query.token.trim()
        ? `Bearer ${req.query.token.trim()}`
        : req.headers.authorization;
    const user = await verifyGoogleBearerToken(rawTok, GOOGLE_CLIENT_ID);
    const userSub = user.sub || user.email;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`retry: 3000\nevent: ready\ndata: ${JSON.stringify({ ok: true, email: user.email })}\n\n`);

    let set = sseClients.get(userSub);
    if (!set) {
      set = new Set<Response>();
      sseClients.set(userSub, set);
    }
    set.add(res);

    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(ping);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(ping);
      set?.delete(res);
      if (set && set.size === 0) {
        sseClients.delete(userSub);
      }
    });
  } catch (err) {
    res.status(401).json({ ok: false, error: (err as Error).message });
  }
});

app.post('/api/chat/stream-chunk', requireAuth, (req: AuthedRequest, res: Response) => {
  const userSub = req.googleUser!.sub || req.googleUser!.email;
  const body = (req.body || {}) as Record<string, unknown>;
  const streamId = String(body.stream_id || 'default').slice(0, 80);
  const token = String(body.token || '');
  const done = Boolean(body.done);
  broadcastSse(userSub, 'chunk', {
    stream_id: streamId,
    token,
    done,
    role: 'assistant',
    source: 'desktop',
  });
  res.json({ ok: true });
});

app.post('/api/chat', requireAuth, requireMongo, async (req: AuthedRequest, res: Response) => {
  const checked = validateChatPayload(req.body);
  if (!checked.ok) {
    res.status(400).json({ ok: false, error: checked.error });
    return;
  }
  try {
    const userSub = req.googleUser!.sub || req.googleUser!.email;
    const doc: ChatSyncDocument = {
      user_sub: userSub,
      ...checked.clean,
    };
    await chatCollection!.updateOne(
      { user_sub: userSub, msg_id: doc.msg_id },
      { $setOnInsert: doc },
      { upsert: true }
    );
    broadcastSse(userSub, 'message', checked.clean);
    res.json({ ok: true, item: checked.clean });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.delete('/api/chat', requireAuth, requireMongo, async (req: AuthedRequest, res: Response) => {
  try {
    const userSub = req.googleUser!.sub || req.googleUser!.email;
    await chatCollection!.deleteMany({ user_sub: userSub });
    broadcastSse(userSub, 'cleared', { ok: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/api/memory/sync', requireAuth, requireMongo, async (req: AuthedRequest, res: Response) => {
  try {
    if (!memoryCollection) {
      res.status(503).json({ ok: false, error: 'Kho Cognitive Memory chua san sang.' });
      return;
    }
    const userSub = req.googleUser!.sub || req.googleUser!.email;
    const doc = await memoryCollection.findOne({ user_sub: userSub }, { projection: { _id: 0, user_sub: 0 } });
    res.json({
      ok: true,
      bundle: doc || { facts: [], rules: [], playbooks: [], exported_at_ms: Date.now() },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.post('/api/memory/sync', requireAuth, requireMongo, async (req: AuthedRequest, res: Response) => {
  const checked = validateCognitiveMemoryPayload(req.body);
  if (!checked.ok) {
    res.status(400).json({ ok: false, error: checked.error });
    return;
  }
  try {
    if (!memoryCollection) {
      res.status(503).json({ ok: false, error: 'Kho Cognitive Memory chua san sang.' });
      return;
    }
    const userSub = req.googleUser!.sub || req.googleUser!.email;
    const existing = await memoryCollection.findOne({ user_sub: userSub });

    const factMap = new Map((existing?.facts || []).map((f) => [f.key, f]));
    for (const f of checked.clean.facts) {
      const prev = factMap.get(f.key);
      if (!prev || f.updated_at >= prev.updated_at) {
        factMap.set(f.key, f);
      }
    }

    const ruleMap = new Map((existing?.rules || []).map((r) => [r.rule_key, r]));
    for (const r of checked.clean.rules) {
      const prev = ruleMap.get(r.rule_key);
      if (!prev || r.updated_at >= prev.updated_at) {
        ruleMap.set(r.rule_key, r);
      }
    }

    const pbMap = new Map((existing?.playbooks || []).map((p) => [p.playbook_id, p]));
    for (const p of checked.clean.playbooks) {
      const prev = pbMap.get(p.playbook_id);
      if (!prev) {
        pbMap.set(p.playbook_id, p);
      } else {
        pbMap.set(p.playbook_id, {
          ...p,
          success_count: Math.max(prev.success_count, p.success_count),
          updated_at: Math.max(prev.updated_at, p.updated_at),
        });
      }
    }

    const nowMs = Date.now();
    const mergedDoc: CognitiveMemorySyncDocument = {
      user_sub: userSub,
      facts: Array.from(factMap.values()).slice(0, 150),
      rules: Array.from(ruleMap.values()).slice(0, 80),
      playbooks: Array.from(pbMap.values()).slice(0, 80),
      updated_at_ms: nowMs,
    };

    await memoryCollection.updateOne(
      { user_sub: userSub },
      { $set: mergedDoc },
      { upsert: true }
    );

    res.json({
      ok: true,
      bundle: {
        facts: mergedDoc.facts,
        rules: mergedDoc.rules,
        playbooks: mergedDoc.playbooks,
        exported_at_ms: nowMs,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const liveAppShareJsonParser = express.json({ limit: '2mb' });

app.post('/api/live-apps/share', liveAppShareJsonParser, async (req: Request, res: Response) => {
  try {
    const rawHtml = typeof req.body?.html === 'string' ? req.body.html : '';
    const trimmedHtml = rawHtml.trim();
    if (!trimmedHtml) {
      res.status(400).json({ ok: false, error: 'Thieu ma nguon HTML de chia se.' });
      return;
    }
    if (Buffer.byteLength(trimmedHtml, 'utf8') > 1_800_000) {
      res.status(413).json({ ok: false, error: 'Dung luong Live Web App vuot qua gioi han 1.8MB.' });
      return;
    }
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = (rawTitle || 'Duck Live Web App').slice(0, 120);
    const shareId = crypto.randomBytes(6).toString('base64url').slice(0, 8);
    const now = Date.now();
    const record: SharedLiveAppEntry = {
      id: shareId,
      title,
      html: trimmedHtml,
      createdAt: now,
      expiresAt: now + SHARED_LIVE_APP_TTL_MS,
    };
    pruneSharedLiveApps();
    sharedLiveApps.set(shareId, record);

    if (!mongoClient && MONGODB_URI) {
      await initMongo().catch(() => false);
    }
    if (mongoClient) {
      try {
        await mongoClient
          .db(MONGODB_DB)
          .collection<SharedLiveAppEntry>('shared_live_apps')
          .updateOne({ id: shareId }, { $set: record }, { upsert: true });
      } catch {
        // memory cache already holds it
      }
    }

    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = fwdProto || req.protocol || 'https';
    const host = req.get('host') || `localhost:${PORT}`;
    const url = `${proto}://${host}/live/${shareId}`;
    res.json({
      ok: true,
      shareId,
      url,
      expiresAt: record.expiresAt,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

app.get('/live/:shareId', async (req: Request, res: Response) => {
  try {
    const shareId = String(req.params.shareId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!shareId) {
      res.status(404).type('html').send('<h3>Khong tim thay Live Web App.</h3>');
      return;
    }
    pruneSharedLiveApps();
    let entry = sharedLiveApps.get(shareId) || null;
    if (!entry && mongoClient) {
      try {
        const doc = await mongoClient
          .db(MONGODB_DB)
          .collection<SharedLiveAppEntry>('shared_live_apps')
          .findOne({ id: shareId });
        if (doc && doc.expiresAt > Date.now()) {
          entry = doc;
          sharedLiveApps.set(shareId, doc);
        }
      } catch {
        // ignore lookup failure
      }
    }
    if (!entry || entry.expiresAt <= Date.now()) {
      res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lien ket het han</title><style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}.box{max-width:420px;padding:24px;border-radius:14px;background:rgba(30,41,59,.9);border:1px solid rgba(56,189,248,.35)}</style></head><body><div class="box"><h2>[EXPIRED] Live Web App khong ton tai hoac da het han</h2><p>Hay mo Duck AI Desktop va bam Chia Se Cloud de tao lien ket moi.</p></div></body></html>'
      );
      return;
    }

    let html = entry.html;
    if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
      const vp = '<meta name="viewport" content="width=device-width, initial-scale=1.0">';
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head([^>]*)>/i, `<head$1>\n  ${vp}`);
      } else {
        html = `<!doctype html><html><head><meta charset="utf-8">${vp}</head><body>${html}</body></html>`;
      }
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Cache-Control', 'no-store');
    res.send(html);
  } catch (err) {
    res.status(500).type('text/plain').send((err as Error).message);
  }
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[INFO] Duck ai Cloud Hub API listening on http://0.0.0.0:${PORT}`);
  void initMongo();
});

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  if (mongoRetryTimer) {
    clearTimeout(mongoRetryTimer);
    mongoRetryTimer = null;
  }
  console.log(`[INFO] Received ${signal}, shutting down Duck ai Cloud Hub gracefully...`);
  if (mongoClient) {
    await mongoClient.close().catch(() => {});
  }
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
