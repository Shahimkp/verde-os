/* ==========================================================================
   VERDE OS — Progressive Web App Service Worker
   Caching Strategy: Cache-First (static), Network-First (pages)
   ========================================================================== */

const CACHE_VERSION = 'verde-os-v335';
const STATIC_CACHE = CACHE_VERSION + '-static';
const PAGES_CACHE = CACHE_VERSION + '-pages';
const FONTS_CACHE = CACHE_VERSION + '-fonts';

function fetchWithTimeout(request, timeoutMs) {
  return new Promise(function (resolve, reject) {
    var settled = false;
    var timer = setTimeout(function () {
      if (!settled) {
        settled = true;
        reject(new Error('Network timeout'));
      }
    }, timeoutMs);
    fetch(request).then(function (res) {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(res);
      }
    }).catch(function (err) {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}


// ═══════════════════════════════════════════════════════════════════
// PUSH NOTIFICATIONS — Receive and display native OS notifications
// ═══════════════════════════════════════════════════════════════════
self.addEventListener('push', function (event) {
  console.log('[VERDE OS SW] Push notification received');

  var data = {};
  if (event.data) {
    try { data = event.data.json(); } catch (e) {
      data = { title: event.data.text() || 'Verde Labs', body: '' };
    }
  }

  var title = data.title || 'Verde Labs';
  var options = {
    body: data.body || data.message || '',
    icon: '/app/assets/icons/icon-192-v2.png',
    badge: '/app/assets/icons/icon-72-v2.png',
    tag: data.tag || 'verde-notification-' + Date.now(),
    renotify: true,
    data: {
      url: data.url || '/app/dashboard/index.html',
      type: data.type || 'general'
    },
    vibrate: [100, 50, 100]
  };
  if (Array.isArray(data.actions) && data.actions.length > 0) {
    options.actions = data.actions;
  }

  event.waitUntil(
    self.registration.showNotification(title, options).catch(function (err) {
      console.warn('[VERDE OS SW] showNotification error:', err);
    })
  );
});

// Handle notification clicks — open the relevant page
self.addEventListener('notificationclick', function (event) {
  console.log('[VERDE OS SW] Notification clicked');
  event.notification.close();

  var targetUrl = (event.notification.data && event.notification.data.url) || '/app/dashboard/index.html';
  if (targetUrl.indexOf('from_notif') === -1) {
    targetUrl += (targetUrl.indexOf('?') === -1 ? '?' : '&') + 'from_notif=1';
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      // Try to focus an existing Verde OS tab
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url.indexOf('/app/') !== -1 && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      // No existing tab — open a new one
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Handle messages from the main thread (show notification via postMessage)
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    var d = event.data;
    self.registration.showNotification(d.title || 'Verde Labs', {
      body: d.body || '',
      icon: '/app/assets/icons/icon-192-v2.png',
      badge: '/app/assets/icons/icon-72-v2.png',
      tag: d.tag || 'verde-msg-' + Date.now(),
      data: { url: d.url || '/app/dashboard/index.html', type: d.notifType || 'general' },
      vibrate: [100, 50, 100]
    });
  }
});

// ── Critical shell & auth assets pre-cached on install (remaining assets cache on first use) ──
const PRE_CACHE_ASSETS = [
  '/app/assets/css/global.css',
  '/app/assets/css/layout.css',
  '/app/assets/css/components.css',
  '/app/assets/css/modules.css',
  '/app/assets/css/design-system.css',
  '/app/assets/css/mobile.css',
  '/app/auth/auth.css',
  '/app/auth/style.css',
  '/app/assets/js/state.js',
  '/app/assets/js/app.js',
  '/app/assets/js/session.js',
  '/app/assets/js/services.js',
  '/app/assets/js/supabase/supabase.js',
  '/app/assets/js/supabase/config.js',
  '/app/assets/icons/icon-96-v2.png',
  '/app/assets/icons/icon-192-v2.png',
  '/app/assets/icons/favicon-32-v2.png',
  '/app/auth/index.html',
  '/app/manifest.json'
];

// ── Pages to cache on first visit ──
const APP_PAGES = [
  '/app/auth/index.html',
  '/app/dashboard/index.html',
  '/app/my-work/index.html',
  '/app/crm/index.html',
  '/app/mail/index.html',
  '/app/projects/index.html',
  '/app/tasks/index.html',
  '/app/team/index.html',
  '/app/finance/index.html',
  '/app/marketing/index.html',
  '/app/reports/index.html',
  '/app/ai-hub/index.html',
  '/app/datas/index.html',
  '/app/team-chat/index.html',
  '/app/create-project/index.html',
  '/app/workspace/index.html',
  '/app/global/settings.html'
];

// ── Offline fallback page (embedded) ──
const OFFLINE_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta name="theme-color" content="#00008A"/>
  <title>Offline · Verde Labs</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Inter',-apple-system,sans-serif;background:#0A0A2E;color:#fff;
         display:flex;align-items:center;justify-content:center;min-height:100vh;
         text-align:center;padding:24px}
    .offline-card{max-width:420px}
    .offline-icon{width:80px;height:80px;border-radius:20px;background:rgba(255,255,255,0.08);
                  display:flex;align-items:center;justify-content:center;margin:0 auto 24px;
                  font-size:36px}
    h1{font-size:22px;font-weight:800;margin-bottom:8px;letter-spacing:-0.5px}
    p{font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin-bottom:24px}
    button{background:#00008A;color:#fff;border:none;padding:12px 32px;border-radius:8px;
           font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;
           transition:background 0.2s}
    button:hover{background:#000070}
    .status{margin-top:16px;font-size:11px;color:rgba(255,255,255,0.3)}
  </style>
</head>
<body>
  <div class="offline-card">
    <div class="offline-icon" style="margin-bottom:16px;">
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color:rgba(255,255,255,0.7);"><line x1="1" y1="1" x2="23" y2="23"></line><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path><path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>
    </div>
    <h1>You're Offline</h1>
    <p>Verde Labs requires an internet connection to sync your data. 
       Please check your connection and try again.</p>
    <button onclick="window.location.reload()">Try Again</button>
    <div class="status">Verde Labs · Offline Mode</div>
  </div>
</body>
</html>`;


// ═══════════════════════════════════════════════════════════════════
// INSTALL — Pre-cache critical static assets
// ═══════════════════════════════════════════════════════════════════
self.addEventListener('install', function (event) {
  console.log('[VERDE OS SW] Installing service worker...');

  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(function (cache) {
        console.log('[VERDE OS SW] Pre-caching core shell assets');
        // Pre-cache in small batches without short timeout cancellation
        var chain = Promise.resolve();
        for (var i = 0; i < PRE_CACHE_ASSETS.length; i += 6) {
          (function (chunk) {
            chain = chain.then(function () {
              return Promise.allSettled(
                chunk.map(function (url) {
                  return fetch(url).then(function (res) {
                    if (res && res.status === 200) return cache.put(url, res);
                  }).catch(function (err) {
                    console.warn('[VERDE OS SW] Failed to cache: ' + url, err);
                  });
                })
              );
            });
          })(PRE_CACHE_ASSETS.slice(i, i + 6));
        }
        return chain;
      })
      .then(function () {
        // Cache the offline fallback page
        return caches.open(PAGES_CACHE).then(function (cache) {
          return cache.put('/app/offline.html', new Response(OFFLINE_PAGE, {
            headers: { 'Content-Type': 'text/html' }
          }));
        });
      })
      .then(function () {
        console.log('[VERDE OS SW] Installation complete');
        return self.skipWaiting();
      })
  );
});


// ═══════════════════════════════════════════════════════════════════
// ACTIVATE — Clean up old caches
// ═══════════════════════════════════════════════════════════════════
self.addEventListener('activate', function (event) {
  console.log('[VERDE OS SW] Activating service worker...');

  event.waitUntil(
    caches.keys().then(function (cacheNames) {
      return Promise.all(
        cacheNames
          .filter(function (name) {
            // Delete caches from previous versions
            return name.startsWith('verde-os-') && name !== STATIC_CACHE
              && name !== PAGES_CACHE && name !== FONTS_CACHE;
          })
          .map(function (name) {
            console.log('[VERDE OS SW] Deleting old cache: ' + name);
            return caches.delete(name);
          })
      );
    })
      .then(function () {
        console.log('[VERDE OS SW] Activated — claiming all clients');
        return self.clients.claim();
      })
  );
});


// ═══════════════════════════════════════════════════════════════════
// FETCH — Intelligent caching strategies
// ═══════════════════════════════════════════════════════════════════
self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url = new URL(request.url);

  // Only handle GET requests
  if (request.method !== 'GET') return;

  // Skip Firebase and external API calls (including Supabase REST & WebSockets)
  if (url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('securetoken') ||
    url.hostname.includes('supabase.co')) {
    return;
  }

  // ── Strategy 1: Google Fonts — Stale While Revalidate (never return undefined) ──
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONTS_CACHE).then(function (cache) {
        return cache.match(request).then(function (cachedResponse) {
          var fetchPromise = fetchWithTimeout(request, 3500).then(function (networkResponse) {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(function () {
            return cachedResponse || new Response('', {
              status: 200,
              headers: { 'Content-Type': url.hostname === 'fonts.googleapis.com' ? 'text/css' : 'application/octet-stream' }
            });
          });
          return cachedResponse || fetchPromise;
        });
      }).catch(function () {
        return new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } });
      })
    );
    return;
  }

  // ── Strategy 2a: Versioned External CDN Scripts (gstatic / jsdelivr) — Cache-First with safe fallback ──
  // ── Strategy 2a: Versioned External CDN Scripts (gstatic / jsdelivr) — Cache-First without killing slow fetches ──
  if (url.hostname === 'www.gstatic.com' || url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      caches.open(STATIC_CACHE).then(function (cache) {
        return cache.match(request).then(function (cachedResponse) {
          if (cachedResponse) return cachedResponse;
          return fetch(request).then(function (networkResponse) {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(function () {
            return cachedResponse || new Response('', { status: 504, statusText: 'CDN Offline' });
          });
        });
      }).catch(function () {
        return fetch(request);
      })
    );
    return;
  }

  // ── Strategy 2b: Same-origin Local Code Assets (JS, CSS) — Current-Version Stale-While-Revalidate ──
  // Never kill uncached CSS/JS with a short timeout; let network complete cleanly so pages are never unstyled.
  if (url.origin === self.location.origin && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))) {
    event.respondWith(
      caches.match(request).then(function (exactCached) {
        return (exactCached ? Promise.resolve(exactCached) : caches.match(request, { ignoreSearch: true }))
          .then(function (cachedResponse) {
            var netPromise = fetch(request).then(function (networkResponse) {
              if (networkResponse && networkResponse.status === 200) {
                var responseClone = networkResponse.clone();
                caches.open(STATIC_CACHE).then(function (cache) {
                  cache.put(request, responseClone);
                });
              }
              return networkResponse;
            });
            if (cachedResponse) {
              netPromise.catch(function () { });
              return cachedResponse;
            }
            return netPromise.catch(function () {
              return new Response('', { status: 504, statusText: 'Asset Offline' });
            });
          });
      }).catch(function () {
        return fetch(request);
      })
    );
    return;
  }

  // ── Strategy 2c: Same-origin Media/Asset files (images, icons) — Cache First without short timeout kills ──
  if (url.origin === self.location.origin && isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then(function (cachedResponse) {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then(function (networkResponse) {
          if (networkResponse && networkResponse.status === 200) {
            var responseClone = networkResponse.clone();
            caches.open(STATIC_CACHE).then(function (cache) {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        }).catch(function () {
          return new Response('', { status: 404, statusText: 'Asset Unavailable' });
        });
      })
    );
    return;
  }

  // ── Strategy 3: Same-origin HTML / Navigation Pages — Stale-While-Revalidate or Network with Offline Fallback ──
  var acceptHeader = request.headers.get('accept') || '';
  if (url.origin === self.location.origin && (request.mode === 'navigate' || acceptHeader.includes('text/html'))) {
    event.respondWith(
      caches.match(request).then(function (exactCached) {
        return (exactCached ? Promise.resolve(exactCached) : caches.match(request, { ignoreSearch: true }))
          .then(function (cachedResponse) {
            var netPromise = fetch(request).then(function (networkResponse) {
              if (networkResponse && networkResponse.status === 200) {
                var responseClone = networkResponse.clone();
                caches.open(PAGES_CACHE).then(function (cache) {
                  cache.put(request, responseClone);
                });
              }
              return networkResponse;
            });

            var offlineFallback = function () {
              if (cachedResponse) return cachedResponse;
              return caches.match('/app/offline.html').then(function (off) {
                return off || new Response(OFFLINE_PAGE, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
              });
            };

            if (!cachedResponse) {
              return netPromise.catch(offlineFallback);
            }

            // Cached response in this CACHE_VERSION is current; return immediately and revalidate in background
            netPromise.catch(function () { });
            return cachedResponse;
          });
      }).catch(function () {
        return new Response(OFFLINE_PAGE, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      })
    );
    return;
  }
});


// ═══════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════
function isStaticAsset(pathname) {
  return /\.(css|js|png|jpg|jpeg|svg|gif|ico|woff|woff2|ttf|eot|json)$/i.test(pathname);
}
