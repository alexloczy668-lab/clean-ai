'use strict';
// The Clean AI film starts by itself when it is on screen and plays in a loop.
// Browsers block sound until the visitor clicks. Then it plays silent and shows a "Turn on sound" button.
(() => {
  const box = document.querySelector('.film');
  if (!box) return;
  const video = box.querySelector('video');
  const button = box.querySelector('.film-play');
  let stoppedByUs = true; // false after the visitor presses pause: then it stays paused
  let visible = false;
  const show = () => { button.hidden = !video.muted; };

  const start = async () => {
    try { await video.play(); } catch (e) {
      if (e.name !== 'NotAllowedError' || !visible) return;
      video.muted = true;
      show();
      await video.play().catch(() => {});
    }
  };
  video.addEventListener('volumechange', show);
  video.addEventListener('pause', () => { if (visible) stoppedByUs = false; });
  video.addEventListener('play', () => { stoppedByUs = true; });
  button.addEventListener('click', () => {
    video.muted = false;
    if (!video.volume) video.volume = 1;
    video.currentTime = 0;
    video.play().catch(() => {});
  });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!visible) video.pause();
    else if (stoppedByUs) start();
  }, { threshold: 0.35 }).observe(box);
})();
