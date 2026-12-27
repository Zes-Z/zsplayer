import { lyricAt, parseLrc, type Lyric } from './lyrics.js';
import { isRecord, parseManifest, type Playlist, type Track } from './manifest.js';
import { fallbackCover } from './player-assets.js';
import { createPlayerView, menuButton, menuText, svg } from './player-view.js';
import { hints, isLanguage, labels } from './strings.js';

export type { Manifest, Playlist, Track } from './manifest.js';

const playbackModes = ['sequential', 'shuffle', 'repeat'] as const;
export type PlaybackMode = typeof playbackModes[number];
export type TrackChangeEvent = CustomEvent<{ track: Track }>;

declare global {
  interface HTMLElementTagNameMap {
    'zs-player': ZsPlayer;
  }

  interface HTMLElementEventMap {
    'zsplayer:trackchange': TrackChangeEvent;
  }
}

interface SavedState {
  playlist: string;
  track: string;
  time: number;
  mode: PlaybackMode;
  locked: boolean;
  expanded: boolean;
}

interface PointerGesture {
  id: number;
  x: number;
  y: number;
  longPress: boolean;
}

type MenuView = 'main' | 'lists' | number;
type PlayerStatus = 'loading' | 'ready' | 'error';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/** A standalone player that can be preserved across DOM moves. */
export class ZsPlayer extends HTMLElement {
  static observedAttributes = ['lang', 'src'];

  readonly audio = new Audio();
  private readonly root = this.attachShadow({ mode: 'open' });
  private readonly view = createPlayerView(this.root);
  private connection?: AbortController;
  private manifestRequest?: AbortController;
  private trackRequest?: AbortController;
  private manifestURL?: URL;
  private status: PlayerStatus = 'loading';
  private playlists: Playlist[] = [];
  private listIndex = 0;
  private trackIndex = 0;
  private mode: PlaybackMode = 'sequential';
  private locked = false;
  private lyrics: Lyric[] = [];
  private displayedLyric?: string;
  private displayedProgress?: string;
  private pendingResume?: number;
  private lastSaved = 0;
  private menuView?: MenuView;
  private gesture?: PointerGesture;
  private suppressTouchUntil = 0;
  private leaveTimer?: number;
  private focusTimer?: number;
  private pressTimer?: number;
  private noticeTimer?: number;

  constructor() {
    super();
    this.audio.preload = 'metadata';
  }

  private get language() {
    const language = this.getAttribute('lang');
    return isLanguage(language) ? language : 'zh';
  }

  private get strings() {
    return labels[this.language];
  }

  private get storageKey() {
    return this.getAttribute('storage-key') || 'zsplayer:v1';
  }

  get tracks(): Track[] {
    return this.playlists[this.listIndex]?.tracks ?? [];
  }

  get track(): Track | undefined {
    return this.tracks[this.trackIndex];
  }

  get expanded(): boolean {
    return this.hasAttribute('expanded');
  }

  connectedCallback() {
    if (this.connection) return;
    this.connection = new AbortController();
    this.bind(this.connection.signal);
    void this.loadPlaylists();
  }

  disconnectedCallback() {
    // Navigation can move a still-playing element within the same turn.
    queueMicrotask(() => {
      if (this.isConnected || !this.connection) return;
      this.save();
      this.connection.abort();
      this.connection = undefined;
      this.manifestRequest?.abort();
      this.resetAudio();
      this.hideNotice();
      window.clearTimeout(this.leaveTimer);
      window.clearTimeout(this.focusTimer);
      window.clearTimeout(this.pressTimer);
      this.gesture = undefined;
      this.suppressTouchUntil = 0;
      this.updatePlayback();
    });
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    if (!this.connection || oldValue === newValue) return;
    if (name === 'src') {
      void this.loadPlaylists();
      return;
    }
    this.updateTrackLabels();
    this.updatePlayback();
  }

