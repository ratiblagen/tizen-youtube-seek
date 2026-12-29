(function () {
  'use strict';

  var STEP = 5; // seconds per press
  var HOLD_MS = 400; // holding longer than this hands the key to YouTube's own scrubbing
  var NATIVE_MS = 6000; // how long YouTube keeps the arrows after the last key press
  var HOME_AFTER_MS = 5 * 1000; // away longer than this: reopen on the home page
  var ENTER = 13;
  var LEFT = 37;
  var UP = 38;
  var RIGHT = 39;
  var DOWN = 40;
  var BACK = 10009;

  if (window.__tizenYoutubeSeek) return;
  window.__tizenYoutubeSeek = true;

  var held = {}; // key -> time of the press we took over
  var nativeUntil = 0;
  var scrubbing = false;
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

  function onProgressBar(el) {
    return !!el.closest('ytlr-progress-bar, [idomkey="slider"]');
  }

  function useNative() {
    nativeUntil = Date.now() + NATIVE_MS;
  }

  // The user opened the progress bar, so arrows scrub with YouTube's previews.
  function isNativeScrub(video) {
    if (!nativeUntil) return false;
    var el = focusedElement();
    if (el && onProgressBar(el) && isVisible(el) && (video.paused || Date.now() < nativeUntil)) return true;
    nativeUntil = 0;
    scrubbing = false;
    return false;
  }

  // True when left/right should move between on-screen buttons, not seek.
  function isNavigating() {
    var el = focusedElement();
    if (!el || !isVisible(el)) return false;
    if (onProgressBar(el)) return false;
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
    if (key === UP || key === DOWN) return useNative();
    if (key === ENTER) {
      // OK confirms a scrub; otherwise it opens the controls.
      if (scrubbing) nativeUntil = 0;
      else useNative();
      scrubbing = false;
      return;
    }
    if (key === BACK) {
      nativeUntil = 0;
      scrubbing = false;
      return;
    }
    if (key !== LEFT && key !== RIGHT) return;

    if (held[key]) {
      if (Date.now() - held[key] < HOLD_MS) return swallow(evt);
      held[key] = 0;
      scrubbing = true;
      useNative();
      return;
    }

    var video = activeVideo();
    if (!video || isNavigating()) return;
    if (scrubbing && evt.repeat) return useNative();
    if (isNativeScrub(video)) {
      scrubbing = true;
      return useNative();
    }
    held[key] = Date.now();
    swallow(evt);
    seek(video, key === RIGHT ? STEP : -STEP);
  }, true);

  window.addEventListener('keyup', function (evt) {
    if (!held[evt.keyCode]) return;
    held[evt.keyCode] = 0;
    swallow(evt);
  }, true);

  // The app stays in memory when closed, so reopening it resumes the last video.
  // After a long break, go to the home page instead.
  // Temporary test log, kept across reloads.
  function log(text) {
    try {
      var list = JSON.parse(localStorage.getItem('__seekLog') || '[]');
      list.push(new Date().toTimeString().slice(0, 8) + ' ' + text + ' ' + location.hash.slice(0, 14));
      localStorage.setItem('__seekLog', JSON.stringify(list.slice(-10)));
    } catch (e) {}
  }

  function showLog() {
    if (!document.body) return;
    var box = document.getElementById('__seekLog');
    if (!box) {
      box = document.createElement('div');
      box.id = '__seekLog';
      box.style.cssText = 'position:fixed;top:0;right:0;z-index:99999;padding:8px;background:#000;color:#0f0;font:20px monospace;white-space:pre';
      document.body.appendChild(box);
    }
    box.textContent = 'test 1.3.1\n' + JSON.parse(localStorage.getItem('__seekLog') || '[]').join('\n');
  }

  function onWatchPage() {
    return location.hash.indexOf('/watch') !== -1;
  }

  function reloadHome() {
    log('reload');
    location.href = 'https://www.youtube.com/tv';
  }

  function goHome() {
    var sent = false;
    try {
      for (var key in window._yttv) {
        var item = window._yttv[key];
        if (item && item.instance && item.instance.resolveCommand) {
          item.instance.resolveCommand({ browseEndpoint: { browseId: 'FEtopics' } });
          sent = true;
          log('home sent');
          break;
        }
      }
    } catch (e) {
      log('home error ' + e);
      sent = false;
    }
    if (!sent) return reloadHome();
    setTimeout(function () {
      if (onWatchPage()) reloadHome();
    }, 1500);
  }

  if (window.top === window) {
    log('load');
    setTimeout(function () { log('load+4s'); }, 4000);
    var lastTick = Date.now();
    setInterval(function () {
      var gap = Date.now() - lastTick;
      lastTick = Date.now();
      if (gap > 4000) log('gap ' + Math.round(gap / 1000) + 's');
      showLog();
    }, 1000);
    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        hiddenAt = Date.now();
        log('hidden');
      } else if (hiddenAt) {
        var away = Date.now() - hiddenAt;
        hiddenAt = 0;
        log('visible ' + Math.round(away / 1000) + 's');
        if (away >= HOME_AFTER_MS) goHome();
      }
    });
    if (onWatchPage()) reloadHome();
  }
})();
