/*
 * Floating "Let's Talk Growth" button (bottom-right, every main page). Replaces the old floating "Book a Call" button.
 * Clicking it opens a small menu: Book a Call (Google Calendar), Talk to an Expert (contact form popup from
 * assets/contact-modal.js) and Chat on WhatsApp.
 */
(function () {
  'use strict';
  if (window.__gtGrowthCta) return; // guard against double inclusion
  if (/[?&]modal=1(&|$)/.test(location.search)) return; // not inside the contact form popup's iframe
  window.__gtGrowthCta = true;

  var CALENDAR = 'https://calendar.google.com/calendar/u/0/appointments/schedules/AcZssZ1Fq49IiWrB2ZS85tokKUW_Oi3rFPPiUUDj_5A52HiZXbANmo6XOVlvIPh_cxtjQOrwFFqvKHX3';
  var WHATSAPP = 'https://wa.me/918885831688';
  // resolve site files from this script's own URL, so subfolder pages work too
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var CONTACT = new URL('../contact.html#book-call', here).href; // contact-modal.js turns this link into the popup
  var MODAL_JS = new URL('contact-modal.js', here).href;

  var css =
    '.gt-gc{position:fixed;right:24px;bottom:calc(24px + env(safe-area-inset-bottom,0px));z-index:990;will-change:transform;transition:opacity .2s ease,visibility .2s}' +
    '.gt-gc.is-hidden{opacity:0;visibility:hidden;pointer-events:none}' +
    '.gt-gc-btn{display:inline-flex;align-items:center;gap:.6rem;padding:.5rem 1.15rem .5rem .5rem;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:#111;color:#fff;cursor:pointer;' +
      'font-family:var(--font-display,"Space Grotesk",sans-serif);font-size:.92rem;font-weight:600;letter-spacing:.01em;line-height:1;' +
      'box-shadow:0 18px 40px -16px rgba(17,17,17,0.55);transition:background .25s ease,box-shadow .25s ease}' +
    '.gt-gc-btn:hover,.gt-gc-btn:focus-visible,.gt-gc.is-open .gt-gc-btn{background:var(--brand-accent,#cd3e2d);box-shadow:0 20px 44px -14px rgba(205,62,45,0.65)}' +
    '.gt-gc-btn:focus-visible{outline:2px solid #fff;outline-offset:-5px}' +
    '.gt-gc-ico{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;background:var(--brand-accent,#cd3e2d);transition:background .25s ease,transform .25s ease}' +
    '.gt-gc-btn:hover .gt-gc-ico,.gt-gc-btn:focus-visible .gt-gc-ico,.gt-gc.is-open .gt-gc-btn .gt-gc-ico{background:rgba(255,255,255,0.2);transform:rotate(-8deg) scale(1.06)}' +
    '.gt-gc svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.gt-gc-menu{position:absolute;right:0;bottom:calc(100% + 12px);width:320px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:.5rem;background:#fff;color:#111;' +
      'border:1px solid var(--brand-border,#e2e2e2);border-radius:16px;box-shadow:0 30px 70px -24px rgba(17,17,17,0.45);font-family:var(--font-body,"Inter",sans-serif);' +
      'opacity:0;visibility:hidden;transform:translateY(8px);transform-origin:bottom right;transition:opacity .2s ease,transform .2s ease,visibility .2s}' +
    '.gt-gc.is-open .gt-gc-menu{opacity:1;visibility:visible;transform:none}' +
    '.gt-gc-head{padding:.7rem .75rem .55rem;border-bottom:1px solid var(--brand-border,#e2e2e2);margin-bottom:.35rem}' +
    '.gt-gc-head strong{display:block;font-family:var(--font-display,"Space Grotesk",sans-serif);font-size:1rem}' +
    '.gt-gc-head span{display:block;margin-top:.2rem;font-size:.82rem;color:var(--brand-text-secondary,#555)}' +
    '.gt-gc-opt{display:flex;align-items:center;gap:.75rem;padding:.7rem .75rem;border-radius:10px;color:inherit;text-decoration:none;transition:background .2s ease}' +
    '.gt-gc-opt:hover,.gt-gc-opt:focus-visible{background:var(--brand-muted,#f5f5f5)}' +
    '.gt-gc-opt:focus-visible{outline:2px solid var(--brand-accent,#cd3e2d);outline-offset:-2px}' +
    '.gt-gc-opt .gt-gc-ico{width:40px;height:40px;color:#fff}' +
    '.gt-gc-opt:hover .gt-gc-ico{transform:none}' +
    '.gt-gc-opt.is-wa .gt-gc-ico{background:#25d366}' +
    '.gt-gc-opt b{display:block;font-size:.95rem;font-weight:600}' +
    '.gt-gc-opt small{display:block;margin-top:.15rem;font-size:.8rem;color:var(--brand-text-secondary,#555)}' +
    '@media (max-width:768px){.gt-gc{right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px))}' +
      '.gt-gc-btn{gap:.5rem;padding:.42rem 1rem .42rem .42rem;font-size:.88rem}.gt-gc-btn .gt-gc-ico{width:34px;height:34px}}' +
    '@media (prefers-reduced-motion:reduce){.gt-gc,.gt-gc *{transition:none!important}}' +
    '@media print{.gt-gc{display:none}}';

  var ICON = {
    chat: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    wa: '<svg viewBox="0 0 24 24"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 8.5c0 3.5 2.9 6.5 6.5 6.5l1-1.6-2-1-1 1a5 5 0 0 1-2.4-2.4l1-1-1-2z"/></svg>'
  };
  function opt(cls, href, ext, ico, title, sub) {
    return '<a class="gt-gc-opt' + cls + '" role="menuitem" href="' + href + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' +
      '<span class="gt-gc-ico" aria-hidden="true">' + ico + '</span><span><b>' + title + '</b><small>' + sub + '</small></span></a>';
  }

  function init() {
    // "Talk to an Expert" needs the contact form popup; load it where the page doesn't already
    if (!window.__gtContactModal && !document.querySelector('script[src$="contact-modal.js"]')) {
      var s = document.createElement('script'); s.src = MODAL_JS; s.defer = true; document.head.appendChild(s);
    }
    var style = document.createElement('style');
    style.id = 'gt-growth-cta-css';
    style.textContent = css;
    document.head.appendChild(style);

    var root = document.createElement('div');
    root.className = 'gt-gc';
    root.innerHTML =
      '<div class="gt-gc-menu" id="gt-gc-menu" role="menu" aria-label="Let\'s Talk Growth">' +
        '<div class="gt-gc-head" aria-hidden="true"><strong>Let\'s Talk Growth</strong><span>Choose how you would like to connect.</span></div>' +
        opt('', CALENDAR, true, ICON.cal, 'Book a Call', 'Pick a time in our calendar') +
        opt('', CONTACT, false, ICON.user, 'Talk to an Expert', 'Send us your details') +
        opt(' is-wa', WHATSAPP, true, ICON.wa, 'Chat on WhatsApp', '+91 88858 31688') +
      '</div>' +
      '<button type="button" class="gt-gc-btn" aria-haspopup="true" aria-expanded="false" aria-controls="gt-gc-menu">' +
        '<span class="gt-gc-ico" aria-hidden="true">' + ICON.chat + '</span><span>Let\'s Talk Growth</span></button>';
    document.body.appendChild(root);

    var btn = root.querySelector('.gt-gc-btn');
    var items = root.querySelectorAll('.gt-gc-opt');
    items.forEach(function (a) { a.tabIndex = -1; });

    function setOpen(on, focusBtn) {
      root.classList.toggle('is-open', on);
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
      items.forEach(function (a) { a.tabIndex = on ? 0 : -1; });
      if (on) items[0].focus();
      else if (focusBtn) btn.focus();
    }
    btn.addEventListener('click', function () { setOpen(!root.classList.contains('is-open')); });
    // close after picking an option; the click carries on, so contact-modal.js still opens the form popup
    items.forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    document.addEventListener('click', function (e) {
      if (root.classList.contains('is-open') && !root.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (!root.classList.contains('is-open')) return;
      if (e.key === 'Escape') setOpen(false, true);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var i = Array.prototype.indexOf.call(items, document.activeElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
      }
    });

    // Keep the button above the footer once the footer scrolls into view (same as the old Book a Call button)
    var footer = document.getElementById('footer') || document.querySelector('footer');
    if (!footer) return;
    var gap = 16, ticking = false;
    function update() {
      ticking = false;
      var base = parseFloat(window.getComputedStyle(root).bottom) || 0;
      var footerTop = footer.getBoundingClientRect().top;
      var lift = window.innerHeight - footerTop + gap - base;
      // No room above the footer (it fills the screen): hide instead of covering the nav
      var hide = footerTop - gap - btn.offsetHeight < 88;
      root.style.transform = lift > 0 && !hide ? 'translateY(' + (-lift) + 'px)' : '';
      root.classList.toggle('is-hidden', hide);
      if (hide && root.classList.contains('is-open')) setOpen(false);
    }
    function onChange() {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', onChange, { passive: true });
    window.addEventListener('resize', onChange);
    update();
  }

  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  } catch (e) {}
})();
