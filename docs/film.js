'use strict';
// Big play button on the Clean AI film. Without this script the normal video controls still work.
(() => {
  const box = document.querySelector('.film');
  if (!box) return;
  const video = box.querySelector('video');
  const button = box.querySelector('.film-play');
  video.controls = false;
  button.hidden = false;
  button.addEventListener('click', () => {
    video.controls = true;
    button.hidden = true;
    video.focus();
    video.play().catch(() => {});
  });
})();
