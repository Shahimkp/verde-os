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

      // Card element
      var card = document.createElement('div');
      card.className = 'verde-internal-notif-item';
      card.style.cssText = [
        'pointer-events: auto',
        'position: relative',
        'overflow: hidden',
        'display: flex',
        'gap: 12px',
        'align-items: flex-start',
        'background: rgba(15, 23, 42, 0.94)',
        'backdrop-filter: blur(16px)',
        '-webkit-backdrop-filter: blur(16px)',
        'color: #ffffff',
        'border: 1px solid rgba(255, 255, 255, 0.14)',
        'border-radius: 14px',
        'box-shadow: 0 18px 40px -6px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(0, 0, 138, 0.25)',
        'padding: 13px 15px',
        'cursor: pointer',
        'transform: translateY(-24px) scale(0.96)',
        'opacity: 0',
        'transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease'
      ].join(';');

      var iconHtml = '<div style="flex-shrink:0; width:36px; height:36px; border-radius:10px; background:' + meta.gradient + '; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 12px rgba(0,0,0,0.25); margin-top:2px;">' + meta.svg + '</div>';

      var bodyHtml = [
        '<div style="flex:1; min-width:0;">',
          '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">',
            '<span style="font-size:10px; font-weight:800; letter-spacing:0.06em; color:#94a3b8; text-transform:uppercase;">' + meta.category + '</span>',
            '<div style="display:flex; align-items:center; gap:8px;">',
              '<span style="font-size:10px; color:#64748b;">Just now</span>',
              '<span class="verde-notif-close" style="font-size:16px; line-height:1; color:#94a3b8; cursor:pointer; padding:2px 4px; border-radius:4px; opacity:0.75; transition:opacity 0.15s;">&times;</span>',
            '</div>',
          '</div>',
          '<div style="font-weight:600; font-size:13px; color:#f8fafc; line-height:1.3; margin-bottom:2px; word-break:break-word;">' + (title || 'Notification') + '</div>',
          '<div style="font-size:11.5px; color:#cbd5e1; line-height:1.4; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; text-overflow:ellipsis; word-break:break-word;">' + (desc || '') + '</div>',
        '</div>'
      ].join('');

      // Progress bar along bottom
      var progressHtml = '<div class="verde-notif-progress" style="position:absolute; bottom:0; left:0; height:2.5px; background:' + meta.gradient + '; width:100%; transition:width ' + duration + 'ms linear;"></div>';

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
    var toast = document.createElement('div');
    toast.className = 'alert alert-' + type;
    toast.style.cssText = 'pointer-events:auto; margin:0; box-shadow:0 10px 24px -4px rgba(15,23,42,0.12); transform:translateY(10px); opacity:0; transition:all 220ms ease;';

    var iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
    if (type === 'success') {
      iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>';
    }

    toast.innerHTML = iconSvg + '<span>' + message + '</span>';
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
