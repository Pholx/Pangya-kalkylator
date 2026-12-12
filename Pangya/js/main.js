/**
 * PangyaXlab Shot Calculator - Application Bootstrap & Service Worker Registration
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    if (window.PANGYA_UI && typeof window.PANGYA_UI.init === 'function') {
      window.PANGYA_UI.init();
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignore registration failures on unsupported origins (e.g. file://)
      });
    }
  });
})();
