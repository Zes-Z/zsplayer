import { fallbackCover, stylesheet } from './player-assets.js';

const icons = {
  play: '<path d="m8 5 12 7-12 7z"/>',
  pause: '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  previous: '<path d="M6 5v14M19 5 8 12l11 7z"/>',
  next: '<path d="M18 5v14M5 5l11 7-11 7z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
};

export function svg(name: keyof typeof icons): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
}

export function createPlayerView(root: ShadowRoot) {
  root.innerHTML = `
    <div class="shell">
      <div class="surface"></div>
      <div class="info" tabindex="0" aria-label="Music information">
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
    <div class="menu" role="menu" aria-label="Player menu" hidden></div>`;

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
    next: element<HTMLButtonElement>('[data-next]'),
    notice: element('.notice'),
    previous: element<HTMLButtonElement>('[data-previous]'),
    seek: element<HTMLInputElement>('.seek'),
    time: element('[data-time]'),
    title: element('[data-title]'),
  };
}
