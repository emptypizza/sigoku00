const moveCodes = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]);
const fallback = {
  w: 'KeyW',
  ㅈ: 'KeyW',
  a: 'KeyA',
  ㅁ: 'KeyA',
  s: 'KeyS',
  ㄴ: 'KeyS',
  d: 'KeyD',
  ㅇ: 'KeyD',
  f: 'KeyF',
  ㄹ: 'KeyF',
  e: 'KeyE',
  ㄷ: 'KeyE',
  j: 'KeyJ',
  ㅓ: 'KeyJ',
  m: 'KeyM',
  ㅡ: 'KeyM',
  c: 'KeyC',
  ㅊ: 'KeyC',
  ' ': 'Space',
  Shift: 'ShiftLeft',
};

export function createInput({
  canvas,
  jumpButton,
  punchButton,
  sheet,
  onAction,
  onPunch,
  onEscape,
  onJournal,
  onEmoteKey,
  onLook,
  onGesture,
  onMeditationKey,
  isMeditating,
  enabled = () => true,
}) {
  const pressed = new Set(),
    fingers = new Map();
  const pad = document.querySelector('#stick'),
    knob = pad.firstElementChild;
  let pendingJump = null,
    stickX = 0,
    stickZ = 0,
    sprint = false;
  const codeOf = (e) =>
    e.code && e.code !== 'Unidentified'
      ? e.code
      : fallback[e.key.toLowerCase()] || fallback[e.key] || e.key;
  function clearStick() {
    stickX = stickZ = 0;
    sprint = false;
    pad.hidden = true;
    document.body.classList.remove('stick-active');
  }
  function reset() {
    pressed.clear();
    pendingJump = null;
    const ids = [...fingers.keys()];
    fingers.clear();
    for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    clearStick();
  }
  window.addEventListener('keydown', (event) => {
    if (!enabled() || event.metaKey || event.ctrlKey || event.altKey) return;
    if (
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.closest('input, textarea, select'))
    )
      return;
    const code = codeOf(event);
    if (!sheet.open && onEmoteKey?.(code, event)) {
      event.preventDefault();
      return;
    }
    if (code === 'Escape') {
      if (!event.repeat) onEscape();
      return;
    }
    if (sheet.open || (code === 'Space' && document.activeElement?.closest('button, input')))
      return;
    if (isMeditating() && code !== 'KeyM') {
      if (moveCodes.has(code) || code === 'Space' || code === 'KeyF') {
        event.preventDefault();
        if (!event.repeat) onMeditationKey(code);
      }
      return;
    }
    if (!moveCodes.has(code) && !['Space', 'KeyF', 'KeyE', 'KeyJ', 'KeyM'].includes(code)) return;
    event.preventDefault();
    if (event.repeat) return;
    onGesture();
    if (moveCodes.has(code)) pressed.add(code);
    if (code === 'Space') pendingJump = axes();
    if (code === 'KeyF') onAction();
    if (code === 'KeyE' || code === 'KeyJ') onPunch?.();
    if (code === 'KeyM') onJournal();
  });
  window.addEventListener('keyup', (event) => pressed.delete(codeOf(event)));
  for (const name of ['blur', 'pagehide', 'languagechange', 'compositionstart'])
    window.addEventListener(name, reset);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset();
  });
  canvas.addEventListener('pointerdown', (e) => {
    onGesture();
    if (sheet.open || isMeditating() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    const walk = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.52;
    if ([...fingers.values()].some((f) => f.walk === walk)) return;
    fingers.set(e.pointerId, { walk, x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (walk) {
      pad.style.left = e.clientX + 'px';
      pad.style.top = e.clientY + 'px';
      knob.style.transform = 'translate(-50%,-50%)';
      pad.hidden = false;
      document.body.classList.add('stick-active');
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y;
    if (!f.walk) {
      onLook(dx, dy);
      f.x = e.clientX;
      f.y = e.clientY;
      return;
    }
    const length = Math.hypot(dx, dy),
      distance = Math.min(39, length);
    const strength = Math.min(1, Math.max(0, (length - 5) / 18));
    stickX = length ? (dx / length) * strength : 0;
    stickZ = length ? (dy / length) * strength : 0;
    sprint = length >= 36;
    knob.style.transform =
      'translate(calc(-50% + ' +
      (length ? (dx * distance) / length : 0) +
      'px),calc(-50% + ' +
      (length ? (dy * distance) / length : 0) +
      'px))';
  });
  const release = (e) => {
    if (fingers.get(e.pointerId)?.walk) clearStick();
    fingers.delete(e.pointerId);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, release);
  jumpButton.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (sheet.open || isMeditating()) return;
    onGesture();
    pendingJump = axes();
  });
  jumpButton.addEventListener('click', (e) => {
    if (!sheet.open && !isMeditating() && e.detail === 0) pendingJump = axes();
  });
  if (punchButton) {
    punchButton.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (sheet.open || isMeditating()) return;
      onGesture();
      onPunch?.();
    });
    punchButton.addEventListener('click', (e) => {
      if (!sheet.open && !isMeditating() && e.detail === 0) {
        onGesture();
        onPunch?.();
      }
    });
  }
  function axes() {
    const x =
      stickX +
      Number(pressed.has('KeyD') || pressed.has('ArrowRight')) -
      Number(pressed.has('KeyA') || pressed.has('ArrowLeft'));
    const z =
      stickZ +
      Number(pressed.has('KeyS') || pressed.has('ArrowDown')) -
      Number(pressed.has('KeyW') || pressed.has('ArrowUp'));
    return { x, z, sprint: sprint || pressed.has('ShiftLeft') || pressed.has('ShiftRight') };
  }
  function read(yaw) {
    const jump = Boolean(pendingJump);
    const { x, z, sprint } = pendingJump || axes();
    pendingJump = null;
    return {
      x: x * Math.cos(yaw) + z * Math.sin(yaw),
      z: z * Math.cos(yaw) - x * Math.sin(yaw),
      sprint,
      jump,
    };
  }
  return { reset, read };
}
