import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getTrackById } from '../game/data/tracks';
import { buildTrackGeometry } from '../game/logic/physics';
import {
  MULTIPLAYER_COUNTDOWN_MS,
  MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS,
  sanitizePlayerId,
  sanitizePlayerName,
  sanitizeRoomCode,
} from '../shared/multiplayer';
import { MultiplayerRoomManager, type PlayerSessionData } from './roomManager';

function makeSession(id: string, name: string): PlayerSessionData {
  return {
    playerId: id,
    displayName: name,
    avatarId: 'helmet_apex',
    avatarColor: '#0EA5E9',
    carId: 'street_viper',
    carName: 'Street Viper',
    carColor: '#EF4444',
    carSkin: 'solid',
  };
}

describe('sanitizePlayerName', () => {
  it('accepts valid names and rejects empty, short, or long names', () => {
    assert.deepEqual(sanitizePlayerName('Turbo_Max 1'), { valid: true, name: 'Turbo_Max 1' });
    assert.equal(sanitizePlayerName('A').valid, false);
    assert.equal(sanitizePlayerName('   ').valid, false);
    assert.equal(sanitizePlayerName('ThisNameIsWayTooLongForARacer').valid, false);
  });

  it('strips HTML tags and script characters safely', () => {
    const res = sanitizePlayerName('<script>alert(1)</script>Leo');
    assert.equal(res.valid, true);
    assert.equal(res.name.includes('<'), false);
    assert.equal(res.name.includes('>'), false);
    assert.equal(res.name, 'alert1Leo');
  });
});

