import './zs-player.js';
import { setupLanguage } from './language.js';

const player = document.querySelector('zs-player');
const theme = document.querySelector<HTMLButtonElement>('#theme');
const language = document.querySelector<HTMLSelectElement>('#language');

if (player && theme && language) {
  theme.addEventListener('click', () => {
    const dark = document.body.classList.toggle('dark');
    player.setAttribute('theme', dark ? 'dark' : 'light');
  });
  setupLanguage(player, language, theme);
}
