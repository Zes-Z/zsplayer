import { fallbackCover, stylesheet } from './player-assets.js';

const icons = {
  play: '<path d="m8 5 12 7-12 7z"/>',
  pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  previous: '<path d="M6 5v14M19 5 8 12l11 7z"/>',
  next: '<path d="M18 5v14M5 5l11 7-11 7z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
  sequential: '<path d="M3 6h15M3 12h10M3 18h10m4-9 4-3-4-3"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.4 5-3.3m4-5.4C15.5 7.4 17 6 19 6h2m-3-3 3 3-3 3"/>',
  repeat: '<path d="m15 2 3 3-3 3M3 11v-2a4 4 0 0 1 4-4h11M9 22l-3-3 3-3m12-3v2a4 4 0 0 1-4 4H6m4.5-8.5L12 9v6"/>',
  playlists: '<path d="M3 5h12M3 11h8M3 17h5m9 0V8l4-1"/><circle cx="14" cy="17" r="3"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  forward: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  external: '<path d="M6 18 18 6M7 6h11v11"/>',
};

export function svg(name: keyof typeof icons): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
}

export function menuText(className: string, text: string) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

export function menuButton(activate: () => void, checked?: boolean) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('role', checked === undefined ? 'menuitem' : 'menuitemradio');
  if (checked !== undefined) button.setAttribute('aria-checked', String(checked));
  button.addEventListener('click', activate);
  return button;
}

export function createPlayerView(root: ShadowRoot) {
  root.innerHTML = `
    <div class="shell">
      <div class="surface"></div>
      <div class="info" tabindex="0" aria-label="Music information" aria-haspopup="menu" aria-expanded="false" aria-controls="player-menu">
        <span class="title"><span data-title></span><span class="artist" data-artist></span></span>
        <div class="lyric" data-lyric></div>
        <div class="timeline">
          <span class="time" data-time>0:00 / 0:00</span>
          <input class="seek" type="range" min="0" max="1000" value="0">
          <button class="skip" data-previous type="button">${svg('previous')}</button>
          <button class="skip" data-next type="button">${svg('next')}</button>
        </div>
      </div>
      <button class="disc" type="button" aria-pressed="false">
        <span class="art"><img alt="" src="${fallbackCover}"></span>
        <span class="disc-control">${svg('play')}</span>
        <span class="lock-mark" hidden>${svg('lock')}</span>
      </button>
    </div>
    <div class="notice" role="status" hidden></div>
    <div class="menu" id="player-menu" role="menu" aria-labelledby="menu-heading" hidden>
      <div class="menu-header">
        <button class="menu-back" type="button" role="menuitem">${svg('back')}</button>
        <span id="menu-heading"></span>
        <button class="menu-close" type="button" role="menuitem">${svg('close')}</button>
      </div>
      <div class="menu-body"></div>
    </div>`;

  if ('adoptedStyleSheets' in root && 'replaceSync' in CSSStyleSheet.prototype) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(stylesheet);
    root.adoptedStyleSheets = [sheet];
  } else {
    const style = root.ownerDocument.createElement('style');
    style.textContent = stylesheet;
    root.prepend(style);
  }

  function element<T extends HTMLElement>(selector: string): T {
    const node = root.querySelector<T>(selector);
    if (!node) throw new Error(`Missing player element: ${selector}`);
    return node;
  }

  return {
    artist: element('[data-artist]'),
    cover: element<HTMLImageElement>('.art img'),
    disc: element<HTMLButtonElement>('.disc'),
    discControl: element('.disc-control'),
    info: element('.info'),
    lockMark: element('.lock-mark'),
    lyric: element('[data-lyric]'),
    menu: element('.menu'),
    menuBack: element<HTMLButtonElement>('.menu-back'),
    menuBody: element('.menu-body'),
    menuClose: element<HTMLButtonElement>('.menu-close'),
    menuHeading: element('#menu-heading'),
    next: element<HTMLButtonElement>('[data-next]'),
    notice: element('.notice'),
    previous: element<HTMLButtonElement>('[data-previous]'),
    seek: element<HTMLInputElement>('.seek'),
    time: element('[data-time]'),
    title: element('[data-title]'),
    trackLabel: element('.title'),
  };
}
