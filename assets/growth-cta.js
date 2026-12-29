/*
 * Floating contact icons (bottom-right, every main page): Book a Call (Google Calendar) and Chat on WhatsApp.
 * Labels show on hover and keyboard focus.
 */
(function () {
  'use strict';
  if (window.__gtGrowthCta) return; // guard against double inclusion
  if (/[?&]modal=1(&|$)/.test(location.search)) return; // not inside the contact form popup's iframe
  window.__gtGrowthCta = true;

  var CALENDAR = 'https://calendar.google.com/calendar/u/0/appointments/schedules/AcZssZ1Fq49IiWrB2ZS85tokKUW_Oi3rFPPiUUDj_5A52HiZXbANmo6XOVlvIPh_cxtjQOrwFFqvKHX3';
  var WHATSAPP = 'https://wa.me/918885831688';

  var css =
    '.gt-fab{position:fixed;right:24px;bottom:calc(24px + env(safe-area-inset-bottom,0px));z-index:990;display:flex;flex-direction:column;gap:12px}' +
    '.gt-fab a{position:relative;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--brand-accent,#cd3e2d);color:#fff;text-decoration:none;' +
      'box-shadow:0 10px 26px -8px rgba(17,17,17,0.5);transition:transform .2s ease}' +
    '.gt-fab a.is-wa{background:#25d366}' +
    '.gt-fab a:hover{transform:scale(1.06)}' +
    '.gt-fab a:focus-visible{outline:3px solid #fff;outline-offset:-6px}' +
    '.gt-fab svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
    '.gt-fab .is-wa svg{width:28px;height:28px;fill:currentColor;stroke:none}' +
    // hidden with opacity only, so the label stays the link's accessible name
    '.gt-fab span{position:absolute;right:calc(100% + 10px);top:50%;transform:translateY(-50%);padding:.5rem .75rem;border-radius:8px;background:#111;color:#fff;white-space:nowrap;' +
      'font:600 .85rem/1 var(--font-body,"Inter",sans-serif);opacity:0;pointer-events:none;transition:opacity .2s ease}' +
    '.gt-fab a:focus-visible span{opacity:1}' +
    '@media (hover:hover){.gt-fab a:hover span{opacity:1}}' +
    '@media (max-width:768px){.gt-fab{right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));gap:10px}.gt-fab a{width:48px;height:48px}}' +
    '@media (prefers-reduced-motion:reduce){.gt-fab a,.gt-fab span{transition:none}}' +
    '@media print{.gt-fab{display:none}}';

  var CAL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></svg>';
  var WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';

  function init() {
    var style = document.createElement('style');
    style.id = 'gt-growth-cta-css';
    style.textContent = css;
    document.head.appendChild(style);

    var root = document.createElement('div');
    root.className = 'gt-fab';
    root.innerHTML =
      '<a href="' + CALENDAR + '" target="_blank" rel="noopener noreferrer">' + CAL_ICON + '<span>Book a Call</span></a>' +
      '<a class="is-wa" href="' + WHATSAPP + '" target="_blank" rel="noopener noreferrer">' + WA_ICON + '<span>Chat on WhatsApp</span></a>';
    document.body.appendChild(root);

    // Lift the icons clear of the footer's bottom bar (email/phone links) once it scrolls into view
    var bar = document.querySelector('#footer .footer-bottom');
    if (!bar) return;
    function update() {
      var base = parseFloat(getComputedStyle(root).bottom) || 0;
      var lift = window.innerHeight - bar.getBoundingClientRect().top + 12 - base;
      root.style.transform = lift > 0 ? 'translateY(' + (-lift) + 'px)' : '';
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  } catch (e) {}
})();
