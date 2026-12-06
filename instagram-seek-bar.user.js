// ==UserScript==
// @name         Instagram Video Seek Bar
// @namespace    local.instagram.seekbar
// @version      1.3.0
// @description  Play, pause, or drag to seek on Instagram videos. Focus the bar and use the arrow keys to skip five seconds.
// @homepageURL  https://github.com/cpiresv/instagram-video-seek-bar
// @supportURL   https://github.com/cpiresv/instagram-video-seek-bar/issues
// @match        https://www.instagram.com/*
// @match        https://instagram.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  const bars = new Map();
  const sizes = new ResizeObserver(entries => entries.forEach(({ target }) => placeBar(target)));
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    .ig-video-seek {
      position: absolute; z-index: 10; transform: translateY(-100%);
      display: flex; align-items: center; gap: 10px; box-sizing: border-box;
      padding: 0 12px 0 4px; border-radius: 999px; direction: ltr; pointer-events: auto;
      color: white; color-scheme: dark; background-color: rgb(24 28 34 / 86%);
      background-image: linear-gradient(to left, #10162333 4.5rem, transparent 7.5rem),
                        linear-gradient(165deg, #ffffff35, transparent 38%, #ffffff09 76%, #ffffff25);
      box-shadow: inset 0 1px 1px #ffffffbc, inset 1px 0 1px #ffffff55,
                  inset -1px -1px 1px #ffffff70, 0 2px 6px #0005;
    }
    @supports (backdrop-filter: blur(1px)) {
      .ig-video-seek {
        background-color: rgb(14 18 26 / 30%);
        backdrop-filter: blur(7px) saturate(155%) brightness(.62);
      }
    }
    .ig-video-seek button {
      appearance: none; display: grid; place-items: center; flex: 0 0 30px; height: 32px;
      padding: 0; border: 0; border-radius: 999px; color: inherit; background: transparent; cursor: pointer;
    }
    .ig-video-seek button:hover { background: #ffffff20; }
    .ig-video-seek button:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
    .ig-video-seek button::before {
      content: ''; box-sizing: border-box; width: 10px; height: 12px;
      border-left: 3px solid currentColor; border-right: 3px solid currentColor;
    }
    .ig-video-seek button[aria-label="Play video"]::before {
      width: 0; height: 0; margin-left: 2px;
      border: solid transparent; border-width: 6px 0 6px 10px; border-left-color: currentColor;
    }
    .ig-video-seek input {
      appearance: none; flex: 1; min-width: 0; height: 32px; margin: 0; padding: 0;
      border: 0; background: transparent; cursor: pointer; touch-action: none;
      --rail: linear-gradient(to right, #f8fbff var(--played), #ffffff48 var(--played));
      --thumb-fill: linear-gradient(160deg, #fff 2%, #f6faffd9 28%, #bad1dcad 64%, #fff 100%);
      --edge: inset 0 0 0 1px #fffd, inset 0 -2px 3px #8ca2b185, 0 1px 3px #0008;
    }
    .ig-video-seek input::-webkit-slider-runnable-track {
      height: 4px; border-radius: 10px; background: var(--rail);
    }
    .ig-video-seek input::-moz-range-track {
      height: 4px; border-radius: 10px; background: var(--rail);
    }
    .ig-video-seek input::-webkit-slider-thumb {
      appearance: none; width: 18px; height: 14px; margin-top: -5px;
      border-radius: 999px; background: var(--thumb-fill); box-shadow: var(--edge);
    }
    .ig-video-seek input::-moz-range-thumb {
      width: 18px; height: 14px; border: 0;
      border-radius: 999px; background: var(--thumb-fill); box-shadow: var(--edge);
    }
    .ig-video-seek input:active { --thumb-fill: linear-gradient(150deg, white, #d6e5f2 65%, white); }
    .ig-video-seek:has(input:focus-visible) { outline: 2px solid white; outline-offset: 2px; }
    .ig-video-seek input:focus-visible { outline: none; }
    .ig-video-seek span {
      color: white; font: 550 12px/1.2 system-ui,sans-serif; font-variant-numeric: tabular-nums;
      white-space: nowrap; text-shadow: 0 1px 2px #000a; pointer-events: none;
    }
    @media (hover: hover) {
      :not(:hover) > .ig-video-seek:not(:active):not(:has(:focus-visible)) {
        opacity: 0; pointer-events: none;
      }
    }
    @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
      .ig-video-seek { backdrop-filter: none; background: #262a30; }
    }
    @media (forced-colors: active) {
      .ig-video-seek { backdrop-filter: none; background: Canvas; border: 1px solid CanvasText; }
      .ig-video-seek input { --rail: linear-gradient(to right, Highlight var(--played), GrayText var(--played));
        --thumb-fill: ButtonText; --edge: none; forced-color-adjust: none; }
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  function clock(seconds) {
    const whole = Math.floor(seconds);
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }

  function placeBar(video) {
    const bar = bars.get(video);
    if (!bar || !video.parentElement) return;
    const rect = video.getBoundingClientRect();
    bar.root.style.display = rect.width && rect.height ? 'flex' : 'none';
    if (!rect.width || !rect.height) return;

    // Instagram's tap-to-pause layer can sit several wrappers above the video.
    let host = video.parentElement;
    for (let p = host; p && p !== document.body; p = p.parentElement) {
      const box = p.getBoundingClientRect();
      if (['left', 'top', 'right', 'bottom'].some(edge => Math.abs(box[edge] - rect[edge]) > 2)) break;
      if (p.querySelectorAll('video').length > 1) break;
      if (getComputedStyle(p).position !== 'static') host = p;
    }

    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    if (bar.root.parentElement !== host) host.append(bar.root);
    const box = host.getBoundingClientRect();
    bar.root.style.left = (rect.left - box.left - host.clientLeft + host.scrollLeft + 8) + 'px';
    bar.root.style.top = (rect.bottom - box.top - host.clientTop + host.scrollTop - 6) + 'px';
    // Leave room for Instagram's sound button in the lower right.
    bar.root.style.width = Math.max(0, rect.width - 56) + 'px';
  }

  function makeBar(video) {
    const root = document.createElement('div');
    root.className = 'ig-video-seek';
    const playback = document.createElement('button');
    playback.type = 'button';
    playback.addEventListener('click', () => {
      if (video.paused || video.ended) {
        video.play().catch(error => {
          if (error.name !== 'AbortError') console.warn('Instagram Video Seek Bar could not play this video.', error);
        });
      } else {
        video.pause();
      }
    });
    for (const type of ['keydown', 'keyup']) {
      playback.addEventListener(type, event => {
        if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
      });
    }
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.step = 'any';
    slider.setAttribute('aria-label', 'Video seek bar');
    slider.title = 'Seek video (← / → skip 5 seconds)';
    const label = document.createElement('span');
    label.setAttribute('aria-hidden', 'true');
    root.append(playback, slider, label);

    slider.addEventListener('input', () => {
      video.currentTime = slider.valueAsNumber;
      sync(video);
    });
    slider.addEventListener('keydown', event => {
      const jumps = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 };
      let target;
      if (Object.hasOwn(jumps, event.key)) target = video.currentTime + jumps[event.key];
      else if (event.key === 'Home') target = 0;
      else if (event.key === 'End') target = video.duration;
      else return;
      event.preventDefault();
      event.stopPropagation();
      video.currentTime = Math.max(0, Math.min(target, video.duration));
      sync(video);
    });
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick']) {
      root.addEventListener(type, event => event.stopPropagation());
    }
    return { root, playback, slider, label };
  }

  function removeBar(video) {
    sizes.unobserve(video);
    bars.get(video)?.root.remove();
    bars.delete(video);
  }

  function sync(video) {
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      if (bars.has(video)) removeBar(video);
      return;
    }
    let bar = bars.get(video);
    if (!bar) {
      bar = makeBar(video);
      bars.set(video, bar);
      sizes.observe(video);
      placeBar(video);
    }
    const action = video.paused || video.ended ? 'Play video' : 'Pause video';
    if (bar.playback.ariaLabel !== action) {
      bar.playback.ariaLabel = action;
      bar.playback.title = action;
    }
    bar.slider.max = String(video.duration);
    if (!bar.slider.matches(':active')) bar.slider.valueAsNumber = video.currentTime;
    bar.slider.style.setProperty('--played', (100 * bar.slider.valueAsNumber / video.duration) + '%');
    const label = clock(video.currentTime) + ' / ' + clock(video.duration);
    if (bar.label.textContent !== label) {
      bar.label.textContent = label;
      bar.slider.setAttribute('aria-valuetext', label);
    }
  }

  for (const type of ['loadedmetadata', 'durationchange', 'timeupdate', 'emptied', 'play', 'pause', 'ended']) {
    document.addEventListener(type, event => {
      if (event.target instanceof HTMLVideoElement) sync(event.target);
    }, true);
  }

  // React can remove a player, move a loaded video, or replace its controls.
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches('video')) sync(node);
        else node.querySelectorAll('video').forEach(sync);
      }
    }
    for (const [video, bar] of bars) {
      if (!video.isConnected) removeBar(video);
      else if (!bar.root.parentElement?.contains(video)) placeBar(video);
    }
  }).observe(document, { childList: true, subtree: true });

  document.querySelectorAll('video').forEach(sync);
})();
