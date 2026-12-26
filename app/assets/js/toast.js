/* ==========================================================================
   VERDE OS — REUSABLE AUDIO & NOTIFICATION SYSTEM
   1. VerdeAudio: Web Audio API sound synthesizer (zero external assets, 100% offline)
   2. VerdeInternalNotifications: In-app floating notification cards with sound & navigation
   3. VerdeToast: Standard toast alert dispatcher enhanced with audio cues
   ========================================================================== */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════
  // 1. VERDE AUDIO — Web Audio API Synthesizer Engine
  // ═══════════════════════════════════════════════════════════════════
  var VerdeAudio = (function () {
    var ctx = null;
    var isUnlocked = false;

    function getAudioContext() {
      if (!ctx && typeof window !== 'undefined') {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          try {
            ctx = new AudioCtx();
          } catch (e) {
            console.warn('[VERDE OS Audio] Could not create AudioContext:', e);
          }
        }
      }
      return ctx;
    }

    function unlockAudio() {
      if (isUnlocked) return;
      var c = getAudioContext();
      if (c) {
        if (c.state === 'suspended') {
          c.resume().then(function () {
            isUnlocked = true;
          }).catch(function () {});
        } else {
          isUnlocked = true;
        }
      }
    }

    // Auto-unlock AudioContext on first user gesture (standard mobile & desktop browser requirement)
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      var unlockEvents = ['click', 'touchstart', 'touchend', 'keydown', 'pointerdown'];
      var unlockHandler = function () {
        unlockAudio();
        for (var i = 0; i < unlockEvents.length; i++) {
          document.removeEventListener(unlockEvents[i], unlockHandler, true);
        }
      };
      for (var j = 0; j < unlockEvents.length; j++) {
        document.addEventListener(unlockEvents[j], unlockHandler, { capture: true, once: false, passive: true });
      }
    }

    function isMuted() {
      try {
        return localStorage.getItem('verde_sound_enabled') === 'false';
      } catch (e) {
        return false;
      }
    }

    function setMuted(muted) {
      try {
        localStorage.setItem('verde_sound_enabled', muted ? 'false' : 'true');
        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('verde:sound_toggled', { detail: { muted: !!muted } }));
      } catch (e) {}
    }

    function playTone(freq, type, startTime, duration, startGain, endGain, c, dest) {
      try {
        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(startGain, startTime);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, endGain), startTime + duration);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(startTime);
        osc.stop(startTime + duration);
      } catch (e) {}
    }

    function play(preset) {
      if (isMuted()) return;
      preset = preset || 'chime';

      var c = getAudioContext();
      if (!c) return;

      if (c.state === 'suspended') {
        c.resume().then(function () {
          _executePlay(preset, c);
        }).catch(function () {});
      } else {
        _executePlay(preset, c);
      }
    }

    function _executePlay(preset, c) {
      try {
        var now = c.currentTime;
        var masterGain = c.createGain();
        masterGain.gain.setValueAtTime(0.35, now); // Clear, pleasant, premium volume
        masterGain.connect(c.destination);

        if (preset === 'chime' || preset === 'default' || preset === 'info') {
          // Warm harmonic two-tone notification bell (E5 -> A5)
          playTone(659.25, 'sine', now, 0.28, 0.40, 0.001, c, masterGain);
          playTone(659.25, 'triangle', now, 0.18, 0.16, 0.001, c, masterGain);
          playTone(880.00, 'sine', now + 0.09, 0.42, 0.45, 0.001, c, masterGain);
          playTone(880.00, 'triangle', now + 0.09, 0.30, 0.18, 0.001, c, masterGain);
        } else if (preset === 'success') {
          // Bright, uplifting 3-tone ascending chord (C5 -> E5 -> G5)
          playTone(523.25, 'sine', now, 0.22, 0.32, 0.001, c, masterGain);
          playTone(659.25, 'sine', now + 0.08, 0.26, 0.38, 0.001, c, masterGain);
          playTone(783.99, 'sine', now + 0.16, 0.50, 0.42, 0.001, c, masterGain);
          playTone(783.99, 'triangle', now + 0.16, 0.36, 0.16, 0.001, c, masterGain);
        } else if (preset === 'message' || preset === 'chat') {
          // Crisp bubbly pop / ding (880Hz -> 1174Hz)
          playTone(880.00, 'sine', now, 0.12, 0.38, 0.01, c, masterGain);
          playTone(1174.66, 'sine', now + 0.06, 0.34, 0.42, 0.001, c, masterGain);
        } else if (preset === 'warning' || preset === 'alert') {
          // Gentle double pulse alert (440Hz -> 370Hz)
          playTone(440.00, 'sine', now, 0.16, 0.32, 0.01, c, masterGain);
          playTone(370.00, 'sine', now + 0.12, 0.26, 0.32, 0.001, c, masterGain);
        } else if (preset === 'danger' || preset === 'delete' || preset === 'error') {
          // Low subtle two-tone (330Hz -> 261Hz)
          playTone(329.63, 'sine', now, 0.18, 0.35, 0.01, c, masterGain);
          playTone(261.63, 'sine', now + 0.11, 0.30, 0.35, 0.001, c, masterGain);
        } else {
          // Fallback chime
          playTone(659.25, 'sine', now, 0.25, 0.35, 0.001, c, masterGain);
          playTone(880.00, 'sine', now + 0.08, 0.38, 0.40, 0.001, c, masterGain);
        }
      } catch (err) {
        console.warn('[VERDE OS Audio] Play error:', err);
      }
    }

    return {
      play: play,
      isMuted: isMuted,
      setMuted: setMuted,
      toggleMute: function () {
        var next = !isMuted();
        setMuted(next);
        return next;
      },
      unlock: unlockAudio
    };
  })();

  window.VerdeAudio = VerdeAudio;

  // ═══════════════════════════════════════════════════════════════════
  // 2. VERDE INTERNAL NOTIFICATIONS — In-App Floating Cards
  // ═══════════════════════════════════════════════════════════════════
  var VerdeInternalNotifications = (function () {
    var container = null;

    function getContainer() {
      if (!container || !container.parentNode) {
        container = document.getElementById('verde-internal-notifications');
        if (!container) {
          container = document.createElement('div');
          container.id = 'verde-internal-notifications';
          container.style.cssText = [
            'position: fixed',
            'top: 20px',
            'right: 20px',
            'z-index: 999999',
            'display: flex',
            'flex-direction: column',
            'gap: 10px',
            'max-width: 390px',
            'width: calc(100vw - 32px)',
            'pointer-events: none',
            'font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif'
          ].join(';');
          document.body.appendChild(container);

          // Add mobile responsiveness
          var styleTag = document.getElementById('verde-internal-notif-style');
          if (!styleTag) {
            styleTag = document.createElement('style');
            styleTag.id = 'verde-internal-notif-style';
            styleTag.textContent = '@media (max-width: 640px) { #verde-internal-notifications { top: 12px !important; right: 16px !important; left: 16px !important; width: auto !important; max-width: 100% !important; } }';
            document.head.appendChild(styleTag);
          }
        }
      }
      return container;
    }

    function getIconAndBadge(type, title) {
      type = (type || '').toLowerCase();
      var tLower = (title || '').toLowerCase();

      if (type === 'task' || tLower.indexOf('task') !== -1) {
        return {
          category: 'TASKS',
          gradient: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>'
        };
      }
      if (type === 'client' || type === 'lead' || type === 'partner' || type === 'proposal' || tLower.indexOf('client') !== -1 || tLower.indexOf('lead') !== -1 || tLower.indexOf('partner') !== -1 || tLower.indexOf('proposal') !== -1) {
        return {
          category: 'CRM',
          gradient: 'linear-gradient(135deg, #10b981, #059669)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>'
        };
      }
      if (type === 'finance' || tLower.indexOf('finance') !== -1 || tLower.indexOf('payment') !== -1 || tLower.indexOf('invoice') !== -1 || tLower.indexOf('expense') !== -1) {
        return {
          category: 'FINANCE',
          gradient: 'linear-gradient(135deg, #f59e0b, #d97706)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>'
        };
      }
      if (type === 'chat' || type === 'message' || tLower.indexOf('chat') !== -1 || tLower.indexOf('message') !== -1) {
        return {
          category: 'TEAM CHAT',
          gradient: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>'
        };
      }
      if (type === 'meeting' || tLower.indexOf('meeting') !== -1) {
        return {
          category: 'MEETINGS',
          gradient: 'linear-gradient(135deg, #06b6d4, #0284c7)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>'
        };
      }
      if (type === 'team' || type === 'attendance' || type === 'leave' || tLower.indexOf('attendance') !== -1 || tLower.indexOf('leave') !== -1 || tLower.indexOf('member') !== -1) {
        return {
          category: 'TEAM & HR',
          gradient: 'linear-gradient(135deg, #ec4899, #be185d)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>'
        };
      }
      if (type === 'project' || tLower.indexOf('project') !== -1 || tLower.indexOf('milestone') !== -1) {
        return {
          category: 'PROJECTS',
          gradient: 'linear-gradient(135deg, #00008A, #2563eb)',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>'
        };
      }

      // Default General Notification
      return {
        category: 'VERDE OS',
        gradient: 'linear-gradient(135deg, #00008A, #3b82f6)',
        svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>'
      };
    }

    function show(title, desc, options) {
      options = options || {};
      var duration = options.duration || 4500;
      var parent = getContainer();

      var meta = getIconAndBadge(options.type, title);

      var isDarkTheme = (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.classList.contains('dark-mode'));

      // Card element (Apple Liquid Glass Notification Bar)
      var card = document.createElement('div');
      card.className = 'verde-internal-notif-item';
      card.style.cssText = [
        'pointer-events: auto',
        'position: relative',
        'overflow: hidden',
        'display: flex',
        'gap: 12px',
        'align-items: center',
        isDarkTheme
          ? 'background: linear-gradient(145deg, rgba(30, 41, 59, 0.64), rgba(15, 23, 42, 0.52))'
          : 'background: linear-gradient(145deg, rgba(255, 255, 255, 0.82), rgba(241, 245, 249, 0.68))',
        'backdrop-filter: blur(32px) saturate(210%)',
        '-webkit-backdrop-filter: blur(32px) saturate(210%)',
        isDarkTheme ? 'color: #ffffff' : 'color: #0f172a',
        isDarkTheme
          ? 'border: 1px solid rgba(255, 255, 255, 0.24)'
          : 'border: 1px solid rgba(255, 255, 255, 0.90)',
        'border-radius: 22px',
        isDarkTheme
          ? 'box-shadow: 0 20px 44px -8px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -1px 0 rgba(255, 255, 255, 0.08)'
          : 'box-shadow: 0 18px 42px -8px rgba(15, 23, 42, 0.20), 0 4px 14px rgba(15, 23, 42, 0.08), inset 0 1.5px 0 rgba(255, 255, 255, 0.98), inset 0 -1px 0 rgba(15, 23, 42, 0.06)',
        'padding: 13px 15px',
        'cursor: pointer',
        'transform: translateY(-24px) scale(0.96)',
        'opacity: 0',
        'transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease'
      ].join(';');

      var iconHtml = '<div style="flex-shrink:0; width:38px; height:38px; border-radius:11px; background:' + meta.gradient + '; display:flex; align-items:center; justify-content:center; box-shadow:0 6px 14px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.40);">' + meta.svg + '</div>';

      var catColor = isDarkTheme ? 'rgba(226, 232, 240, 0.78)' : '#475569';
      var timeColor = isDarkTheme ? 'rgba(203, 213, 225, 0.85)' : '#64748b';
      var titleColor = isDarkTheme ? '#ffffff' : '#0f172a';
      var descColor = isDarkTheme ? 'rgba(241, 245, 249, 0.92)' : '#1e293b';
      var closeBg = isDarkTheme ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.08)';
      var closeColor = isDarkTheme ? '#f8fafc' : '#334155';

      var bodyHtml = [
        '<div style="flex:1; min-width:0;">',
          '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">',
            '<span style="font-size:10.5px; font-weight:700; letter-spacing:0.05em; color:' + catColor + '; text-transform:uppercase;">' + meta.category + '</span>',
            '<div style="display:flex; align-items:center; gap:6px;">',
              '<span style="font-size:10.5px; font-weight:500; color:' + timeColor + ';">now</span>',
              '<span class="verde-notif-close" style="width:18px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-size:14px; line-height:1; color:' + closeColor + '; background:' + closeBg + '; cursor:pointer; border-radius:999px; opacity:0.85; transition:opacity 0.15s;">&times;</span>',
            '</div>',
          '</div>',
          '<div style="font-weight:700; font-size:13.5px; color:' + titleColor + '; line-height:1.25; margin-bottom:2px; letter-spacing:-0.01em; word-break:break-word;">' + (title || 'Notification') + '</div>',
          '<div style="font-size:12px; color:' + descColor + '; line-height:1.35; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; text-overflow:ellipsis; word-break:break-word;">' + (desc || '') + '</div>',
        '</div>'
      ].join('');

      // Subtle glass progress bar along bottom
      var progressHtml = '<div class="verde-notif-progress" style="position:absolute; bottom:0; left:0; height:2px; background:' + meta.gradient + '; opacity:0.7; width:100%; transition:width ' + duration + 'ms linear;"></div>';

      card.innerHTML = iconHtml + bodyHtml + progressHtml;
      parent.appendChild(card);

      // Trigger entrance
      requestAnimationFrame(function () {
        card.style.transform = 'translateY(0) scale(1)';
        card.style.opacity = '1';
        var pBar = card.querySelector('.verde-notif-progress');
        if (pBar) {
          setTimeout(function () { pBar.style.width = '0%'; }, 20);
        }
      });

      // Play audio notification unless explicitly suppressed
      if (options.sound !== false && window.VerdeAudio) {
        var soundType = options.soundType || 'chime';
        if (options.type === 'chat' || options.type === 'message') soundType = 'message';
        else if ((title || '').toLowerCase().indexOf('complete') !== -1 || (title || '').toLowerCase().indexOf('won') !== -1 || (title || '').toLowerCase().indexOf('approved') !== -1 || (title || '').toLowerCase().indexOf('paid') !== -1) soundType = 'success';
        else if ((title || '').toLowerCase().indexOf('remove') !== -1 || (title || '').toLowerCase().indexOf('delete') !== -1 || (title || '').toLowerCase().indexOf('reject') !== -1) soundType = 'danger';
        window.VerdeAudio.play(soundType);
      }

      var dismissTimer = null;
      var isDismissed = false;

      function dismiss() {
        if (isDismissed) return;
        isDismissed = true;
        if (dismissTimer) clearTimeout(dismissTimer);
        card.style.transform = 'translateY(-20px) scale(0.96)';
        card.style.opacity = '0';
        setTimeout(function () {
          if (card.parentNode) card.parentNode.removeChild(card);
        }, 260);
      }

      function startTimer() {
        dismissTimer = setTimeout(dismiss, duration);
      }

      startTimer();

      // Pause on hover
      card.addEventListener('mouseenter', function () {
        if (dismissTimer) clearTimeout(dismissTimer);
        var pBar = card.querySelector('.verde-notif-progress');
        if (pBar) pBar.style.transition = 'none';
      });

      card.addEventListener('mouseleave', function () {
        if (!isDismissed) startTimer();
      });

      // Close button
      var closeBtn = card.querySelector('.verde-notif-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          dismiss();
        });
      }

      // Click to navigate
      card.addEventListener('click', function () {
        dismiss();
        var targetUrl = options.url;
        if (!targetUrl) {
          var tLower = (title || '').toLowerCase();
          if (tLower.indexOf('task') !== -1) targetUrl = '/app/tasks/index.html';
          else if (tLower.indexOf('client') !== -1 || tLower.indexOf('lead') !== -1 || tLower.indexOf('partner') !== -1 || tLower.indexOf('proposal') !== -1) targetUrl = '/app/crm/index.html';
          else if (tLower.indexOf('chat') !== -1 || tLower.indexOf('message') !== -1) targetUrl = '/app/team-chat/index.html';
          else if (tLower.indexOf('finance') !== -1 || tLower.indexOf('payment') !== -1 || tLower.indexOf('invoice') !== -1) targetUrl = '/app/finance/index.html';
          else if (tLower.indexOf('attendance') !== -1 || tLower.indexOf('leave') !== -1 || tLower.indexOf('member') !== -1) targetUrl = '/app/team/index.html';
          else if (tLower.indexOf('project') !== -1 || tLower.indexOf('milestone') !== -1) targetUrl = '/app/projects/index.html';
          else targetUrl = '/app/global/notifications.html';
        }
        if (targetUrl && window.location.pathname !== targetUrl) {
          window.location.href = targetUrl;
        }
      });

      return card;
    }

    return {
      show: show
    };
  })();

  window.VerdeInternalNotifications = VerdeInternalNotifications;

  // ═══════════════════════════════════════════════════════════════════
  // 3. VERDE TOAST — Enhanced with Sound Feedback
  // ═══════════════════════════════════════════════════════════════════
  function createToastContainer() {
    var container = document.getElementById('verde-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'verde-toast-container';
      container.style.cssText = 'position:fixed; bottom:24px; right:24px; z-index:100000; display:flex; flex-direction:column; gap:10px; max-width:380px; pointer-events:none;';
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message, type, duration) {
    duration = duration || 4000;
    type = type || 'info';

    // Play corresponding sound
    if (window.VerdeAudio) {
      var sType = 'chime';
      if (type === 'success') sType = 'success';
      else if (type === 'danger' || type === 'error') sType = 'danger';
      else if (type === 'warning') sType = 'warning';
      window.VerdeAudio.play(sType);
    }

    var container = createToastContainer();
    var isDark = (document.documentElement.getAttribute('data-theme') === 'dark' || document.body.classList.contains('dark-mode'));
    var toast = document.createElement('div');
    toast.className = 'verde-apple-toast verde-apple-toast-' + type;
    toast.style.cssText = [
      'pointer-events: auto',
      'margin: 0',
      'display: flex',
      'align-items: center',
      'gap: 11px',
      'padding: 11px 16px',
      'min-width: 220px',
      'max-width: 380px',
      'font-size: 13px',
      'font-weight: 600',
      'line-height: 1.35',
      isDark ? 'color: #ffffff' : 'color: #0f172a',
      isDark
        ? 'background: linear-gradient(145deg, rgba(30, 41, 59, 0.68), rgba(15, 23, 42, 0.56))'
        : 'background: linear-gradient(145deg, rgba(255, 255, 255, 0.84), rgba(241, 245, 249, 0.70))',
      'backdrop-filter: blur(32px) saturate(210%)',
      '-webkit-backdrop-filter: blur(32px) saturate(210%)',
      isDark
        ? 'border: 1px solid rgba(255, 255, 255, 0.24)'
        : 'border: 1px solid rgba(255, 255, 255, 0.90)',
      'border-radius: 20px',
      isDark
        ? 'box-shadow: 0 20px 44px -8px rgba(0, 0, 0, 0.50), inset 0 1px 0 rgba(255, 255, 255, 0.26)'
        : 'box-shadow: 0 18px 40px -8px rgba(15, 23, 42, 0.20), 0 4px 12px rgba(15, 23, 42, 0.08), inset 0 1.5px 0 rgba(255, 255, 255, 0.98)',
      'transform: translateY(10px) scale(0.97)',
      'opacity: 0',
      'transition: all 280ms cubic-bezier(0.22, 1, 0.36, 1)'
    ].join(';');

    var badgeGrad = 'linear-gradient(135deg, #3b82f6, #1d4ed8)';
    var iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
    if (type === 'success') {
      badgeGrad = 'linear-gradient(135deg, #10b981, #059669)';
      iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    } else if (type === 'danger' || type === 'error') {
      badgeGrad = 'linear-gradient(135deg, #f43f5e, #dc2626)';
      iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
    } else if (type === 'warning') {
      badgeGrad = 'linear-gradient(135deg, #f59e0b, #d97706)';
      iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    }

    toast.innerHTML =
      '<span style="flex-shrink:0; width:28px; height:28px; border-radius:9px; background:' + badgeGrad + '; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 10px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.35);">' + iconSvg + '</span>' +
      '<span style="flex:1; min-width:0; word-break:break-word;">' + message + '</span>';
    container.appendChild(toast);

    // Trigger animation
    setTimeout(function () {
      toast.style.transform = 'translateY(0)';
      toast.style.opacity = '1';
    }, 20);

    // Auto dismiss
    setTimeout(function () {
      toast.style.transform = 'translateY(10px)';
      toast.style.opacity = '0';
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 250);
    }, duration);
  }

  window.VerdeToast = {
    success: function (msg, duration) { showToast(msg, 'success', duration); },
    error: function (msg, duration) { showToast(msg, 'danger', duration); },
    warning: function (msg, duration) { showToast(msg, 'warning', duration); },
    info: function (msg, duration) { showToast(msg, 'info', duration); }
  };

})();
