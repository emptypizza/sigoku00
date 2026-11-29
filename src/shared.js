export function connectIsland({ appearance, onPeers, onStatus, onDisconnect }) {
  let id,
    token,
    stream,
    sending = false,
    lastSent = '',
    lastPost = 0,
    closed = false,
    reconnect;
  const api = (path, body) =>
    fetch('./api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    }).then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    });
  function lost() {
    if (closed) return;
    stream?.close();
    stream = null;
    id = null;
    token = null;
    lastSent = '';
    onPeers([]);
    onDisconnect();
    onStatus('다시 연결 중');
    clearTimeout(reconnect);
    reconnect = setTimeout(join, 1200);
  }
  async function join() {
    try {
      const session = await api('join', { appearance });
      if (closed) return;
      id = session.id;
      token = session.token;
      lastSent = '';
      stream = new EventSource(
        './api/events?id=' + encodeURIComponent(id) + '&key=' + encodeURIComponent(token),
      );
      stream.onmessage = (e) => {
        const peers = JSON.parse(e.data).filter((p) => p.id !== id);
        onPeers(peers);
        onStatus('함께 수련 · ' + (peers.length + 1) + '명');
      };
      stream.onerror = lost;
    } catch {
      lost();
    }
  }
  async function post(state) {
    if (!id || sending || performance.now() - lastPost < 65) return;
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
    const encoded = JSON.stringify(pose);
    if (encoded === lastSent) return;
    sending = true;
    lastPost = performance.now();
    const current = id;
    try {
      await api('move', { id, token, state: pose });
      if (current === id) lastSent = encoded;
    } catch {
      if (current === id) lost();
    } finally {
      sending = false;
    }
  }
  async function seat(claim, preferred) {
    if (!id) return null;
    try {
      return (await api('seat', { id, token, claim, preferred })).seat;
    } catch {
      return null;
    }
  }
  async function mat(claim, order) {
    if (!id) return null;
    try {
      return (await api('mat', { id, token, claim, order })).mat;
    } catch {
      return null;
    }
  }
  function leave() {
    closed = true;
    clearTimeout(reconnect);
    stream?.close();
    if (id) navigator.sendBeacon('./api/leave', JSON.stringify({ id, token }));
  }
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && closed) {
      closed = false;
      stream = null;
      id = token = null;
      onPeers([]);
      onDisconnect();
      join();
    }
  });
  join();
  return { post, seat, mat };
}
