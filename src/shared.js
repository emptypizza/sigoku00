import { fieldSeat } from './course.js';
import { COURTYARD_SPAWN, HALL_CUSHIONS } from './art/hall-layout.js';
import { isValidNoviceName, noviceNameFromId, pickNoviceName, uniqueNoviceName } from './names.js';
import { MAX_ROOM_VISITORS, validateMoveState } from './sanctuary-protocol.js';
import { EMOTE_MS, EMOTE_RANGE, canEmote, emoteById, emoteDistance } from './emotes.js';

const P2P_APP_ID = 'emptypizza-sigoku00-windknot-v1';
const P2P_RELAYS = [
  'wss://nos.lol',
  'wss://relay.ditto.pub',
  'wss://nostr.mom',
  'wss://relay.snort.social',
  'wss://relay.primal.net',
];
const RTC_CONFIG = {
  iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }],
};

function defaultPose() {
  return {
    area: 'courtyard',
    mat: null,
    ...COURTYARD_SPAWN,
    yaw: Math.PI,
    mode: 'idle',
    phase: 0,
    breath: 0,
    cycles: 0,
    stage: 0,
    seat: null,
    surfaceId: 'courtyard',
  };
}

function extractPose(state) {
  const pose = {
    area: state.area,
    mat: state.mat ?? null,
    x: state.x,
    y: state.y,
    z: state.z,
    yaw: state.yaw,
    mode: state.mode,
    phase: state.phase,
    stage: state.stage,
    breath: state.breath,
    cycles: state.cycles,
    seat: state.seat,
    surfaceId: state.surfaceId,
  };
  if (state.mode === 'meditate' || state.mode === 'sit') pose.gesture = state.gesture ?? 0;
  return pose;
}

