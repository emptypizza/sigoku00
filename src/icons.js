const paths = {
  heart: '<path fill="currentColor" stroke="none" d="M5 4h5v2h4V4h5v2h3v8h-3v3h-3v3h-3v2h-2v-2H8v-3H5v-3H2V6h3z"/><path d="M5 10V8h3" stroke="#fff5db"/>',
  external: '<path d="M10 5H5v14h14v-5M11 13l9-9m-7 0h7v7"/>',
  dunes: '<circle cx="16" cy="7" r="3"/><path d="M2 14q5-5 10 0t10 0M2 19q4-3 8-1m0 2q6-6 12-2"/>',
  cake: '<path d="M3 12h18v8H3zM3 15q2 3 4.5 0 2 3 4.5 0 2 3 4.5 0 2.5 3 4.5 0M8 12V9m8 3V9m-4 3V8M12 3q4 4 0 5-4-1 0-5Z"/>',
  flight: '<path d="m3 11 7-2 6-6q2-2 4-1-1 3-5 7l-1 1 5 6-2 2-7-4-3 3v3l-1 1-4-4 1-1h3l2-3z"/>',
  tea: '<path d="M4 10h16c0 5-3 9-8 9s-8-4-8-9ZM3 21h18M8.5 7c-2.5-2 2.5-3 0-5M15 7c-2.5-2 2.5-3 0-5"/><path d="M9 13c0 1.5 1.4 3 3 3 0-1.5-1.5-3-3-3Zm3 3q0-3 3-3 0 3-3 3"/>',
  forward: '<path d="m9 5 7 7-7 7"/>',
  bow: '<circle cx="14.5" cy="8" r="2.4"/><path d="m12 11-4 1.4L5.3 17m5.2-5.4 3 4 5.5 1.2M3 19h18"/>',
  beads:
    '<path d="M14.2 17.5c4.3-1.2 5.3-4.8 4.8-8.3M14.5 18l3.3 3M16.2 17.4l3.1 2.8"/><circle cx="6" cy="12" r="1.5"/><circle cx="6.5" cy="7.9" r="1.5"/><circle cx="9.6" cy="5.4" r="1.5"/><circle cx="13.6" cy="5.1" r="1.5"/><circle cx="17.1" cy="7" r="1.5"/><circle cx="7.9" cy="15.6" r="1.5"/><circle cx="11.5" cy="17.5" r="1.5"/>',
  moktak:
    '<path d="M4 15c0-3 2.7-5.1 6.2-5.1 1.8 0 2.2-.8 3.5-.8 2.9 0 5.5 2.8 5.5 6 0 3.3-3.1 5.4-7.7 5.4C7.2 20.5 4 18.4 4 15Z"/><path d="M6.6 15c2.2 1.5 6.8 1.3 8.7.3m-1-8.3 5-4"/><circle cx="12.8" cy="8" r="1.3"/>',
  meditate:
    '<circle cx="12" cy="5.8" r="2.1"/><path d="M9.5 12.3 8 15l-3 .8m9.6-3.5 1.4 2.8 3 .7M10 10h4l1 6-3 1.6L9 16l1-6Zm-2.6 6.7-3.2 1.5c.6 2.2 5.5 2.1 8.1.6 2.3 1.1 6.6 1.7 7.6-.6l-3.2-1.5"/>',
  sound: '<path d="m11 5-5 4H3v6h3l5 4zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  mute: '<path d="m11 5-5 4H3v6h3l5 4zM16 9l5 6m0-6-5 6"/>',
  book: '<path d="M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zM12 6v15"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  mouse: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 5v4"/>',
  jump: '<path d="m7 11 5-6 5 6m-5-6v12m-7 1q7 4 14 0"/>',
  punch:
    '<path d="M6.5 11V8.8a1.5 1.5 0 0 1 3 0V11m0-2.5a1.5 1.5 0 0 1 3 0V11m0-2.2a1.5 1.5 0 0 1 3 0V11m0-1.6a1.4 1.4 0 0 1 2.8 0v3.4c0 3.1-2.1 5.2-5.3 5.2H11c-2.8 0-4.8-1.7-5.2-4.3L5.4 12a1.6 1.6 0 0 1 2.6-1.4L9.5 12"/><path d="M3.2 7.5c1.2-2.2 3.4-3.6 6.1-4"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  again: '<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
};
export function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">' +
    paths[name] +
    '</svg>'
  );
}
export function mountIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
}
