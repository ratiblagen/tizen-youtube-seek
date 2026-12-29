(function () {
  'use strict';

  var STEP = 5; // seconds per press
  var REPEAT_MS = 250; // seek interval while the key is held
  var LEFT = 37;
  var RIGHT = 39;

  if (window.__tizenYoutubeSeek) return;
  window.__tizenYoutubeSeek = true;

  var held = {};
  var lastSeekAt = 0;
  var lastTarget = 0;

  function focusedElement() {
    // Focus classes can sit on a whole chain of ancestors; the last match is the innermost.
    var all = document.querySelectorAll('.zylon-focus');
    return all.length ? all[all.length - 1] : null;
  }

  function isVisible(el) {
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    }
    return true;
  }

  // True when left/right should move between on-screen buttons, not seek.
  function isNavigating() {
    var el = focusedElement();
    if (!el || !isVisible(el)) return false;
    if (el.closest('ytlr-progress-bar, [idomkey="slider"]')) return false;
    var r = el.getBoundingClientRect();
    return r.width * r.height < window.innerWidth * window.innerHeight * 0.8;
  }

  function activeVideo() {
    if (location.hash.indexOf('/watch') === -1) return null;
    if (document.querySelector('.html5-video-player.ad-showing')) return null;
    var v = document.querySelector('video');
    return v && isFinite(v.duration) && v.duration > 0 ? v : null;
  }

  function seek(video, delta) {
    var now = Date.now();
    var base = now - lastSeekAt < 1000 ? lastTarget : video.currentTime;
    lastTarget = Math.max(0, Math.min(video.duration - 0.5, base + delta));
    lastSeekAt = now;
    var player = document.querySelector('.html5-video-player');
    if (player && typeof player.seekTo === 'function') player.seekTo(lastTarget, true);
    else video.currentTime = lastTarget;
  }

  function swallow(evt) {
    evt.preventDefault();
    evt.stopImmediatePropagation();
  }

  window.addEventListener('keydown', function (evt) {
    var key = evt.keyCode;
    if (key !== LEFT && key !== RIGHT) return;
    var repeat = held[key];
    if (!repeat) {
      if (isNavigating() || !activeVideo()) return;
      held[key] = true;
    }
    swallow(evt);
    if (repeat && Date.now() - lastSeekAt < REPEAT_MS) return;
    var video = activeVideo();
    if (video) seek(video, key === RIGHT ? STEP : -STEP);
  }, true);

  window.addEventListener('keyup', function (evt) {
    if (!held[evt.keyCode]) return;
    held[evt.keyCode] = false;
    swallow(evt);
  }, true);
})();
