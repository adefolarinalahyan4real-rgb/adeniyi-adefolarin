import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { MultiplayerRoomManager } from './src/server/roomManager';
import type {
  ClientCarSyncPayload,
  MultiplayerRaceResultView,
  RoomSettings,
  RoomStateView,
  SocketResponse,
} from './src/shared/multiplayer';
import { validateYouTubeChannelUrl } from './src/shared/roles';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const roomManager = new MultiplayerRoomManager();

  // Lightweight HTTP endpoints for health, public rooms, and online leaderboard
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'ready' });
  });

  app.get('/api/multiplayer/rooms', (_req, res) => {
    res.json({ rooms: roomManager.listPublicRooms() });
  });

  app.get('/api/multiplayer/leaderboard', (_req, res) => {
    res.json({ entries: roomManager.getLeaderboard(50) });
  });

  app.post('/api/verify-youtube', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const check = validateYouTubeChannelUrl(rawUrl);
    if (!check.valid) {
      res.status(400).json({
        ok: false,
        isYouTuber: false,
        channelUrl: '',
        channelName: '',
        reason: check.error ?? 'Invalid YouTube channel URL.',
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; UltimateSpeedRacersCheck/1.0)',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location') ?? '';
        // Only treat YouTube-internal channel redirects as valid
        if (loc.includes('consent.youtube.com')) {
          res.json({
            ok: true,
            isYouTuber: false,
            needsManualReview: true,
            channelUrl: check.normalizedUrl,
            channelName: check.handleOrId,
            reason: 'YouTube requested consent verification. Sent for quick Owner/Admin review.',
          });
          return;
        }
      }

      if (response.status === 404) {
        res.json({
          ok: true,
          isYouTuber: false,
          channelUrl: check.normalizedUrl,
          channelName: '',
          reason: 'No YouTube channel was found at that URL.',
        });
        return;
      }

      if (!response.ok) {
        res.json({
          ok: true,
          isYouTuber: false,
          needsManualReview: true,
          channelUrl: check.normalizedUrl,
          channelName: check.handleOrId,
          reason: 'Could not reach YouTube right now. Saved for Owner/Admin approval.',
        });
        return;
      }

      const reader = response.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8');
        let bytesRead = 0;
        const maxBytes = 220_000;
        while (bytesRead < maxBytes) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            bytesRead += value.byteLength;
            html += decoder.decode(value, { stream: true });
          }
        }
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
      } else {
        html = (await response.text()).slice(0, 220_000);
      }

      const hasChannelMarker =
        /"externalId"\s*:\s*"UC[A-Za-z0-9_\-]+"/.test(html) ||
        /property="og:url"\s+content="https:\/\/www\.youtube\.com\/(channel\/UC|@)/.test(html) ||
        /"channelMetadataRenderer"/.test(html) ||
        /rel="canonical"\s+href="https:\/\/www\.youtube\.com\/(channel\/UC|@)/.test(html);

      const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]{1,100})"/i);
      const titleMatch = html.match(/<title>([^<]{1,120})<\/title>/i);
      const rawTitle = (ogTitleMatch?.[1] ?? titleMatch?.[1] ?? check.handleOrId)
        .replace(/\s*-\s*YouTube\s*$/i, '')
        .replace(/&amp;/g, '&')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/[<>"'`\\]/g, '')
        .trim()
        .slice(0, 64);

      const is404Title = /^404\b/i.test(rawTitle) || /page isn't available/i.test(html);
      if (is404Title || !hasChannelMarker) {
        res.json({
          ok: true,
          isYouTuber: false,
          channelUrl: check.normalizedUrl,
          channelName: rawTitle || check.handleOrId,
          reason: is404Title
            ? 'This YouTube channel does not exist.'
            : 'Could not confirm this is an active YouTube channel page.',
        });
        return;
      }

      res.json({
        ok: true,
        isYouTuber: true,
        channelUrl: check.normalizedUrl,
        channelName: rawTitle || check.handleOrId,
        reason: `Verified YouTube channel: ${rawTitle || check.handleOrId}`,
      });
    } catch {
      res.json({
        ok: true,
        isYouTuber: false,
        needsManualReview: true,
        channelUrl: check.normalizedUrl,
        channelName: check.handleOrId,
        reason: 'Channel check timed out. Saved for Owner/Admin manual review.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  const isAllowedOrigin = (origin: string | undefined, requestHost?: string): boolean => {
    if (!origin) return true;
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (requestHost && parsed.host.toLowerCase() === requestHost.toLowerCase()) {
        return true;
      }
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.run.app') ||
        host.endsWith('.googleusercontent.com') ||
        host.endsWith('.google.com') ||
        host.endsWith('.web.app') ||
        host.endsWith('.firebaseapp.com')
      ) {
        return true;
      }
      if (process.env.APP_URL) {
        const appHost = new URL(process.env.APP_URL).hostname.toLowerCase();
        if (host === appHost) return true;
      }
    } catch {
      return false;
    }
    return false;
  };

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host']
        ? String(req.headers['x-forwarded-host']).split(',')[0].trim()
        : req.headers.host;
      const allowed = isAllowedOrigin(origin, host);
      if (!allowed) {
        console.warn(`Rejected Socket.IO request from origin="${origin}" host="${host}"`);
      }
      callback(null, allowed);
    },
    cors: {
      origin: (origin, callback) => {
        callback(null, isAllowedOrigin(origin));
      },
      methods: ['GET', 'POST'],
    },
    pingInterval: 10000,
    pingTimeout: 12000,
    maxHttpBufferSize: 16 * 1024,
  });

  const broadcastPublicRooms = () => {
    io.emit('rooms:list', roomManager.listPublicRooms());
  };

  io.on('connection', (socket: Socket) => {
    // Simple per-socket rate limiter for car sync updates
    let lastStateEmitMs = 0;

    const resolveSession = (rawPayload: unknown) => {
      if (!rawPayload || typeof rawPayload !== 'object') {
        return { ok: false as const, error: 'Invalid player payload.' };
      }
      return roomManager.normalizeSessionData(rawPayload as Record<string, unknown>);
    };

    const reply = <T,>(ack: unknown, response: SocketResponse<T>) => {
      if (typeof ack === 'function') {
        (ack as (r: SocketResponse<T>) => void)(response);
      }
    };

    socket.on('player:hello', (payload: unknown, ack?: unknown) => {
      const check = resolveSession(payload);
      if (!check.ok || !check.data) {
        return reply(ack, { ok: false, error: check.error ?? 'Invalid profile.' });
      }
      const updatedRoom = roomManager.updateProfile(check.data, socket.id);
      if (updatedRoom) {
        socket.join(updatedRoom.code);
        io.to(updatedRoom.code).emit('room:state', updatedRoom);
        broadcastPublicRooms();
      }
      return reply(ack, {
        ok: true,
        data: {
          playerId: check.data.playerId,
          displayName: check.data.displayName,
          room: updatedRoom,
          publicRooms: roomManager.listPublicRooms(),
        },
      });
    });

    socket.on('rooms:list', (ack?: unknown) => {
      reply(ack, { ok: true, data: roomManager.listPublicRooms() });
    });

    socket.on('leaderboard:get', (ack?: unknown) => {
      reply(ack, { ok: true, data: roomManager.getLeaderboard(50) });
    });

    const emitPreviousRoomUpdate = (prev?: {
      roomCode: string;
      room: RoomStateView | null;
      results?: MultiplayerRaceResultView;
    }) => {
      if (!prev) return;
      if (prev.room) {
        io.to(prev.roomCode).emit('room:state', prev.room);
      }
      if (prev.results) {
        io.to(prev.roomCode).emit('race:results', prev.results);
        io.emit('leaderboard:updated', roomManager.getLeaderboard(50));
      }
    };

    socket.on(
      'room:create',
      (payload: { profile?: unknown; settings?: Partial<RoomSettings> }, ack?: unknown) => {
        const check = resolveSession(payload?.profile);
        if (!check.ok || !check.data) {
          return reply(ack, { ok: false, error: check.error ?? 'Invalid profile.' });
        }
        const prevRoomCode = roomManager.getRoomCodeByPlayer(check.data.playerId);
        if (prevRoomCode) socket.leave(prevRoomCode);

        const created = roomManager.createRoom(check.data, socket.id, payload?.settings ?? {});
        emitPreviousRoomUpdate(created.previousRoom);
        socket.join(created.room.code);
        io.to(created.room.code).emit('room:state', created.room);
        broadcastPublicRooms();
        return reply(ack, { ok: true, data: created.room });
      }
    );

    socket.on(
      'room:join',
      (payload: { profile?: unknown; code?: string }, ack?: unknown) => {
        const check = resolveSession(payload?.profile);
        if (!check.ok || !check.data) {
          return reply(ack, { ok: false, error: check.error ?? 'Invalid profile.' });
        }
        const prevRoomCode = roomManager.getRoomCodeByPlayer(check.data.playerId);
        const res = roomManager.joinRoom(check.data, socket.id, String(payload?.code ?? ''));
        if (!res.ok || !res.room) {
          return reply(ack, { ok: false, error: res.error ?? 'Could not join room.' });
        }
        if (prevRoomCode && prevRoomCode !== res.room.code) {
          socket.leave(prevRoomCode);
        }
        emitPreviousRoomUpdate(res.previousRoom);
        socket.join(res.room.code);
        io.to(res.room.code).emit('room:state', res.room);
        broadcastPublicRooms();
        return reply(ack, { ok: true, data: { room: res.room, rejoined: Boolean(res.rejoined) } });
      }
    );

    socket.on('room:quick_match', (payload: { profile?: unknown }, ack?: unknown) => {
      const check = resolveSession(payload?.profile);
      if (!check.ok || !check.data) {
        return reply(ack, { ok: false, error: check.error ?? 'Invalid profile.' });
      }
      const prevRoomCode = roomManager.getRoomCodeByPlayer(check.data.playerId);
      const res = roomManager.quickMatch(check.data, socket.id);
      if (prevRoomCode && prevRoomCode !== res.room.code) {
        socket.leave(prevRoomCode);
      }
      emitPreviousRoomUpdate(res.previousRoom);
      socket.join(res.room.code);
      io.to(res.room.code).emit('room:state', res.room);
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: { room: res.room, matched: res.matched } });
    });

    socket.on('room:ready', (payload: { ready?: boolean }, ack?: unknown) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: 'Not connected with a profile.' });
      const res = roomManager.setReady(playerId, Boolean(payload?.ready));
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? 'Could not update ready state.' });
      }
      io.to(res.room.code).emit('room:state', res.room);
      return reply(ack, { ok: true, data: res.room });
    });

    socket.on('room:update_settings', (payload: Partial<RoomSettings>, ack?: unknown) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: 'Not connected with a profile.' });
      const res = roomManager.updateRoomSettings(playerId, payload ?? {});
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? 'Could not update room settings.' });
      }
      io.to(res.room.code).emit('room:state', res.room);
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: res.room });
    });

    socket.on('room:start', (ack?: unknown) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: 'Not connected with a profile.' });
      const res = roomManager.startRace(playerId);
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? 'Could not start race.' });
      }
      io.to(res.room.code).emit('room:state', res.room);
      io.to(res.room.code).emit('race:countdown', {
        room: res.room,
        serverTime: Date.now(),
      });
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: res.room });
    });

    socket.on('room:return_to_lobby', (ack?: unknown) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: false, error: 'Not connected with a profile.' });
      const res = roomManager.returnToLobby(playerId);
      if (!res.ok || !res.room) {
        return reply(ack, { ok: false, error: res.error ?? 'Could not return to lobby.' });
      }
      io.to(res.room.code).emit('room:state', res.room);
      broadcastPublicRooms();
      return reply(ack, { ok: true, data: res.room });
    });

    socket.on('room:leave', (ack?: unknown) => {
      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId) return reply(ack, { ok: true });
      const res = roomManager.leaveRoom(playerId);
      if (res.roomCode) {
        socket.leave(res.roomCode);
        if (res.room) {
          io.to(res.roomCode).emit('room:state', res.room);
        }
        if (res.results) {
          io.to(res.roomCode).emit('race:results', res.results);
          io.emit('leaderboard:updated', roomManager.getLeaderboard(50));
        }
      }
      broadcastPublicRooms();
      return reply(ack, { ok: true });
    });

    socket.on('race:state', (payload: ClientCarSyncPayload) => {
      const now = Date.now();
      // Cap per-socket update ingestion to ~30 Hz
      if (now - lastStateEmitMs < 28) return;
      lastStateEmitMs = now;

      const playerId = roomManager.getPlayerIdBySocket(socket.id);
      if (!playerId || !payload || typeof payload !== 'object') return;
      const update = roomManager.applyClientCarUpdate(playerId, payload, now);
      if (update.roomCode && update.roomView) {
        io.to(update.roomCode).emit('room:state', update.roomView);
      }
      if (update.roomCode && update.results) {
        io.to(update.roomCode).emit('race:results', update.results);
        io.emit('leaderboard:updated', roomManager.getLeaderboard(50));
        broadcastPublicRooms();
      }
    });

    socket.on('disconnect', () => {
      const res = roomManager.handleDisconnect(socket.id);
      if (res.roomCode && res.room) {
        io.to(res.roomCode).emit('room:state', res.room);
        broadcastPublicRooms();
      }
    });
  });

  // Authoritative 20 Hz room tick (countdown -> GO!, race snapshots, completion checks)
  const raceTickTimer = setInterval(() => {
    const events = roomManager.tickRooms(Date.now());
    for (const ev of events) {
      if (ev.statusChanged) {
        io.to(ev.roomCode).emit('room:state', ev.statusChanged);
      }
      if (ev.snapshot) {
        io.to(ev.roomCode).emit('race:snapshot', ev.snapshot);
      }
      if (ev.results) {
        io.to(ev.roomCode).emit('race:results', ev.results);
        io.emit('leaderboard:updated', roomManager.getLeaderboard(50));
        broadcastPublicRooms();
      }
    }
  }, 50);

  // Periodic sweep removing disconnected players after grace timeout
  const cleanupTimer = setInterval(() => {
    const updates = roomManager.sweepExpiredDisconnects(Date.now());
    if (updates.length > 0) {
      for (const u of updates) {
        if (u.room) {
          io.to(u.roomCode).emit('room:state', u.room);
        }
        if (u.results) {
          io.to(u.roomCode).emit('race:results', u.results);
          io.emit('leaderboard:updated', roomManager.getLeaderboard(50));
        }
      }
      broadcastPublicRooms();
    }
  }, 2000);

  // Mount Vite middleware in development or serve built dist/ in production
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const shutdown = () => {
    clearInterval(raceTickTimer);
    clearInterval(cleanupTimer);
    io.close();
    httpServer.close(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Ultimate Speed Racers server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