export function connectIsland({
  wsUrl = '',
  protocols = [],
  retry = false,
  room = null,
  appearance,
  name,
  onWelcome,
  onPeers,
  onPunch,
  onEmote,
  onMerit,
  onClock,
  onGameOver,
  onRetryFailed,
  onStatus,
  onDisconnect,
}) {
  const peersMap = new Map();
  let currentName = isValidNoviceName(name) ? name : pickNoviceName();
  let currentRoom = room || 'sanctuary-1';
  let transport = null;
  let closed = false;
  let lastPose = null;
  let lastEncoded = '';
  let lastPost = 0;

  // Worker state
  let ws = null;
  let wsAttempt = 0;
  let wsPingTimer = null;
  let wsConnectTimer = null;
  let reconnectTimer = null;
  let reqSeq = 0;
  const pendingReqs = new Map();

  // P2P state
  let p2pRoom = null;
  let p2pSelfId = null;
  let sendHello = null;
  let sendPose = null;
  let sendClaim = null;
  let sendPunch = null;
  let sendEmote = null;
  let localMat = null;
  let localSeat = null;

  function emitStatus() {
    if (closed) return;
    let humanPeers = 0;
    for (const peer of peersMap.values()) {
      if (!peer.bot) humanPeers++;
    }
    if (humanPeers === 0) onStatus?.(currentName + ' · 온라인 1명');
    else onStatus?.('함께 수련 · ' + (humanPeers + 1) + '명 · ' + currentName);
  }

  function emitPeers() {
    if (closed) return;
    onPeers?.([...peersMap.values()]);
    emitStatus();
  }

  function clearPendingReqs(fallbackValue = null) {
    for (const resolve of pendingReqs.values()) resolve(fallbackValue);
    pendingReqs.clear();
  }

  function clearWorkerTimers() {
    clearTimeout(wsConnectTimer);
    clearInterval(wsPingTimer);
    wsConnectTimer = null;
    wsPingTimer = null;
  }

  function peerNamesExcluding(peerId) {
    const used = new Set([currentName]);
    for (const [id, peer] of peersMap) {
      if (id !== peerId && peer.name) used.add(peer.name);
    }
    return used;
  }

  function upsertP2PPeer(peerId, raw, isHello) {
    if (!raw || typeof raw !== 'object') return;
    const prev = peersMap.get(peerId) || {
      id: peerId,
      name: noviceNameFromId(peerId),
      appearance: 'boy',
      bot: false,
      mat: null,
      seat: null,
      ...defaultPose(),
    };
    prev.bot = false;
    if (isHello) {
      prev.appearance = raw.appearance === 'girl' ? 'girl' : 'boy';
      if (raw.name !== undefined) {
        const candidate = isValidNoviceName(raw.name) ? raw.name : noviceNameFromId(peerId);
        prev.name = uniqueNoviceName(candidate, peerNamesExcluding(peerId), peerId);
      }
      if (raw.mat === null || (Number.isInteger(raw.mat) && raw.mat >= 0 && raw.mat < HALL_CUSHIONS.length)) {
        prev.mat = raw.mat;
      }
      if (raw.seat === null || raw.seat === 0 || raw.seat === 1 || fieldSeat(raw.seat)) {
        prev.seat = raw.seat;
      }
    }
    const rawState = isHello ? raw.state : raw;
    if (rawState) {
      const checked = validateMoveState(rawState, prev.mat, prev.seat);
      if (checked.ok && !checked.ignore) {
        Object.assign(prev, checked.state);
        prev.aura = rawState.aura === 1 || rawState.aura === -1 ? rawState.aura : 0;
      }
    }
    peersMap.set(peerId, prev);
    emitPeers();
  }

  async function connectP2P(shard = 1) {
    if (closed) return;
    transport = 'p2p-connecting';
    try {
      const { joinRoom } = await import('trystero/nostr');
      if (closed) return;
      const targetRoom = room || 'cheongyeondang-' + shard;
      const joinedAt = performance.now();
      const roomObj = joinRoom(
        {
          appId: P2P_APP_ID,
          maxUsers: MAX_ROOM_VISITORS,
          relayConfig: { urls: P2P_RELAYS, redundancy: P2P_RELAYS.length },
          rtcConfig: RTC_CONFIG,
        },
        targetRoom,
      );
      p2pRoom = roomObj;
      const helloAction = roomObj.makeAction('hello');
      const poseAction = roomObj.makeAction('pose');
      const claimAction = roomObj.makeAction('claim');
      const punchAction = roomObj.makeAction('punch');
      const emoteAction = roomObj.makeAction('emote');
      const lastEmote = new Map();
      emoteAction.onMessage((kind, { peerId }) => {
        const peer = peersMap.get(peerId);
        const now = performance.now();
        if (closed || roomObj !== p2pRoom || !emoteById(kind) || !canEmote(peer) ||
            emoteDistance(lastPose, peer) > EMOTE_RANGE ||
            now - (lastEmote.get(peerId) ?? -Infinity) < EMOTE_MS) return;
        lastEmote.set(peerId, now);
        onEmote?.({ id: peerId, kind });
      });

      helloAction.onMessage((data, { peerId }) => upsertP2PPeer(peerId, data, true));
      poseAction.onMessage((data, { peerId }) => upsertP2PPeer(peerId, data, false));
      punchAction.onMessage((data, { peerId }) => {
        if (!data || typeof data !== 'object') return;
        const attacker = peersMap.get(peerId);
        const ax = Number.isFinite(data.x) ? data.x : attacker?.x;
        const ay = Number.isFinite(data.y) ? data.y : attacker?.y;
        const az = Number.isFinite(data.z) ? data.z : attacker?.z;
        const ayaw = Number.isFinite(data.yaw) ? data.yaw : (attacker?.yaw ?? 0);
        const arm = data.arm === -1 ? -1 : 1;
        let fx = -Math.sin(ayaw),
          fz = -Math.cos(ayaw);
        const flen = Math.hypot(fx, fz);
        if (flen > 1e-5) {
          fx /= flen;
          fz /= flen;
        }
        let targetId = null;
        let dirX = fx;
        let dirZ = fz;
        if (typeof data.targetId === 'string' && Number.isFinite(ax) && Number.isFinite(az)) {
          const target =
            data.targetId === p2pSelfId ? lastPose : peersMap.get(data.targetId);
          if (target) {
            const dx = target.x - ax;
            const dz = target.z - az;
            const dy = Math.abs(target.y - ay);
            const dist = Math.hypot(dx, dz);
            if (dist <= 3.1 && dy <= 1.9) {
              targetId = data.targetId;
              if (dist > 0.05) {
                dirX = dx / dist;
                dirZ = dz / dist;
              }
            }
          }
        }
        onPunch?.({ t: 'punch', id: peerId, arm, targetId, dirX, dirZ });
      });
      claimAction.onMessage((data, { peerId }) => {
        if (!data || typeof data !== 'object') return;
        let peer = peersMap.get(peerId);
        if (!peer) {
          peer = {
            id: peerId,
            name: noviceNameFromId(peerId),
            appearance: 'boy',
            mat: null,
            seat: null,
            ...defaultPose(),
          };
          peersMap.set(peerId, peer);
        }
        if (
          data.kind === 'mat' &&
          (data.value === null ||
            (Number.isInteger(data.value) && data.value >= 0 && data.value < HALL_CUSHIONS.length))
        ) {
          peer.mat = data.value;
        } else if (data.kind === 'seat' && (data.value === null || data.value === 0 || data.value === 1 || fieldSeat(data.value))) {
          peer.seat = data.value;
        }
      });

      roomObj.onPeerJoin(({ peerId }) => {
        if (closed || roomObj !== p2pRoom) return;
        if (!room && shard < 20 && peersMap.size >= MAX_ROOM_VISITORS && performance.now() - joinedAt < 3500) {
          peersMap.clear();
          p2pRoom = null;
          roomObj.leave().catch(() => {});
          connectP2P(shard + 1);
          return;
        }
        helloAction
          .send(
            {
              appearance,
              name: currentName,
              mat: localMat,
              seat: localSeat,
              state: lastPose || defaultPose(),
            },
            { target: peerId },
          )
          .catch(() => {});
      });

      roomObj.onPeerLeave(({ peerId }) => {
        if (closed || roomObj !== p2pRoom) return;
        lastEmote.delete(peerId);
        if (peersMap.delete(peerId)) emitPeers();
      });

      await roomObj.ready;
      const self = await roomObj.getSelf();
      if (closed) {
        roomObj.leave().catch(() => {});
        return;
      }

      p2pSelfId = self.peerId;
      sendHello = (payload, opts) => helloAction.send(payload, opts).catch(() => {});
      sendPose = (payload) => poseAction.send(payload).catch(() => {});
      sendClaim = (payload) => claimAction.send(payload).catch(() => {});
      sendPunch = (payload) => punchAction.send(payload).catch(() => {});
      sendEmote = (kind) => {
        for (const [id, peer] of peersMap) {
          if (emoteDistance(peer, lastPose) <= EMOTE_RANGE)
            emoteAction.send(kind, { target: id }).catch(() => {});
        }
        onEmote?.({ id: p2pSelfId, kind });
      };
      transport = 'p2p';
      currentRoom = targetRoom;
      lastEncoded = '';
      onWelcome?.({ id: p2pSelfId, name: currentName, room: currentRoom, transport: 'p2p' });
      emitStatus();
      if (lastPose) sendHello({ appearance, name: currentName, mat: localMat, seat: localSeat, state: lastPose });
    } catch {
      if (closed) return;
      onStatus?.('다시 연결 중');
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => connectP2P(1), 2500);
    }
  }

  function buildWorkerUrl(base) {
    const url = new URL(base);
    if (retry) url.searchParams.set('retry', '1');
    else url.searchParams.delete('retry');
    url.searchParams.set('appearance', appearance === 'girl' ? 'girl' : 'boy');
    url.searchParams.set('name', currentName);
    if (room) url.searchParams.set('room', room);
    return url.toString();
  }

  function connectWorker() {
    if (closed) return;
    if (!wsUrl) {
      connectP2P(1);
      return;
    }

    let welcomed = false;
    let socket;
    try {
      socket = new WebSocket(buildWorkerUrl(wsUrl), protocols);
    } catch {
      if (retry) onRetryFailed?.();
      else connectP2P(1);
      return;
    }
    ws = socket;

    const failBeforeWelcome = () => {
      if (socket !== ws || welcomed || closed) return;
      clearWorkerTimers();
      try {
        socket.close();
      } catch {}
      ws = null;
      if (retry) onRetryFailed?.();
      else if (wsAttempt) reconnectTimer = setTimeout(connectWorker, 2500);
      else connectP2P(1);
    };

    wsConnectTimer = setTimeout(failBeforeWelcome, 8500);

    socket.addEventListener('open', () => {
      if (socket !== ws || closed) return;
      wsPingTimer = setInterval(requestTime, 25000);
    });

    socket.addEventListener('message', (event) => {
      if (socket !== ws || closed || typeof event.data !== 'string') return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.t === 'gameover') {
        leave();
        onGameOver?.(msg);
        return;
      }
      if (msg.t === 'welcome') {
        welcomed = true;
        retry = false;
        wsAttempt = 0;
        clearTimeout(wsConnectTimer);
        wsConnectTimer = null;
        transport = 'worker';
        currentName = isValidNoviceName(msg.name) ? msg.name : currentName;
        currentRoom = msg.room || currentRoom;
        peersMap.clear();
        for (const p of msg.peers || []) peersMap.set(p.id, p);
        lastEncoded = '';
        onWelcome?.({
          id: msg.id, name: currentName, room: currentRoom, transport: 'worker', merit: msg.merit,
          round: msg.round, serverNow: msg.serverNow,
        });
        emitPeers();
        if (lastPose && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ t: 'move', state: lastPose }));
        }
        return;
      }

      if (msg.t === 'peer_join' || msg.t === 'peer') {
        if (msg.peer?.id) {
          peersMap.set(msg.peer.id, msg.peer);
          emitPeers();
        }
        return;
      }

      if (msg.t === 'aura') {
        const peer = peersMap.get(msg.id);
        if (peer && [-1, 0, 1].includes(msg.aura)) {
          peer.aura = msg.aura;
          emitPeers();
        }
        return;
      }
      if (msg.t === 'peer_leave') {
        if (peersMap.delete(msg.id)) emitPeers();
        return;
      }

      if ((msg.t === 'mat' || msg.t === 'seat') && msg.reqId && pendingReqs.has(msg.reqId)) {
        const resolve = pendingReqs.get(msg.reqId);
        pendingReqs.delete(msg.reqId);
        resolve(msg.t === 'mat' ? msg.mat : msg.seat);
        return;
      }

      if (welcomed && msg.t === 'time') {
        onClock?.(msg);
        return;
      }
      if (welcomed && msg.t === 'merit') {
        onMerit?.(msg);
        return;
      }

      if (welcomed && msg.t === 'emote' && emoteById(msg.kind)) {
        onEmote?.(msg);
        return;
      }
      if (msg.t === 'punch') {
        onPunch?.(msg);
      }
    });

    const onDrop = () => {
      if (socket !== ws || closed) return;
      if (!welcomed) {
        failBeforeWelcome();
        return;
      }
      clearWorkerTimers();
      ws = null;
      transport = null;
      clearPendingReqs(null);
      peersMap.clear();
      lastEncoded = '';
      onPeers?.([]);
      onDisconnect?.();
      onStatus?.('다시 연결 중');
      wsAttempt++;
      clearTimeout(reconnectTimer);
      // Never switch an active server round to the separate local balance.
      const delay = Math.min(8000, 1200 * 2 ** (wsAttempt - 1));
      reconnectTimer = setTimeout(connectWorker, delay);
    };

    socket.addEventListener('close', onDrop);
    socket.addEventListener('error', onDrop);
  }

  function post(state, force = false) {
    if (closed) return;
    const pose = extractPose(state);
    if (transport === 'p2p') pose.aura = state.aura;
    lastPose = pose;
    if (transport !== 'worker' && transport !== 'p2p') return;
    if (!force && performance.now() - lastPost < 65) return;
    const encoded = JSON.stringify(pose);
    if (!force && encoded === lastEncoded) return;
    lastPost = performance.now();
    lastEncoded = encoded;

    if (transport === 'worker' && ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'move', state: pose }));
    } else if (transport === 'p2p' && sendPose) {
      sendPose(pose);
    }
  }

  function emote(kind, state) {
    if (closed || !canEmote(state) || !emoteById(kind)) return false;
    // Flush a sub-frame movement before the range check. Preserve pose
    // deduplication so an idle emote never causes a room-wide move broadcast.
    lastPost = -Infinity;
    post(state);
    if (transport === 'worker' && ws?.readyState === WebSocket.OPEN)
      ws.send(JSON.stringify({ t: 'emote', kind }));
    else if (transport === 'p2p' && sendEmote) sendEmote(kind);
    else return false;
    return true;
  }

  function punch(payload) {
    if (closed || !payload || (transport !== 'worker' && transport !== 'p2p')) return;
    const msg = {
      arm: payload.arm === -1 ? -1 : 1,
      targetId: typeof payload.targetId === 'string' ? payload.targetId : null,
      x: Number.isFinite(payload.x) ? payload.x : lastPose?.x || 0,
      y: Number.isFinite(payload.y) ? payload.y : lastPose?.y || 0,
      z: Number.isFinite(payload.z) ? payload.z : lastPose?.z || 0,
      yaw: Number.isFinite(payload.yaw) ? payload.yaw : lastPose?.yaw || 0,
    };
    if (transport === 'worker' && ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'punch', ...msg }));
    } else if (transport === 'p2p' && sendPunch) {
      sendPunch(msg);
    }
  }

  function workerRequest(type, payload) {
    return new Promise((resolve) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        resolve(null);
        return;
      }
      const reqId = ++reqSeq;
      const timer = setTimeout(() => {
        if (pendingReqs.delete(reqId)) resolve(null);
      }, 4000);
      pendingReqs.set(reqId, (val) => {
        clearTimeout(timer);
        resolve(val);
      });
      ws.send(JSON.stringify({ t: type, reqId, ...payload }));
    });
  }

  async function seat(claim, preferred) {
    if (closed) return null;
    if (transport === 'worker') {
      return workerRequest('seat', { claim: Boolean(claim), preferred });
    }
    if (!claim) {
      localSeat = null;
      sendClaim?.({ kind: 'seat', value: null });
      return null;
    }
    if (localSeat !== null) return localSeat;
    const pref = preferred === 1 ? 1 : 0;
    const order = fieldSeat(preferred) ? [preferred] : [pref, 1 - pref];
    const used = new Set();
    for (const peer of peersMap.values()) {
      if (peer.seat !== null && peer.seat !== undefined) used.add(peer.seat);
    }
    let choice = order.find((idx) => !used.has(idx)) ?? null;
    if (choice === null) return null;
    localSeat = choice;
    sendClaim?.({ kind: 'seat', value: choice });
    await new Promise((r) => setTimeout(r, 90));
    if (closed) return null;
    for (const [peerId, peer] of peersMap) {
      if (peer.seat === choice && p2pSelfId && peerId < p2pSelfId) {
        used.add(choice);
        choice = order.find((idx) => !used.has(idx)) ?? null;
        localSeat = choice;
        sendClaim?.({ kind: 'seat', value: choice });
        break;
      }
    }
    return localSeat;
  }

  async function mat(claim, order) {
    if (closed) return null;
    if (transport === 'worker') {
      return workerRequest('mat', { claim: Boolean(claim), order });
    }
    if (!claim) {
      localMat = null;
      sendClaim?.({ kind: 'mat', value: null });
      return null;
    }
    if (localMat !== null) return localMat;
    if (!Array.isArray(order)) return null;
    const used = new Set();
    for (const peer of peersMap.values()) {
      if (peer.mat !== null && peer.mat !== undefined) used.add(peer.mat);
    }
    let choice =
      order.find((i) => Number.isInteger(i) && i >= 0 && i < HALL_CUSHIONS.length && !used.has(i)) ??
      null;
    if (choice === null) return null;
    localMat = choice;
    sendClaim?.({ kind: 'mat', value: choice });
    await new Promise((r) => setTimeout(r, 90));
    if (closed) return null;
    for (const [peerId, peer] of peersMap) {
      if (peer.mat === choice && p2pSelfId && peerId < p2pSelfId) {
        used.add(choice);
        choice =
          order.find(
            (i) => Number.isInteger(i) && i >= 0 && i < HALL_CUSHIONS.length && !used.has(i),
          ) ?? null;
        localMat = choice;
        sendClaim?.({ kind: 'mat', value: choice });
        break;
      }
    }
    return localMat;
  }

  function requestTime() {
    if (transport === 'worker' && ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'time' }));
    }
  }
  function suspend() {
    closed = true;
    clearWorkerTimers();
    clearTimeout(reconnectTimer);
    clearPendingReqs(null);
    if (ws) {
      try {
        ws.close(1000, 'leave');
      } catch {}
      ws = null;
    }
    if (p2pRoom) {
      p2pRoom.leave().catch(() => {});
      p2pRoom = null;
    }
  }

  function resume(event) {
    if (event.persisted && closed) {
      closed = false;
      peersMap.clear();
      localMat = localSeat = null;
      lastEncoded = '';
      onPeers?.([]);
      onDisconnect?.();
      connectWorker();
    }
  }
  function leave() {
    window.removeEventListener('pagehide', suspend);
    window.removeEventListener('pageshow', resume);
    suspend();
  }
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);

  connectWorker();
  return { post, seat, mat, punch, emote, requestTime, leave };
}