  private bind(signal: AbortSignal) {
    const options = { signal };
    const { cover, disc, info, menu, menuBack, menuClose, next, previous, seek } = this.view;

    this.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') this.expand(true);
    }, options);
    this.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      window.clearTimeout(this.leaveTimer);
      this.leaveTimer = window.setTimeout(() => {
        if (menu.hidden && !this.root.activeElement?.matches(':focus-visible')) this.expand(false);
      }, 320);
    }, options);
    this.addEventListener('focusin', () => {
      if (this.root.activeElement?.matches(':focus-visible')) this.expand(true);
    }, options);
    this.addEventListener('focusout', () => {
      window.clearTimeout(this.focusTimer);
      this.focusTimer = window.setTimeout(() => {
        if (!this.root.activeElement && !this.matches(':hover') && menu.hidden) this.expand(false);
      });
    }, options);
    disc.addEventListener('click', (event) => {
      if (event.detail && (this.gesture?.longPress || performance.now() < this.suppressTouchUntil)) return;
      if (this.audio.paused) void this.play();
      else this.audio.pause();
    }, options);
    for (const target of [disc, info]) {
      const activate = () => {
        if (target === disc) {
          this.toggleLock();
          this.closeMenu();
        } else {
          this.openMenu();
        }
      };
      target.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        // Touch uses our own timer. Some browsers also dispatch a context menu on release.
        if (event.pointerType === 'touch' || this.gesture || performance.now() < this.suppressTouchUntil) return;
        activate();
      }, options);
      target.addEventListener('pointerdown', (event) => {
        if (this.gesture || !event.isPrimary || event.pointerType === 'mouse' || event.button !== 0) return;
        if (target === info && event.target instanceof Element && event.target.closest('input, button')) return;
        const gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, longPress: false };
        this.gesture = gesture;
        this.suppressTouchUntil = 0;
        this.pressTimer = window.setTimeout(() => {
          gesture.longPress = true;
          activate();
        }, 480);
      }, options);
    }
    window.addEventListener('pointermove', (event) => {
      const gesture = this.gesture;
      if (gesture?.id === event.pointerId && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 9) {
        window.clearTimeout(this.pressTimer);
      }
    }, options);
    window.addEventListener('pointerup', (event) => this.finishGesture(event), options);
    window.addEventListener('pointercancel', (event) => this.finishGesture(event), options);
    previous.addEventListener('click', () => this.previous(), options);
    next.addEventListener('click', () => this.next(), options);
    seek.addEventListener('input', () => {
      if (this.pendingResume === undefined && Number.isFinite(this.audio.duration)) {
        this.audio.currentTime = seek.valueAsNumber / Number(seek.max) * this.audio.duration;
      }
      this.updateProgress();
    }, options);
    cover.addEventListener('error', () => {
      if (cover.src !== fallbackCover) cover.src = fallbackCover;
    }, options);

    document.addEventListener('pointerdown', (event) => {
      if (!event.composedPath().includes(this)) this.closeMenu();
    }, options);
    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!menu.hidden) this.closeMenu(true);
      else this.expand(false);
    }, options);
    window.addEventListener('resize', () => this.closeMenu(), options);
    menuBack.addEventListener('click', () => this.openMenu(this.menuView === 'lists' ? 'main' : 'lists'), options);
    menuClose.addEventListener('click', () => this.closeMenu(true), options);
    menu.addEventListener('keydown', (event) => this.moveMenuFocus(event), options);

    this.audio.addEventListener('play', () => this.updatePlayback(), options);
    this.audio.addEventListener('pause', () => {
      this.updatePlayback();
      this.save();
    }, options);
    this.audio.addEventListener('timeupdate', () => {
      this.updateProgress();
      if (Date.now() - this.lastSaved > 4000) this.save();
    }, options);
    this.audio.addEventListener('durationchange', () => this.updateProgress(), options);
    this.audio.addEventListener('seeked', () => this.save(), options);
    this.audio.addEventListener('ended', () => this.next(true), options);
    this.audio.addEventListener('error', () => {
      if (this.track && this.audio.error) this.notify(this.strings.failed);
    }, options);
    window.addEventListener('pagehide', () => this.save(), options);
  }

  private finishGesture(event: PointerEvent) {
    const gesture = this.gesture;
    if (gesture?.id !== event.pointerId) return;
    this.gesture = undefined;
    window.clearTimeout(this.pressTimer);
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    const swipe = event.type === 'pointerup' && Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy);
    if (gesture.longPress || swipe) this.suppressTouchUntil = performance.now() + 400;
    if (swipe && !gesture.longPress && !this.locked) {
      this.closeMenu();
      this.expand(dx < 0);
    }
  }

  private expand(value: boolean) {
    window.clearTimeout(this.leaveTimer);
    if (this.locked || this.expanded === value) return;
    this.toggleAttribute('expanded', value);
    this.save();
  }

  private toggleLock() {
    this.locked = !this.locked;
    this.view.lockMark.hidden = !this.locked;
    this.notify(this.locked ? this.strings.locked : this.strings.unlocked);
    this.save();
  }

  private notify(message: string) {
    this.hideNotice();
    this.view.notice.textContent = message;
    this.view.notice.hidden = false;
    this.noticeTimer = window.setTimeout(() => this.hideNotice(), 2300);
  }

  private hideNotice() {
    window.clearTimeout(this.noticeTimer);
    this.view.notice.hidden = true;
  }

  private async loadPlaylists() {
    this.save();
    this.manifestRequest?.abort();
    const request = new AbortController();
    this.manifestRequest = request;
    this.playlists = [];
    this.listIndex = 0;
    this.trackIndex = 0;
    this.resetAudio();
    this.closeMenu();
    this.hideNotice();
    this.status = 'loading';
    this.updateTrackLabels();
    this.updatePlayback();
    try {
      const url = new URL(this.getAttribute('src') || '/music/data.json', document.baseURI);
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { playlists } = parseManifest(await response.json());
      if (request.signal.aborted) return;

      this.manifestURL = new URL(response.url || url.href);
      this.playlists = playlists;
      this.status = 'ready';

      const saved = this.readState();
      this.listIndex = Math.max(0, playlists.findIndex((list) => list.id === saved.playlist));
      this.trackIndex = Math.max(0, this.tracks.findIndex((track) => track.id === saved.track));
      this.mode = saved.mode ?? 'sequential';
      this.locked = saved.locked === true;
      this.toggleAttribute('expanded', this.locked ? saved.expanded === true : this.matches(':hover') || !!this.root.activeElement?.matches(':focus-visible'));
      this.view.lockMark.hidden = !this.locked;
      if (this.track) {
        const resume = saved.playlist === playlists[this.listIndex]?.id && saved.track === this.track.id ? saved.time : 0;
        this.loadTrack(false, resume);
      } else {
        this.updateTrackLabels();
      }
    } catch {
      if (request.signal.aborted) return;
      this.status = 'error';
      this.updateTrackLabels();
      this.notify(this.strings.error);
    }
  }

  private resolve(value: string | undefined): string | undefined {
    if (!value) return;
    try {
      return new URL(value, this.manifestURL).href;
    } catch {
      return undefined;
    }
  }

  private resetAudio() {
    this.trackRequest?.abort();
    this.trackRequest = undefined;
    this.pendingResume = undefined;
    this.lyrics = [];
    if (this.audio.hasAttribute('src')) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    this.view.cover.src = fallbackCover;
  }

  private loadTrack(autoplay: boolean, resume = 0) {
    const track = this.track;
    if (!track) return;
    this.trackRequest?.abort();
    const request = new AbortController();
    this.trackRequest = request;
    this.audio.pause();
    this.pendingResume = resume;
    this.lyrics = [];
    this.hideNotice();
    const url = this.resolve(track.url);
    if (url) {
      this.audio.addEventListener('loadedmetadata', () => {
        if (resume > 0) {
          const duration = Number.isFinite(this.audio.duration) ? this.audio.duration : resume;
          this.audio.currentTime = Math.min(resume, duration);
        }
        this.pendingResume = undefined;
        this.updateProgress();
        this.save();
      }, { once: true, signal: request.signal });
      this.audio.src = url;
    } else {
      this.audio.removeAttribute('src');
      this.audio.load();
      this.notify(this.strings.failed);
    }
    this.view.cover.src = this.resolve(track.cover) ?? fallbackCover;
    this.updateTrackLabels();
    this.updatePlayback();
    const lyricURL = this.resolve(track.lrc);
    if (lyricURL) void this.loadLyrics(lyricURL, request.signal);
    this.save();
    this.dispatchEvent(new CustomEvent('zsplayer:trackchange', {
      detail: { track },
      bubbles: true,
      composed: true,
    }));
    if (autoplay && url && !request.signal.aborted) void this.play();
  }

  private async loadLyrics(url: string, signal: AbortSignal) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) return;
      const source = await response.text();
      if (signal.aborted) return;
      this.lyrics = parseLrc(source);
      this.updateProgress();
    } catch {
      // Audio can continue when lyrics are unavailable.
    }
  }

  async play(): Promise<void> {
    const request = this.trackRequest;
    if (!request || !this.audio.hasAttribute('src')) return;
    try {
      await this.audio.play();
    } catch (error) {
      if (!request.signal.aborted && !(error instanceof DOMException && error.name === 'AbortError')) {
        this.notify(this.strings.failed);
      }
    }
  }

  next(ended = false) {
    const count = this.tracks.length;
    if (!count) return;
    if (ended && this.mode === 'repeat') {
      this.audio.currentTime = 0;
      void this.play();
      return;
    }

    if (this.mode === 'shuffle' && count > 1) {
      const index = Math.floor(Math.random() * (count - 1));
      this.trackIndex = index < this.trackIndex ? index : index + 1;
    } else {
      this.trackIndex = (this.trackIndex + 1) % count;
    }
    this.loadTrack(true);
  }

  previous() {
    const count = this.tracks.length;
    if (!count) return;
    this.trackIndex = (this.trackIndex - 1 + count) % count;
    this.loadTrack(true);
  }

  private updateTrackLabels() {
    const { artist, disc, next, previous, seek, title, trackLabel } = this.view;
    const track = this.track;
    const strings = this.strings;
    title.textContent = this.status === 'ready' ? track?.title || strings.empty : strings[this.status];
    artist.textContent = track?.artist ? ` · ${track.artist}` : '';
    trackLabel.title = trackLabel.textContent ?? '';
    disc.title = hints[this.language];
    seek.setAttribute('aria-label', strings.seek);
    previous.setAttribute('aria-label', strings.previous);
    next.setAttribute('aria-label', strings.next);
    this.updateProgress();
    if (this.menuView !== undefined) this.openMenu(this.menuView);
  }

  private updatePlayback() {
    const playing = !this.audio.paused;
    const { disc, discControl } = this.view;
    const pressed = String(playing);
    if (disc.getAttribute('aria-pressed') !== pressed) discControl.innerHTML = svg(playing ? 'pause' : 'play');
    this.toggleAttribute('playing', playing);
    disc.setAttribute('aria-pressed', pressed);
    disc.setAttribute('aria-label', playing ? this.strings.pause : this.strings.play);
  }

  private updateProgress() {
    const { lyric, seek, time } = this.view;
    const hasMetadata = this.pendingResume === undefined && this.audio.readyState >= HTMLMediaElement.HAVE_METADATA;
    const current = hasMetadata ? this.audio.currentTime : 0;
    const duration = hasMetadata ? this.audio.duration : 0;
    const fraction = Number.isFinite(duration) && duration > 0 ? Math.min(1, current / duration) : 0;
    const value = String(Math.round(fraction * Number(seek.max)));
    if (seek.value !== value) seek.value = value;
    if (this.displayedProgress !== value) {
      seek.style.setProperty('--progress', `${fraction * 100}%`);
      this.displayedProgress = value;
    }
    const clock = `${formatTime(current)} / ${formatTime(duration)}`;
    if (time.textContent !== clock || !seek.hasAttribute('aria-valuetext')) {
      time.textContent = clock;
      seek.setAttribute('aria-valuetext', clock);
    }
    const line = lyricAt(this.lyrics, current);
    if (this.displayedLyric !== line) {
      lyric.title = line;
      if (line) {
        lyric.textContent = line;
        lyric.removeAttribute('aria-label');
      } else {
        lyric.innerHTML = svg('music');
      }
      this.displayedLyric = line;
    }
    if (!line && lyric.getAttribute('aria-label') !== this.strings.instrumental) {
      lyric.setAttribute('aria-label', this.strings.instrumental);
    }
  }

  private readState(): Partial<SavedState> {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (isRecord(value)) {
        return {
          playlist: typeof value.playlist === 'string' ? value.playlist : undefined,
          track: typeof value.track === 'string' ? value.track : undefined,
          mode: playbackModes.find((mode) => mode === value.mode),
          time: typeof value.time === 'number' && Number.isFinite(value.time) ? Math.max(0, value.time) : 0,
          locked: value.locked === true,
          expanded: value.expanded === true,
        };
      }
    } catch {
      // Storage may be disabled or contain invalid JSON.
    }
    return {};
  }

  private save() {
    const playlist = this.playlists[this.listIndex];
    const track = this.track;
    if (!playlist || !track || !this.trackRequest) return;
    const state: SavedState = {
      playlist: playlist.id,
      track: track.id,
      time: this.pendingResume ?? this.audio.currentTime,
      mode: this.mode,
      locked: this.locked,
      expanded: this.expanded,
    };
    this.lastSaved = Date.now();
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch {
      // Playback does not depend on storage.
    }
  }

  private openMenu(view: MenuView = 'main') {
    window.clearTimeout(this.leaveTimer);
    this.hideNotice();
    const { info, menu, menuBack, menuBody, menuClose, menuHeading } = this.view;
    const strings = this.strings;
    const list = typeof view === 'number' ? this.playlists[view] : undefined;
    if (typeof view === 'number' && !list) return;

    this.menuView = view;
    menuBack.hidden = view === 'main';
    menuBack.setAttribute('aria-label', strings.back);
    menuClose.setAttribute('aria-label', strings.closeMenu);
    menuHeading.textContent = view === 'main' ? strings.modes : list?.title || strings.lists;
    menuHeading.title = menuHeading.textContent;
    menuBody.replaceChildren();

    if (view === 'main') {
      this.renderMenuMain();
    } else if (view === 'lists') {
      this.playlists.forEach((playlist, index) => {
        const button = menuButton(() => this.openMenu(index), this.listIndex === index);
        button.innerHTML = svg('playlists');
        button.append(menuText('menu-label', playlist.title), menuText('menu-detail', String(playlist.tracks.length)));
        button.insertAdjacentHTML('beforeend', svg('forward'));
        button.title = playlist.title;
        menuBody.append(button);
      });
    } else if (list) {
      list.tracks.forEach((track, index) => {
        const selected = this.listIndex === view && this.trackIndex === index;
        const button = menuButton(() => {
          this.closeMenu(true);
          this.listIndex = view;
          this.trackIndex = index;
          this.loadTrack(true);
        }, selected);
        const text = menuText('menu-label menu-track', '');
        text.append(menuText('menu-song', track.title));
        if (track.artist) text.append(menuText('menu-artist', ` · ${track.artist}`));
        button.title = text.textContent;
        button.append(menuText('track-number', String(index + 1).padStart(2, '0')), text);
        if (selected) button.insertAdjacentHTML('beforeend', svg('check'));
        menuBody.append(button);
      });
    }

    menu.hidden = false;
    info.setAttribute('aria-expanded', 'true');
    this.positionMenu();
    menuBody.scrollTop = 0;
    const active = menuBody.querySelector<HTMLButtonElement>('button[aria-checked="true"]') ?? menuBody.querySelector('button');
    if (active) {
      active.focus({ preventScroll: true });
      if (active.offsetTop + active.offsetHeight > menuBody.clientHeight) {
        menuBody.scrollTop = active.offsetTop - (menuBody.clientHeight - active.offsetHeight) / 2;
      }
    }
  }

  private positionMenu() {
    const { menu } = this.view;
    const anchor = this.getBoundingClientRect();
    const below = window.innerHeight - anchor.bottom;
    const margin = 8;
    const gap = 12;
    menu.toggleAttribute('data-below', below > anchor.top);
    menu.style.maxHeight = `${Math.min(400, Math.max(anchor.top, below) - margin - gap)}px`;
    const rightEdge = Math.min(window.innerWidth - margin, Math.max(anchor.right, menu.offsetWidth + margin));
    menu.style.right = `${anchor.right - rightEdge}px`;
  }

  private renderMenuMain() {
    const { menuBody } = this.view;
    const strings = this.strings;
    const modes = document.createElement('div');
    modes.className = 'modes';
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', strings.modes);
    for (const mode of playbackModes) {
      const button = menuButton(() => {
        this.mode = mode;
        this.save();
        for (const item of modes.children) item.setAttribute('aria-checked', String(item === button));
      }, this.mode === mode);
      button.innerHTML = svg(mode);
      button.title = strings[mode];
      button.append(menuText('mode-label', strings[mode]));
      modes.append(button);
    }
    menuBody.append(modes);

    const lists = menuButton(() => this.openMenu('lists'));
    const current = this.playlists[this.listIndex];
    lists.innerHTML = svg('playlists');
    lists.append(menuText('menu-label', strings.lists));
    if (current) {
      lists.title = current.title;
      lists.append(menuText('menu-detail', current.title));
      lists.insertAdjacentHTML('beforeend', svg('forward'));
    } else {
      lists.disabled = true;
      lists.append(menuText('menu-detail', this.status === 'ready' ? strings.empty : strings[this.status]));
    }
    menuBody.append(lists);

    const source = this.resolve(this.track?.source);
    if (source && /^https?:/i.test(source)) {
      const link = document.createElement('a');
      link.className = 'credit';
      link.href = source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('role', 'menuitem');
      link.title = this.track?.credit || this.track?.artist || new URL(source).hostname;
      link.append(menuText('credit-label', link.title));
      link.insertAdjacentHTML('beforeend', svg('external'));
      menuBody.append(link);
    }
  }

  private moveMenuFocus(event: KeyboardEvent) {
    const { key } = event;
    const forward = key === 'ArrowDown' || key === 'ArrowRight';
    if (!forward && key !== 'ArrowUp' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return;
    const items = [...this.view.menu.querySelectorAll<HTMLElement>('button:not([hidden], :disabled), a[href]')];
    const current = items.findIndex((item) => item === this.root.activeElement);
    const index = key === 'Home' ? 0 : key === 'End' ? items.length - 1
      : (current + (forward ? 1 : -1) + items.length) % items.length;
    items[index]?.focus();
    event.preventDefault();
  }

  private closeMenu(restoreFocus = false) {
    if (this.menuView === undefined) return;
    const hadFocus = this.view.menu.contains(this.root.activeElement);
    this.menuView = undefined;
    this.view.menu.hidden = true;
    this.view.info.setAttribute('aria-expanded', 'false');
    this.view.menuBody.replaceChildren();
    if (restoreFocus && hadFocus) this.view.disc.focus({ preventScroll: true });
    if (!this.matches(':hover') && !this.root.activeElement?.matches(':focus-visible')) this.expand(false);
  }
}

if (!customElements.get('zs-player')) customElements.define('zs-player', ZsPlayer);