describe('MultiplayerRoomManager', () => {
  it('creates rooms with unique codes and handles join errors accurately', () => {
    const mgr = new MultiplayerRoomManager();
    const p1 = makeSession('player_0001', 'Alice');
    const p2 = makeSession('player_0002', 'Bob');
    const p3 = makeSession('player_0003', 'Cara');

    const created = mgr.createRoom(p1, 'sock_1', { maxPlayers: 2, laps: 2, isPublic: true }, 1000);
    assert.equal(created.ok, true);
    const code = created.room.code;
    assert.equal(code.length, 6);

    const missing = mgr.joinRoom(p2, 'sock_2', 'ZZZZZZ', 1100);
    assert.equal(missing.ok, false);

    const joined = mgr.joinRoom(p2, 'sock_2', code, 1200);
    assert.equal(joined.ok, true);
    assert.equal(joined.room?.players.length, 2);

    const full = mgr.joinRoom(p3, 'sock_3', code, 1300);
    assert.equal(full.ok, false);
    assert.match(full.error ?? '', /full/i);
  });

  it('supports quick match creating and pairing players into public rooms', () => {
    const mgr = new MultiplayerRoomManager();
    const p1 = makeSession('player_1001', 'HostOne');
    const p2 = makeSession('player_1002', 'GuestTwo');

    const r1 = mgr.quickMatch(p1, 'sock_1', 1000);
    assert.equal(r1.ok, true);
    assert.equal(r1.matched, false);

    const r2 = mgr.quickMatch(p2, 'sock_2', 1200);
    assert.equal(r2.ok, true);
    assert.equal(r2.matched, true);
    assert.equal(r2.room.code, r1.room.code);
    assert.equal(r2.room.players.length, 2);
  });

  it('enforces host permissions, ready checks, and transfers host on disconnect', () => {
    const mgr = new MultiplayerRoomManager();
    const p1 = makeSession('player_2001', 'Host');
    const p2 = makeSession('player_2002', 'RacerTwo');

    const roomRes = mgr.createRoom(p1, 'sock_1', { maxPlayers: 8, laps: 2, isPublic: false }, 1000);
    const code = roomRes.room.code;

    // Cannot start with only 1 player
    assert.equal(mgr.startRace('player_2001', 1100).ok, false);

    mgr.joinRoom(p2, 'sock_2', code, 1200);

    // Non-host cannot update settings or start
    assert.equal(mgr.updateRoomSettings('player_2002', { laps: 3 }).ok, false);
    assert.equal(mgr.startRace('player_2002', 1300).ok, false);

    // Host cannot start while non-host is not ready
    assert.equal(mgr.startRace('player_2001', 1400).ok, false);

    // Guest readies up -> Host can start with 2/8 players!
    assert.equal(mgr.setReady('player_2002', true).ok, true);
    const started = mgr.startRace('player_2001', 1500);
    assert.equal(started.ok, true);
    assert.equal(started.room?.status, 'countdown');

    // Host disconnects -> host transfers immediately to p2
    const disc = mgr.handleDisconnect('sock_1', 2000);
    assert.ok(disc.room);
    assert.equal(disc.room.hostPlayerId, 'player_2002');
    assert.equal(disc.room.players.find((p) => p.playerId === 'player_2001')?.connected, false);
  });

  it('rejoins a disconnected player within grace window and removes after expiry', () => {
    const mgr = new MultiplayerRoomManager();
    const p1 = makeSession('player_3001', 'Alpha');
    const p2 = makeSession('player_3002', 'Beta');

    const created = mgr.createRoom(p1, 'sock_1', { maxPlayers: 4 }, 1000);
    const code = created.room.code;
    mgr.joinRoom(p2, 'sock_2', code, 1100);

    mgr.handleDisconnect('sock_2', 2000);
    // Rejoin inside grace window
    const rejoin = mgr.joinRoom(p2, 'sock_2_new', code, 5000);
    assert.equal(rejoin.ok, true);
    assert.equal(rejoin.rejoined, true);
    assert.equal(
      rejoin.room?.players.find((p) => p.playerId === 'player_3002')?.connected,
      true
    );

    // Disconnect again and sweep past lobby grace
    mgr.handleDisconnect('sock_2_new', 6000);
    const swept = mgr.sweepExpiredDisconnects(6000 + MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS + 10);
    assert.equal(swept.length, 1);
    assert.equal(swept[0].room?.players.length, 1);
  });

  it('validates sequential 2-lap checkpoints, rejects false laps, and awards win to actual 1st finisher', () => {
    const mgr = new MultiplayerRoomManager();
    const p1 = makeSession('player_4001', 'FirstPlace');
    const p2 = makeSession('player_4002', 'SecondPlace');

    const created = mgr.createRoom(
      p1,
      'sock_1',
      { trackId: 'jungle_valley', laps: 2, maxPlayers: 4 },
      1000
    );
    const code = created.room.code;
    mgr.joinRoom(p2, 'sock_2', code, 1050);
    mgr.setReady('player_4002', true);
    mgr.startRace('player_4001', 2000);

    const startAt = 2000 + MULTIPLAYER_COUNTDOWN_MS;
    mgr.tickRooms(startAt + 100);

    const track = getTrackById('jungle_valley');
    const geometry = buildTrackGeometry(track.waypoints, track.roadWidth);
    const n = geometry.samples.length;

    const sendSteps = (playerId: string, lapsToRun: number, baseTime: number) => {
      let seq = 1;
      let t = baseTime;
      const step = 4;
      for (let lap = 0; lap < lapsToRun; lap++) {
        for (let i = 0; i < n; i += step) {
          const pt = geometry.samples[i];
          mgr.applyClientCarUpdate(
            playerId,
            {
              x: pt.x,
              y: pt.y,
              vx: 100,
              vy: 0,
              angle: pt.angle,
              speed: 300,
              isNitroActive: false,
              isDrifting: false,
              isSpinning: false,
              jumpTimer: 0,
              shieldTimer: 0,
              seq: seq++,
            },
            t
          );
          t += 120;
        }
      }
      const finishPt = geometry.samples[0];
      const res = mgr.applyClientCarUpdate(
        playerId,
        {
          x: finishPt.x,
          y: finishPt.y,
          vx: 100,
          vy: 0,
          angle: finishPt.angle,
          speed: 300,
          isNitroActive: false,
          isDrifting: false,
          isSpinning: false,
          jumpTimer: 0,
          shieldTimer: 0,
          seq: seq++,
        },
        t + 120
      );
      return { endTime: t + 120, update: res };
    };

    // Trying to falsely jump straight to finish line without checkpoints must NOT finish
    const cheatTry = mgr.applyClientCarUpdate(
      'player_4002',
      {
        x: geometry.samples[0].x,
        y: geometry.samples[0].y,
        vx: 0,
        vy: 0,
        angle: 0,
        speed: 400,
        isNitroActive: false,
        isDrifting: false,
        isSpinning: false,
        jumpTimer: 0,
        shieldTimer: 0,
        seq: 1,
      },
      startAt + 200
    );
    assert.equal(Boolean(cheatTry.justFinished), false);

    // p2 legitimately finishes 2 laps FIRST
    const p2Run = sendSteps('player_4002', 2, startAt + 400);
    // p1 legitimately finishes 2 laps SECOND
    const p1Run = sendSteps('player_4001', 2, startAt + 500);

    const tickEvents = mgr.tickRooms(Math.max(p1Run.endTime, p2Run.endTime) + 100);
    const result =
      p1Run.update.results ?? p2Run.update.results ?? tickEvents.find((e) => e.results)?.results;
    assert.ok(result, 'Race should produce final results once all players finish');
    assert.equal(result.winnerPlayerId, 'player_4002');
    assert.equal(result.winnerName, 'SecondPlace');
    assert.equal(result.standings[0].position, 1);
    assert.equal(result.standings[0].completedLaps, 2);
    assert.equal(result.standings[0].finished, true);
    assert.equal(result.standings[1].playerId, 'player_4001');
    assert.equal(result.standings[1].position, 2);

    const lb = mgr.getLeaderboard();
    assert.equal(lb[0].playerId, 'player_4002');
    assert.equal(lb[0].wins, 1);
    assert.equal(lb[1].playerId, 'player_4001');
    assert.equal(lb[1].wins, 0);
  });

  it('sanitizes pasted room codes, accepts long UIDs, and emits previousRoom on switch', () => {
    assert.equal(sanitizeRoomCode('CODE: a7k 9p2'), 'A7K9P2');
    assert.equal(sanitizeRoomCode('Room #B3M4Q8!'), 'B3M4Q8');
    const longUid = 'firebase_' + 'a'.repeat(80);
    assert.equal(sanitizePlayerId(longUid), longUid);

    const mgr = new MultiplayerRoomManager();
    const p1 = makeSession('player_5001', 'HostOne');
    const p2 = makeSession('player_5002', 'GuestTwo');
    const r1 = mgr.createRoom(p1, 'sock_1', { maxPlayers: 4, isPublic: true }, 1000);
    mgr.joinRoom(p2, 'sock_2', r1.room.code, 1100);

    // Host switches to a brand new room -> previousRoom notifies GuestTwo & transfers host
    const r2 = mgr.createRoom(p1, 'sock_1', { maxPlayers: 4, isPublic: true }, 1200);
    assert.ok(r2.previousRoom);
    assert.equal(r2.previousRoom.roomCode, r1.room.code);
    assert.equal(r2.previousRoom.room?.hostPlayerId, 'player_5002');
    assert.equal(r2.previousRoom.room?.players.length, 1);
  });
});
