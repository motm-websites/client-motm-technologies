/*
 * Contact form popup.
 * CTA buttons that link to contact.html open the real contact.html form in a modal instead of navigating.
 * The modal loads contact.html?modal=1 in an iframe, so the form, validation, API/CRM call and messages
 * are exactly the contact page's own code (no second copy of the form).
 * Without JS, or with ctrl/cmd/middle-click, the links still go to contact.html as before.
 */
(function () {
  'use strict';
  if (window.__gtContactModal) return; // guard against double inclusion
  window.__gtContactModal = true;

  // CTA = link to contact.html (any #section) outside the header/footer menus, styled as a button/CTA
  var CTA_CLASS = /(^|\s)(btn|fz-cta|fq-link)(\s|$)/;
  function isCta(a) {
    if (!a || a.closest('#nav, #footer')) return false;
    // every "book a call" link opens the popup, plain text links and contact.html's own "#book-call" included
    var u = new URL(a.href, location.href);
    if (u.hash === '#book-call' && /(^|\/)contact(\.html)?$/.test(u.pathname)) return true;
    if (!/(^|\/)contact\.html(#.*)?$/.test(a.getAttribute('href') || '')) return false;
    return CTA_CLASS.test(a.className || '') || !!a.closest('.fq-help');
  }

  var css =
    '.gt-cm{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:24px}' +
    '.gt-cm[hidden]{display:none}' +
    '.gt-cm-backdrop{position:absolute;inset:0;background:rgba(17,17,17,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}' +
    '.gt-cm-panel{position:relative;width:100%;max-width:760px;max-height:calc(100vh - 48px);max-height:calc(100dvh - 48px);overflow-y:auto;-webkit-overflow-scrolling:touch;' +
      'background:#fff;border-radius:18px;box-shadow:0 30px 80px -20px rgba(17,17,17,.45);overscroll-behavior:contain}' +
    '.gt-cm-panel::before{content:"";position:sticky;top:0;display:block;height:4px;background:var(--brand-accent,#cd3e2d);z-index:1}' +
    '.gt-cm-close{position:sticky;top:12px;float:right;margin:8px 12px -52px 0;z-index:2;width:40px;height:40px;border-radius:50%;border:1px solid rgba(17,17,17,.1);' +
      'background:#fff;color:#111;display:grid;place-items:center;cursor:pointer;transition:background .2s,color .2s}' +
    '.gt-cm-close:hover{background:var(--brand-accent,#cd3e2d);color:#fff;border-color:transparent}' +
    '.gt-cm-close:focus-visible{outline:2px solid var(--brand-accent,#cd3e2d);outline-offset:2px}' +
    '.gt-cm-close svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}' +
    '.gt-cm-frame{display:block;width:100%;height:640px;border:0;padding:clamp(1.25rem,4vw,2.25rem);box-sizing:border-box;background:#fff}' +
    '.gt-cm-load{position:absolute;left:0;right:0;top:45%;text-align:center;color:#7a7a7a;font-size:.95rem}' +
    '.gt-cm.is-ready .gt-cm-load{display:none}' +
    '.gt-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '@media (max-width:640px){.gt-cm{padding:0;align-items:stretch}' +
      '.gt-cm-panel{max-width:none;max-height:none;height:100%;border-radius:0}' +
      '.gt-cm-frame{padding:3.25rem 1rem 1.5rem}}';

  var modal, panel, frame, closeBtn, lastFocus, frameSrc;

  function build() {
    var style = document.createElement('style');
    style.id = 'gt-contact-modal-css';
    style.textContent = css;
    document.head.appendChild(style);

    modal = document.createElement('div');
    modal.className = 'gt-cm';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'gt-cm-title');
    modal.innerHTML =
      '<div class="gt-cm-backdrop" data-gt-close></div>' +
      '<span tabindex="0" data-gt-trap></span>' +
      '<div class="gt-cm-panel">' +
        '<h2 class="gt-sr" id="gt-cm-title">Contact form</h2>' +
        '<button type="button" class="gt-cm-close" aria-label="Close contact form" data-gt-close>' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
        '<p class="gt-cm-load" role="status">Loading form…</p>' +
        '<iframe class="gt-cm-frame" title="Contact form"></iframe>' +
      '</div>' +
      '<span tabindex="0" data-gt-trap></span>';
    document.body.appendChild(modal);
    panel = modal.querySelector('.gt-cm-panel');
    frame = modal.querySelector('iframe');
    closeBtn = modal.querySelector('.gt-cm-close');

    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-gt-close]')) close();
    });
    // keep keyboard focus inside the dialog
    modal.querySelectorAll('[data-gt-trap]').forEach(function (t) {
      t.addEventListener('focus', function () { closeBtn.focus(); });
    });
    frame.addEventListener('load', function () { modal.classList.add('is-ready'); });
  }

  function open(link) {
    if (!modal) build();
    // resolve contact.html relative to the link, so subfolder pages work too
    var url = new URL(link.href, location.href);
    url.hash = '';
    url.searchParams.set('modal', '1');
    if (frameSrc !== url.href) { // reuse the loaded form on later opens
      modal.classList.remove('is-ready');
      frame.src = frameSrc = url.href;
    }
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    panel.scrollTop = 0;
    closeBtn.focus();
  }

  function close() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!isCta(a)) return;
    e.preventDefault();
    open(a);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });

  // messages from contact.html?modal=1: its content height, and Escape pressed inside the form
  window.addEventListener('message', function (e) {
    if (!frame || e.source !== frame.contentWindow || !e.data || !e.data.gtContactModal) return;
    if (e.data.gtContactModal === 'height' && e.data.h > 0) {
      var pad = parseFloat(getComputedStyle(frame).paddingTop) + parseFloat(getComputedStyle(frame).paddingBottom);
      frame.style.height = Math.ceil(e.data.h + pad) + 'px';
      modal.classList.add('is-ready');
    } else if (e.data.gtContactModal === 'close') {
      close();
    }
  });
})();
