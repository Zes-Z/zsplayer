import { isLanguage, type Language } from './strings.js';

const messages = {
  zh: {
    eyebrow: 'A small space for sound',
    heading1: '把音乐，',
    heading2: '留在角落。',
    intro: '圆盘轻轻转动。靠近时，歌名与歌词向左舒展。一个给博客留白的小播放器。',
    guide1Title: '01 / 播放与展开',
    guide1: '点击右下圆盘播放或暂停。鼠标悬停展开信息，离开后收起。',
    guide2Title: '02 / 固定你喜欢的样子',
    guide2: '右键圆盘锁定当前样式，再次右键解锁。手机可长按圆盘，左右滑动展开或收起。',
    guide3Title: '03 / 歌单与更多',
    guide3: '右键信息区打开歌单和播放模式菜单。手机长按信息区。',
    credits: '示例音乐与许可',
    creditsLink: '资源与署名',
    caption: '演示字幕用于检验 LRC 同步，非原曲歌词。',
    theme: '切换深浅色',
    language: '切换语言',
  },
  en: {
    eyebrow: 'A small space for sound',
    heading1: 'Let music',
    heading2: 'find its corner.',
    intro: 'A record turns softly. Hover to reveal the song and lyrics. A small player for the quiet spaces of your blog.',
    guide1Title: '01 / Play and expand',
    guide1: 'Click the record to play or pause. Hover to reveal the information.',
    guide2Title: '02 / Make it yours',
    guide2: 'Right-click the record to lock or unlock its appearance. On mobile, long-press and swipe to expand or collapse.',
    guide3Title: '03 / Playlists and more',
    guide3: 'Right-click the information area for playlists and playback modes. On mobile, long-press it.',
    credits: 'Sample music and licenses',
    creditsLink: 'Sources and credits',
    caption: 'Demo captions test LRC sync and are not original lyrics.',
    theme: 'Toggle theme',
    language: 'Select language',
  },
  ja: {
    eyebrow: '音のための小さな場所',
    heading1: '音楽を、',
    heading2: '片隅に。',
    intro: 'レコードが静かに回ります。近づくと曲名と歌詞が広がる、ブログのための小さなプレイヤー。',
    guide1Title: '01 / 再生と展開',
    guide1: '右下のレコードをクリックして再生・一時停止。マウスを重ねると情報が開きます。',
    guide2Title: '02 / 表示を固定',
    guide2: 'レコードを右クリックして表示を固定・解除。スマートフォンでは長押し、左右スワイプで開閉します。',
    guide3Title: '03 / プレイリスト',
    guide3: '情報欄を右クリックするとプレイリストと再生モードを選べます。スマートフォンでは長押し。',
    credits: 'サンプル音楽とライセンス',
    creditsLink: '出典とクレジット',
    caption: 'デモ字幕は LRC 同期の確認用で、原曲の歌詞ではありません。',
    theme: 'テーマを切り替え',
    language: '言語を選択',
  },
  fr: {
    eyebrow: 'Un petit espace pour la musique',
    heading1: 'La musique,',
    heading2: 'dans un coin.',
    intro: 'Le disque tourne doucement. Au survol, le titre et les paroles apparaissent. Un petit lecteur pour votre blog.',
    guide1Title: '01 / Lire et déployer',
    guide1: 'Cliquez sur le disque pour lire ou mettre en pause. Survolez-le pour afficher les informations.',
    guide2Title: '02 / Garder votre affichage',
    guide2: 'Faites un clic droit sur le disque pour verrouiller son affichage. Sur mobile, maintenez et balayez pour le déployer.',
    guide3Title: '03 / Playlists et options',
    guide3: 'Faites un clic droit sur les informations pour accéder aux playlists et aux modes de lecture. Sur mobile, maintenez le doigt.',
    credits: 'Musiques et licences',
    creditsLink: 'Sources et crédits',
    caption: 'Les sous-titres de démonstration servent à tester la synchronisation LRC.',
    theme: 'Changer de thème',
    language: 'Choisir la langue',
  }
};

type MessageKey = keyof typeof messages.zh;

export function setupLanguage(player: HTMLElement, select: HTMLSelectElement, theme: HTMLButtonElement) {
  const translations = [...document.querySelectorAll<HTMLElement>('[data-i18n]')].flatMap((node) => {
    const key = node.dataset.i18n;
    return key && Object.hasOwn(messages.zh, key) ? [{ node, key: key as MessageKey }] : [];
  });
  const blocks = [...document.querySelectorAll<HTMLElement>('[data-i18n="intro"], h1, .guide strong, .guide p, footer')];

  function translate(lang: Language) {
    document.documentElement.lang = lang;
    for (const { node, key } of translations) node.textContent = messages[lang][key];
  }

  function apply(lang: Language) {
    translate(lang);
    theme.textContent = messages[lang].theme;
    select.setAttribute('aria-label', messages[lang].language);
    select.value = lang;
    player.setAttribute('lang', lang);
  }

  let selected: Language = 'zh';
  try {
    const saved = localStorage.getItem('zsplayer:language');
    if (isLanguage(saved)) selected = saved;
  } catch {
    // The demo also works when storage is unavailable.
  }
  apply(selected);

  function equalize() {
    const heights = blocks.map(() => 0);
    for (const node of blocks) node.style.minHeight = '';
    for (const lang of Object.keys(messages)) {
      if (!isLanguage(lang)) continue;
      translate(lang);
      blocks.forEach((node, index) => {
        heights[index] = Math.max(heights[index] ?? 0, node.getBoundingClientRect().height);
      });
    }
    blocks.forEach((node, index) => {
      node.style.minHeight = `${Math.ceil(heights[index] ?? 0)}px`;
    });
    translate(selected);
  }

  let frame: number | undefined;
  function scheduleEqualize() {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      equalize();
    });
  }

  scheduleEqualize();
  window.addEventListener('resize', scheduleEqualize);
  void document.fonts.ready.then(scheduleEqualize);
  select.addEventListener('change', () => {
    if (!isLanguage(select.value)) return;
    selected = select.value;
    apply(selected);
    try {
      localStorage.setItem('zsplayer:language', selected);
    } catch {
      // Language switching remains available for the current page.
    }
  });
}
