/* ==========================================================================
   VERDE OS — MAIL MODULE CONTROLLER
   Gmail / Titan style Inbox, Replies, Reminders, Notifications & Auto-Lead
   ========================================================================== */
(function () {
  'use strict';

  const MAIL_KEY = 'verde_os_mail_messages';
  const LOGS_KEY = 'verde_cold_mail_logs';
  const NICHES_KEY = 'verde_cold_mail_niches';
  const TEMPLATES_KEY = 'verde_cold_mail_templates';
  const DATAS_KEY = 'verde_os_data_workbooks';
  const TOMBSTONE_KEY = 'verde_deleted_ids';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  let currentFolder = 'inbox'; // inbox | replies | sent | starred | reminders | bounces | cold-compose | templates | logs
  let currentChip = 'all';     // all | unread | leads
  let currentQuery = '';
  let selectedId = null;
  let selectMode = false;
  let selectedIds = new Set();
  let reminderTargetId = null;
  let isSyncing = false;
  let activeSenderDomain = 'verdelabs.in';
  let activeIsCustomDomain = true;
  let cmDatasActiveIndex = -1;

  const COLD_SUBVIEWS = new Set(['cold-compose', 'templates', 'logs']);

  const STARTER_NICHES = [
    { id: 'NICHE-WEBDEV', name: 'Website Development', description: 'Custom websites, prototypes & digital solutions' },
    { id: 'NICHE-MARBLE', name: 'Marbles & Granites', description: 'Marble, granite, and stone showrooms' },
    { id: 'NICHE-TILES', name: 'Tiles & Sanitary', description: 'Tile & bathware dealers and showrooms' },
    { id: 'NICHE-REALESTATE', name: 'Real Estate & Builders', description: 'Property developers and architects' },
    { id: 'NICHE-SAAS', name: 'SaaS & Tech', description: 'Software and B2B technology companies' }
  ];

  const STARTER_TEMPLATES = [
    {
      id: 'TPL-WEBDEV-GENERAL-1',
      nicheId: 'NICHE-WEBDEV',
      nicheName: 'Website Development',
      name: 'General Template — Real Estate Website Prototype',
      subject: 'Free Website Prototype Idea for [Agency Name]',
      bodyHtml:
        'Hello [Agency Name] Team,\n\n' +
        'We came across your agency while researching real estate businesses in [Location].\n\n' +
        'At VERDE LABS, we help real estate agencies build modern websites that showcase their properties, improve the buyer experience and generate more enquiries.\n\n' +
        'We have a few ideas for [Agency Name], including:\n\n' +
        '- Property listings with search by price, location and bedrooms.\n' +
        '- One-tap WhatsApp enquiries on every property.\n' +
        '- Fast, mobile-friendly website experience.\n' +
        '- Easy property management for your team.\n\n' +
        '**Here\'s our offer: We design a website prototype for your agency with no upfront payment and no obligation. If you like the prototype and are satisfied with our work, we can discuss moving forward. If not, you pay absolutely nothing.**\n\n' +
        'Would you be open to seeing what we can create for [Agency Name]?\n\n' +
        'Kind regards,\n\n' +
        '[Your Name]\n' +
        '**VERDE LABS**\n' +
        'Technology & Digital Solutions\n' +
        'https://verdelabs.in',
      fileName: 'website-development-general.txt'
    },
    {
      id: 'TPL-WEBDEV-INBOX-1',
      nicheId: 'NICHE-WEBDEV',
      nicheName: 'Website Development',
      name: 'Website Prototype — Inbox-Safe (Plain Text)',
      subject: 'Quick question about [Agency Name] website',
      bodyHtml:
        'Hi [Agency Name] team,\n\n' +
        'I was looking through real estate agencies in [Location] and came across your listings.\n\n' +
        'We build property websites with fast mobile search and direct WhatsApp enquiry buttons so buyers can reach agents in one tap.\n\n' +
        'I put together a couple of layout concepts tailored for [Agency Name] — happy to share a preview first with zero commitment so you can see if it fits your team.\n\n' +
        'Would it be okay if I send over the preview?\n\n' +
        'Best regards,\n' +
        '[Your Name]\n' +
        'Verde Labs',
      fileName: 'website-dev-inbox-safe.txt'
    },
    {
      id: 'TPL-MARBLE-1',
      nicheId: 'NICHE-MARBLE',
      nicheName: 'Marbles & Granites',
      name: 'Showroom Digital Presence Intro',
      subject: 'Quick idea to bring more showroom inquiries to {{company}}',
      bodyHtml:
        '<p>Hi {{name}},</p>' +
        '<p>I noticed <strong>{{company}}</strong> while researching leading {{niche}} businesses in your area. We help showrooms attract high-intent buyers through clean websites and consistent Instagram/search presence.</p>' +
        '<p>Would you be open to a quick 10-minute chat this week to see how we can help drive more walk-ins and inquiries?</p>' +
        '<p>Best regards,<br/><strong>{{senderName}}</strong><br/>Verde Labs</p>',
      fileName: 'starter-marble-intro.html'
    },
    {
      id: 'TPL-TILES-1',
      nicheId: 'NICHE-TILES',
      nicheName: 'Tiles & Sanitary',
      name: 'Catalog & Lead Funnel Pitch',
      subject: 'Helping {{company}} convert more project inquiries',
      bodyHtml:
        '<p>Hi {{name}},</p>' +
        '<p>I came across <strong>{{company}}</strong> in the {{niche}} space and wanted to reach out briefly. At Verde Labs, we build fast digital catalogs and lead systems tailored for tile and sanitaryware showrooms.</p>' +
        '<p>Happy to share 2–3 quick ideas tailored to your catalog if you are interested.</p>' +
        '<p>Warm regards,<br/><strong>{{senderName}}</strong><br/>Verde Labs</p>',
      fileName: 'starter-tiles-pitch.html'
    }
  ];

  function getSupabaseConfig() {
    const cfg = window.VERDE_SUPABASE_CONFIG || {};
    return {
      url: cfg.url || 'https://jsabkdspqhfuaievmwie.supabase.co',
      anonKey: cfg.anonKey || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
    };
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readArr(key) {
    try {
      const raw = (window._verdeMemoryStorage && window._verdeMemoryStorage[key]) || localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function writeArr(key, list) {
    const json = JSON.stringify(list);
    window._verdeMemoryStorage = window._verdeMemoryStorage || {};
    window._verdeMemoryStorage[key] = json;
    try { localStorage.setItem(key, json); } catch (e) { }
  }

  function readTombstones() {
    try {
      const parsed = JSON.parse(localStorage.getItem(TOMBSTONE_KEY) || '[]');
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (e) { return new Set(); }
  }

  function readStorageWithFallback(key, starterFallback) {
    const existing = readArr(key);
    const tombstones = readTombstones();
    if (existing.length > 0) {
      return existing.filter(item => item && !item.isDeleted && !tombstones.has(item.id));
    }
    if (starterFallback && starterFallback.length) {
      const seeded = starterFallback.filter(item => !tombstones.has(item.id)).map(x => Object.assign({}, x));
      writeArr(key, seeded);
      return seeded;
    }
    return [];
  }

  function ensureStarterWebDevSeed() {
    try {
      const tombstones = readTombstones();
      const rawNiches = readArr(NICHES_KEY);
      if (rawNiches.length > 0 && !tombstones.has('NICHE-WEBDEV') &&
          !rawNiches.some(n => n && (n.id === 'NICHE-WEBDEV' || String(n.name || '').toLowerCase() === 'website development'))) {
        rawNiches.unshift(Object.assign({}, STARTER_NICHES[0]));
        writeArr(NICHES_KEY, rawNiches);
      }
      const rawTpls = readArr(TEMPLATES_KEY);
      if (rawTpls.length > 0) {
        let changed = false;
        if (!tombstones.has('TPL-WEBDEV-INBOX-1') && !rawTpls.some(t => t && t.id === 'TPL-WEBDEV-INBOX-1')) {
          rawTpls.unshift(Object.assign({}, STARTER_TEMPLATES[1]));
          changed = true;
        }
        if (!tombstones.has('TPL-WEBDEV-GENERAL-1') && !rawTpls.some(t => t && t.id === 'TPL-WEBDEV-GENERAL-1')) {
          rawTpls.unshift(Object.assign({}, STARTER_TEMPLATES[0]));
          changed = true;
        }
        if (changed) writeArr(TEMPLATES_KEY, rawTpls);
      }
    } catch (e) { }
  }

  function getNiches() { return readStorageWithFallback(NICHES_KEY, STARTER_NICHES); }
  function getTemplates() { return readStorageWithFallback(TEMPLATES_KEY, STARTER_TEMPLATES); }
  function getLogs() { return readArr(LOGS_KEY).filter(item => item && !item.isDeleted); }

  function applyTokens(text, ctx) {
    const companyVal = ctx.company || 'your agency';
    const nameVal = ctx.name || 'there';
    const senderVal = ctx.senderName || getCurrentSenderName();
    const nicheVal = ctx.niche || 'your industry';
    const locationVal = (ctx.location || '').trim();
    let out = String(text || '')
      .replace(/\{\{\s*name\s*\}\}|\[(?:Recipient\s+)?Name\]/gi, nameVal)
      .replace(/\{\{\s*firstName\s*\}\}/gi, nameVal.split(' ')[0])
      .replace(/\{\{\s*company\s*\}\}|\[(?:Agency|Company)(?:\s+Name)?\]/gi, companyVal)
      .replace(/\{\{\s*niche\s*\}\}|\[Niche\]/gi, nicheVal)
      .replace(/\{\{\s*senderName\s*\}\}|\[(?:Your|Sender)\s+Name\]/gi, senderVal);
    if (locationVal) {
      out = out
        .replace(/\{\{\s*location\s*\}\}|\[(?:Location|City|Area)\]/gi, locationVal)
        .replace(/\bBusiness Bay(?:,\s*Dubai)?\b/gi, locationVal);
    }
    return out;
  }

  function formatInlineMarkdownHtml(line) {
    return esc(line)
      .replace(/\*\*([\s\S]+?)\*\*/g, '<strong style="font-weight:700;color:#111827;">$1</strong>');
  }

  function formatEmailContentHtml(rawBody) {
    const str = String(rawBody || '').trim();
    if (!str) return '';
    if (/<[a-z][\s\S]*>/i.test(str)) return str;

    const blocks = str.replace(/\r\n/g, '\n').split(/\n{2,}/);
    const total = blocks.length;

    return blocks.map((block, idx) => {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length === 0) return '';

      if (idx === 0 && lines.length === 1 && /^(hello|hi|hey|dear)\b/i.test(lines[0])) {
        return `<p style="margin:0 0 20px 0;font-size:15px;font-weight:700;line-height:1.5;color:#111827;">${esc(lines[0].replace(/\*\*/g, ''))}</p>`;
      }

      const isBulletBlock = lines.every(l => /^[-•*]\s+/.test(l));
      if (isBulletBlock) {
        const items = lines.map(l => `<li style="margin:0 0 8px 0;color:#1F2937;">${formatInlineMarkdownHtml(l.replace(/^[-•*]\s+/, ''))}</li>`).join('');
        return `<ul style="margin:0 0 18px 0;padding-left:20px;font-size:14px;line-height:1.65;color:#1F2937;">${items}</ul>`;
      }

      const isClosing = idx >= total - 2 && (
        /^(warm|kind|best)\s+regards|sincerely|thanks|cheers/i.test(lines[0]) ||
        (idx === total - 1 && lines.length <= 4 && lines.some(l => /verde\s*labs/i.test(l)))
      );
      if (isClosing) {
        const formattedLines = lines.map((l, lIdx) => {
          const clean = l.replace(/\*\*/g, '');
          const isBrandOrLast = /verde\s*labs/i.test(clean) || (lines.length > 1 && lIdx === lines.length - 1);
          return isBrandOrLast
            ? `<strong style="font-weight:700;color:#111827;">${esc(clean)}</strong>`
            : formatInlineMarkdownHtml(l);
        }).join('<br/>');
        const mb = idx === total - 1 ? '0' : '14px';
        return `<p style="margin:0 0 ${mb} 0;font-size:14px;line-height:1.65;color:#1F2937;">${formattedLines}</p>`;
      }

      const mb = idx === total - 1 ? '0' : '16px';
      return `<p style="margin:0 0 ${mb} 0;font-size:14px;line-height:1.68;color:#1F2937;">${lines.map(formatInlineMarkdownHtml).join('<br/>')}</p>`;
    }).join('');
  }

  function buildBrandedCardTable(innerContentHtml, contactEmail) {
    const emailAddr = contactEmail || 'info@verdelabs.in';
    const domainUrl = 'https://verdelabs.in';
    return `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F3F4F6;width:100%;margin:0;padding:26px 14px;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <tr>
    <td align="center" style="padding:0;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;width:100%;background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:4px;overflow:hidden;">
        <tr>
          <td style="padding:36px 40px 34px 40px;background-color:#FFFFFF;color:#1F2937;text-align:left;">
            ${innerContentHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:24px 40px;background-color:#004493;color:#FFFFFF;text-align:left;">
            <p style="margin:0 0 8px 0;font-size:13.5px;line-height:1.55;color:#FFFFFF;">
              To talk to us, drop an email to <a href="mailto:${esc(emailAddr)}" style="color:#FFFFFF;text-decoration:underline;font-weight:600;">${esc(emailAddr)}</a>
            </p>
            <p style="margin:0;font-size:12px;line-height:1.5;color:rgba(255,255,255,0.88);">
              &copy; ${new Date().getFullYear()} Verde Labs &middot; <a href="${domainUrl}" style="color:#FFFFFF;text-decoration:none;font-weight:600;">verdelabs.in</a> &middot; All rights reserved.
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim();
  }

  function renderBrandedEmailHtml(rawBody) {
    const str = String(rawBody || '').trim();
    if (!str) return '';
    if (/<!doctype|<html/i.test(str)) return str;
    const contactEmail = activeIsCustomDomain ? `info@${activeSenderDomain}` : 'info@verdelabs.in';
    const cardHtml = buildBrandedCardTable(formatEmailContentHtml(str), contactEmail);
    return `<!DOCTYPE html><html><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head><body style="margin:0;padding:0;background-color:#F3F4F6;">${cardHtml}</body></html>`;
  }

  function renderBrandedPreviewHtml(rawBody) {
    const str = String(rawBody || '').trim();
    if (!str) return '';
    if (/<!doctype|<html/i.test(str)) return str;
    const contactEmail = activeIsCustomDomain ? `info@${activeSenderDomain}` : 'info@verdelabs.in';
    return buildBrandedCardTable(formatEmailContentHtml(str), contactEmail);
  }

  function renderPlainTextBody(rawBody) {
    const str = String(rawBody || '').trim();
    if (!str) return '';
    return str
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n')
      .replace(/<\s*li[^>]*>/gi, '- ')
      .replace(/<[^>]+>/g, '')
      .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
      .split('\n')
      .map(line => line.replace(/[ \t]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function analyzeDeliverability(subject, body, plainTextOnly) {
    const warnings = [];
    const combined = `${subject}\n${body}`;
    if (/\bfree\b|no upfront payment|no obligation|pay absolutely nothing|100%\s*free|guaranteed|act now|limited time/i.test(combined)) {
      warnings.push('Promotional trigger words found ("Free", "no obligation", "no upfront payment", "pay absolutely nothing") — Gmail often routes these to Spam on new accounts.');
    }
    const urlMatches = body.match(/https?:\/\/[^\s<]+/gi) || [];
    if (urlMatches.length > 0) {
      if (!activeIsCustomDomain) {
        warnings.push('Contains an external URL in the first email. From a @gmail.com sender, cold links strongly increase Spam risk — consider removing the link until they reply.');
      } else if (urlMatches.some(u => !u.toLowerCase().includes(activeSenderDomain))) {
        warnings.push(`Contains an external link to a domain different from @${activeSenderDomain}.`);
      }
    }
    if (/\*\*/.test(body) && plainTextOnly) {
      warnings.push('Markdown **bold** markers will be stripped in Plain Text mode — enable Branded Card Layout to style bold text.');
    }
    if (/\bVERDE LABS\b/.test(body)) {
      warnings.push('Avoid all-caps company names ("VERDE LABS") — "Verde Labs" looks more personal.');
    }
    if (/\[[^\]]+\]|\{\{[^}]+\}\}/.test(combined)) {
      warnings.push('Unreplaced placeholder token detected (check Company / Agency Name, Location, or Recipient Name).');
    }
    return warnings;
  }

  function getCurrentSenderName() {
    try {
      const u = window.VERDE_SESSION && window.VERDE_SESSION.getUser && window.VERDE_SESSION.getUser();
      if (u && u.name) return u.name;
    } catch (e) { }
    return 'Shahim';
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function normalizeSubject(subj) {
    return String(subj || '').replace(/^(re|fwd|fw)\s*:\s*/gi, '').trim().toLowerCase();
  }

  /* ── Datas Contacts Extraction (shared with Compose) ── */
  function datasCellText(cell) {
    if (cell == null) return '';
    if (typeof cell === 'object' && !Array.isArray(cell)) return String(cell.v == null ? '' : cell.v).trim();
    return String(cell).trim();
  }

  function loadDatasWorkbooks() {
    const deletedSet = new Set([].concat(readArr(TOMBSTONE_KEY), readArr('verde_datas_deleted_ids')));
    let list = readArr(DATAS_KEY).filter(w => w && w.id && !w.isDeleted && !deletedSet.has(w.id));
    if (Array.isArray(window.VERDE_DATAS_SEEDS)) {
      const existingIds = new Set(list.map(w => w.id));
      window.VERDE_DATAS_SEEDS.forEach(s => {
        if (s && s.id && !existingIds.has(s.id) && !deletedSet.has(s.id)) {
          list.push(s);
        }
      });
    }
    return list;
  }

  function detectSheetColumns(headerRow) {
    const cols = { email: -1, company: -1, name: -1, location: -1, category: -1, doneBy: -1, score: 0 };
    if (!Array.isArray(headerRow)) return cols;
    headerRow.forEach((cell, idx) => {
      const h = datasCellText(cell).toLowerCase();
      if (!h || h.length > 40) return;
      if (cols.email === -1 && (h === 'email' || h === 'e-mail' || h === 'mail' || h.includes('email address') || h.includes('mail id'))) {
        cols.email = idx; cols.score++;
      } else if (cols.company === -1 && (h === 'business name' || h === 'company' || h === 'company name' || h === 'agency' || h === 'client' || h === 'client name' || h.includes('business') || h.includes('organization'))) {
        cols.company = idx; cols.score++;
      } else if (cols.name === -1 && !h.includes('contacted') && !h.includes('done by') && (h === 'name' || h === 'contact' || h === 'contact person' || h === 'contact name' || h === 'recipient' || h === 'owner' || h === 'full name')) {
        cols.name = idx; cols.score++;
      } else if (cols.location === -1 && (h === 'location' || h === 'address' || h === 'city' || h === 'area' || h === 'region')) {
        cols.location = idx; cols.score++;
      } else if (cols.category === -1 && (h === 'category' || h === 'niche' || h === 'industry' || h === 'sector')) {
        cols.category = idx; cols.score++;
      } else if (cols.doneBy === -1 && (h === 'done by' || h === 'contacted by' || h === 'assigned' || h === 'assigned to' || h === 'owner' || h.includes('salesperson') || h.includes('sent by') || h === 'rep')) {
        cols.doneBy = idx; cols.score++;
      }
    });
    return cols;
  }

  function normalizeRegionLocation(raw) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    const low = s.toLowerCase();

    // UAE Emirates -> "<Emirate>, UAE"
    const uaeEmirates = [
      ['abu dhabi', 'Abu Dhabi'],
      ['abudhabi', 'Abu Dhabi'],
      ['dubai', 'Dubai'],
      ['sharjah', 'Sharjah'],
      ['ajman', 'Ajman'],
      ['umm al quwain', 'Umm Al Quwain'],
      ['ras al khaimah', 'Ras Al Khaimah'],
      ['fujairah', 'Fujairah'],
      ['al ain', 'Al Ain']
    ];
    for (let i = 0; i < uaeEmirates.length; i++) {
      if (low.includes(uaeEmirates[i][0])) return uaeEmirates[i][1] + ', UAE';
    }
    if (/\b(uae|united arab emirates)\b/i.test(s)) return 'UAE';

    // GCC & major regions
    const regionMap = [
      [/\briyadh\b/i, 'Riyadh, Saudi Arabia'],
      [/\bjeddah\b/i, 'Jeddah, Saudi Arabia'],
      [/\bdammam\b/i, 'Dammam, Saudi Arabia'],
      [/\b(saudi arabia|ksa)\b/i, 'Saudi Arabia'],
      [/\bdoha\b/i, 'Doha, Qatar'],
      [/\bqatar\b/i, 'Qatar'],
      [/\bmuscat\b/i, 'Muscat, Oman'],
      [/\boman\b/i, 'Oman'],
      [/\bmanama\b/i, 'Manama, Bahrain'],
      [/\bbahrain\b/i, 'Bahrain'],
      [/\bkuwait\b/i, 'Kuwait']
    ];
    for (let i = 0; i < regionMap.length; i++) {
      if (regionMap[i][0].test(s)) return regionMap[i][1];
    }

    // Indian States
    const inStates = ['Kerala','Karnataka','Maharashtra','Tamil Nadu','Telangana','Andhra Pradesh','Delhi','Gujarat','Rajasthan','Uttar Pradesh','West Bengal','Punjab','Haryana','Goa'];
    for (let i = 0; i < inStates.length; i++) {
      if (new RegExp('\\b' + inStates[i] + '\\b', 'i').test(s)) return inStates[i] + ', India';
    }

    // Generic multi-part address: strip street/building/floor/unit/digits and keep last 2 region parts (State, Country)
    const detailRe = /\b(st|street|road|rd|ave|avenue|tower|floor|office|suite|unit|shop|mall|building|bldg|zone|block|plot|sector|near|opp|opposite|behind|p\.?o\.?\s*box|ground|level|flat|room|apt)\b|\d+/i;
    const parts = s.split(/\s*(?:,|\s-\s)\s*/).map(p => p.trim()).filter(Boolean);
    const cleanParts = parts.filter(p => !detailRe.test(p) && p.length <= 36);
    if (cleanParts.length >= 2) return cleanParts.slice(-2).join(', ');
    if (cleanParts.length === 1) return cleanParts[0];
    return parts.slice(-2).join(', ');
  }

  function extractDatasContacts(workbookId) {
    const workbooks = loadDatasWorkbooks();
    const contacts = [];
    const seen = new Set();

    workbooks.forEach(wb => {
      if (workbookId && workbookId !== 'all' && wb.id !== workbookId) return;
      (Array.isArray(wb.sheets) ? wb.sheets : []).forEach(sh => {
        const rows = Array.isArray(sh.rows) ? sh.rows : [];
        if (rows.length === 0) return;
        let startRow = 0;
        let cols = { email: -1, company: -1, name: -1, location: -1, category: -1, doneBy: -1, score: 0 };
        if (Array.isArray(sh.headers) && sh.headers.length > 0) {
          cols = detectSheetColumns(sh.headers);
        } else {
          for (let r = 0; r < Math.min(5, rows.length); r++) {
            const det = detectSheetColumns(rows[r]);
            if (det.score >= 2 || det.email !== -1) {
              cols = det;
              startRow = r + 1;
              break;
            }
          }
        }
        for (let r = startRow; r < rows.length; r++) {
          const row = rows[r];
          if (!Array.isArray(row)) continue;
          let email = cols.email !== -1 ? datasCellText(row[cols.email]) : '';
          let emailColUsed = cols.email;
          if (!EMAIL_RE.test(email)) {
            email = '';
            for (let c = 0; c < row.length; c++) {
              const txt = datasCellText(row[c]);
              if (EMAIL_RE.test(txt)) { email = txt; emailColUsed = c; break; }
            }
          }
          if (!email || !EMAIL_RE.test(email)) continue;
          const emailLower = email.toLowerCase();
          const key = (workbookId && workbookId !== 'all') ? (wb.id + '|' + emailLower) : emailLower;
          if (seen.has(key)) continue;
          seen.add(key);

          let company = cols.company !== -1 ? datasCellText(row[cols.company]) : '';
          let name = cols.name !== -1 ? datasCellText(row[cols.name]) : '';
          const rawLocation = cols.location !== -1 ? datasCellText(row[cols.location]) : '';
          const location = normalizeRegionLocation(rawLocation);
          const category = cols.category !== -1 ? datasCellText(row[cols.category]) : '';
          const doneBy = cols.doneBy !== -1 ? datasCellText(row[cols.doneBy]) : '';
          if (!company && !name) {
            for (let c = 0; c < row.length; c++) {
              if (c === emailColUsed) continue;
              const txt = datasCellText(row[c]);
              if (txt && txt.toLowerCase() !== 'not available' && !/^\+?\d[\d\s\-()]{5,}$/.test(txt)) {
                company = txt; break;
              }
            }
          }
          contacts.push({
            workbookId: wb.id,
            workbookName: wb.title || wb.name || 'Sheet',
            email,
            company: company || name || '',
            name: name || company || '',
            location,
            category,
            doneBy
          });
        }
      });
    });
    return contacts;
  }

  /* ── Target Client Lookup + Auto-Convert to Lead ── */
  function buildTargetProspectMap() {
    const map = {};
    extractDatasContacts('all').forEach(c => {
      if (c.email) map[c.email.toLowerCase()] = c;
    });
    readArr(LOGS_KEY).forEach(log => {
      if (!log || !log.toEmail) return;
      const em = String(log.toEmail).trim().toLowerCase();
      if (!map[em]) {
        map[em] = {
          email: log.toEmail,
          company: log.company || log.toName || '',
          name: log.toName || log.company || '',
          location: log.location || '',
          nicheName: log.nicheName || ''
        };
      }
    });
    return map;
  }

  function inferMailNicheTitle(msg, prospectHint, existing) {
    const rawNiche = (prospectHint && prospectHint.nicheName) || '';
    const srcMatch = existing && existing.source ? String(existing.source).match(/\(([^)]+)\)/) : null;
    const hintStr = [
      rawNiche,
      srcMatch ? srcMatch[1] : '',
      msg && msg.subject ? msg.subject : '',
      msg && msg.snippet ? msg.snippet : ''
    ].join(' ').toLowerCase();

    if (/social media|\bsmm\b|instagram|reel|content calendar/.test(hintStr)) return 'SMM';
    if (/\bbranding\b|\blogo\b|brand identity|brandbook/.test(hintStr)) return 'Branding';
    if (/\bseo\b|search engine/.test(hintStr)) return 'SEO';
    if (/website|web dev|web design|web app|landing page/.test(hintStr)) return 'Website';
    if (/mobile app|\bapp dev|\bios\b|\bandroid\b/.test(hintStr)) return 'App Development';
    if (/brochure|flyer|graphic|poster/.test(hintStr)) return 'Design';
    if (rawNiche) return rawNiche;
    if (srcMatch && srcMatch[1]) return srcMatch[1];
    return 'Mail Inquiry';
  }

  function appendMailSubjectToNotes(existingNotes, cleanSubj, fromEmail, snippet) {
    const subjectLine = `Mail Subject: ${cleanSubj}`;
    if (Array.isArray(existingNotes)) {
      const hasSubj = existingNotes.some(n => n && typeof n.text === 'string' && n.text.includes('Mail Subject:'));
      if (hasSubj) return existingNotes;
      return [{
        id: 'NOTE-' + Date.now(),
        text: `${subjectLine}\nReply from ${fromEmail}: "${snippet || ''}"`,
        author: getCurrentSenderName(),
        date: new Date().toISOString()
      }].concat(existingNotes);
    }
    const baseStr = typeof existingNotes === 'string' ? existingNotes.trim() : '';
    if (baseStr.includes('Mail Subject:')) return baseStr;
    return baseStr ? `${subjectLine}\n${baseStr}` : subjectLine;
  }

  function getTeamMembersList() {
    const raw = readArr('verde_os_team_employees').filter(e => e && !e.isDeleted && e.status !== 'Inactive');
    if (raw.length > 0) return raw;
    return [
      { id: 'EMP-001', name: 'Shahim', email: 'shahim091@gmail.com' },
      { id: 'EMP-002', name: 'Rahan Kv', email: 'rahan@verdelabs.in' },
      { id: 'EMP-003', name: 'Midhul Binsal', email: 'midhul@verdelabs.in' }
    ];
  }

  function matchTeamMemberByName(candidate) {
    const q = String(candidate || '').replace(/[.,!?:;"'<>]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!q || q.length < 2) return '';
    if (['verde labs', 'verdelabs', 'info', 'team', 'admin', 'support', 'sales', 'unassigned', 'verde'].includes(q)) return '';
    const members = getTeamMembersList();
    // 1. Exact full name or email match
    for (const m of members) {
      const mName = String(m.name || '').trim().toLowerCase();
      const mEmail = String(m.email || '').trim().toLowerCase();
      if (mName && mName === q) return m.name;
      if (mEmail && mEmail === q) return m.name;
    }
    // 2. First name / token match (e.g. "shahim" -> "Shahim KP", "rahan" -> "Rahan Kv")
    const qTokens = q.split(/\s+/).filter(t => t.length >= 3);
    for (const m of members) {
      const mName = String(m.name || '').trim().toLowerCase();
      const mTokens = mName.split(/\s+/).filter(t => t.length >= 3);
      for (const qt of qTokens) {
        if (mTokens.some(mt => mt === qt || (qt.length >= 4 && (mt.startsWith(qt) || qt.startsWith(mt))))) {
          return m.name;
        }
      }
      if (q.length >= 3 && (mName.includes(q) || (mTokens[0] && q.includes(mTokens[0])))) {
        return m.name;
      }
    }
    return '';
  }

  function extractSignoffMember(text) {
    if (!text) return '';
    // Normalize HTML linebreaks and concatenated company footers (e.g. "Best regards,Shahim KPVerde Labs")
    const normalized = String(text)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/(Best regards|Warm regards|Kind regards|Regards|Thanks & regards|Thanks and regards|Thanks|Thank you|Sincerely|Cheers|Best|Warmly)[,:\s]*/gi, '\n$1\n')
      .replace(/\s*(Verde\s*Labs)\b/gi, '\n$1')
      .replace(/\r\n/g, '\n');

    const lines = normalized.split('\n').map(l => l.trim()).filter(Boolean);
    const signoffRe = /^(best regards|warm regards|kind regards|regards|thanks & regards|thanks and regards|thanks|thank you|sincerely|cheers|yours truly|sent by|best|warmly)[,:\s]*$/i;
    for (let i = 0; i < lines.length; i++) {
      if (signoffRe.test(lines[i])) {
        for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
          const cand = lines[j];
          if (!cand || /^verde\s*labs/i.test(cand) || /@|https?:|\.com|\.in|\.ae|\+?\d{5,}/i.test(cand)) continue;
          const hit = matchTeamMemberByName(cand);
          if (hit) return hit;
        }
      }
    }
    return '';
  }

  function extractFromHeadersMember(text) {
    if (!text) return '';
    const hdrMatches = String(text).matchAll(/(?:From:|On\s+[^<\r\n]+,\s*)["']?([^"<\r\n]{2,50})["']?\s*<(?:info@verdelabs\.in|verdelabs\.ai@gmail\.com)>/gi);
    for (const hm of hdrMatches) {
      if (hm && hm[1]) {
        const hit = matchTeamMemberByName(hm[1]);
        if (hit) return hit;
      }
    }
    return '';
  }

  function resolveMailSalesperson(msg, prospectHint, existingLead) {
    const targetEmail = String((msg && msg.fromEmail) || (existingLead && existingLead.email) || '').trim().toLowerCase();
    // 1. Check outbound messages (Sent IMAP + Cold Mail Logs) sent to this client
    if (targetEmail) {
      const mailOutbound = readArr(MAIL_KEY)
        .filter(m => m && !m.isDeleted && m.direction === 'outbound' && String(m.toEmail || '').trim().toLowerCase() === targetEmail)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      for (const om of mailOutbound) {
        const fromHeader = matchTeamMemberByName(om.fromName || '');
        if (fromHeader) return fromHeader;
        const fromBody = extractSignoffMember(om.bodyText || om.snippet || '');
        if (fromBody) return fromBody;
        const fromQuotedHdr = extractFromHeadersMember(om.bodyText || '');
        if (fromQuotedHdr) return fromQuotedHdr;
      }

      const logs = readArr(LOGS_KEY)
        .filter(l => l && l.status === 'Sent' && String(l.toEmail || '').trim().toLowerCase() === targetEmail)
        .sort((a, b) => String(b.sentAt || b.createdAt || '').localeCompare(String(a.sentAt || a.createdAt || '')));
      for (const lg of logs) {
        const fromLogSender = matchTeamMemberByName(lg.sentBy || lg.createdBy || '');
        if (fromLogSender) return fromLogSender;
        const fromLogBody = extractSignoffMember(lg.bodyPreview || '');
        if (fromLogBody) return fromLogBody;
      }
    }

    // 2. Check quoted original messages inside the client's reply body
    if (msg && (msg.bodyText || msg.bodyHtml)) {
      const rawReply = (msg.bodyText || '') + '\n' + (msg.bodyHtml || '');
      const fromHdr = extractFromHeadersMember(rawReply);
      if (fromHdr) return fromHdr;
      const fromQuoted = extractSignoffMember(rawReply);
      if (fromQuoted) return fromQuoted;
    }

    // 3. Check Datas "Done by" / "Contacted By" / "Salesperson"
    if (prospectHint && prospectHint.doneBy) {
      const hitDatas = matchTeamMemberByName(prospectHint.doneBy);
      if (hitDatas) return hitDatas;
    }

    // 4. Check existing CRM lead history (e.g. "Lead Created" activity author or notes)
    if (existingLead) {
      const acts = Array.isArray(existingLead.activities) ? existingLead.activities : [];
      const createdActs = acts.filter(a => a && /lead created|cold mail|email|sent/i.test(String(a.action || '') + ' ' + String(a.details || '')));
      for (const a of createdActs.concat(acts)) {
        if (a && a.user) {
          const hitAct = matchTeamMemberByName(a.user);
          if (hitAct) return hitAct;
        }
      }
      if (existingLead.notes) {
        const noteText = Array.isArray(existingLead.notes)
          ? existingLead.notes.map(n => (n && n.text) || '').join('\n')
          : String(existingLead.notes);
        const hitNote = extractSignoffMember(noteText);
        if (hitNote) return hitNote;
      }
    }

    return '';
  }

  function reconcileUnassignedMailLeads(prospectMap) {
    if (!window.VerdeServices || !window.VerdeServices.Crm || typeof window.VerdeServices.Crm.updateLead !== 'function') {
      return Promise.resolve();
    }
    const pMap = prospectMap || buildTargetProspectMap();
    const inboundByEmail = {};
    readArr(MAIL_KEY).forEach(m => {
      if (!m || m.isDeleted || m.direction === 'outbound' || !m.fromEmail) return;
      const em = String(m.fromEmail).trim().toLowerCase();
      if (!inboundByEmail[em]) inboundByEmail[em] = m;
    });

    return window.VerdeServices.Crm.getLeads().then(leads => {
      const tasks = [];
      (leads || []).forEach(lead => {
        if (!lead || lead.isDeleted || lead.lifecycle === 'Deleted') return;
        const isUnassigned = !lead.assignedTo || String(lead.assignedTo).trim().toLowerCase() === 'unassigned';
        if (!isUnassigned) return;
        const em = String(lead.email || '').trim().toLowerCase();
        const msg = em ? (inboundByEmail[em] || null) : null;
        const hint = em ? (pMap[em] || null) : null;
        const matched = resolveMailSalesperson(msg, hint, lead);
        if (matched) {
          tasks.push(window.VerdeServices.Crm.updateLead(lead.id, {
            assignedTo: matched,
            updatedAt: new Date().toISOString()
          }).catch(() => null));
        }
      });
      return Promise.all(tasks);
    }).catch(() => {});
  }

  function convertMailToCrmLead(msg, prospectHint, silent) {
    if (!msg || !msg.fromEmail || !window.VerdeServices || !window.VerdeServices.Crm) {
      return Promise.resolve(null);
    }
    const emailLower = msg.fromEmail.toLowerCase();
    const cleanSubj = String(msg.subject || 'Mail Inquiry').replace(/^(re|fwd|fw)\s*:\s*/gi, '').trim() || 'Mail Inquiry';
    const company = (prospectHint && prospectHint.company) || msg.fromName || msg.fromEmail.split('@')[0];
    const contactPerson = (prospectHint && prospectHint.name) || msg.fromName || msg.fromEmail.split('@')[0];
    const loc = (prospectHint && prospectHint.location) || '';
    const visibleStages = ['New Lead', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Completed', 'Archived', 'Lost'];

    return window.VerdeServices.Crm.getLeads().then(leads => {
      const existing = (leads || []).find(l => l && !l.isDeleted && l.lifecycle !== 'Deleted' && l.email && l.email.toLowerCase() === emailLower);
      const nicheTitle = inferMailNicheTitle(msg, prospectHint, existing);
      const matchedSalesperson = resolveMailSalesperson(msg, prospectHint, existing);

      if (existing) {
        // If the existing record was a hidden Cold Mail ('Contacted') row, promote it into 'New Lead' so it appears in CRM Sales Pipeline
        if (visibleStages.indexOf(existing.status) === -1 && typeof window.VerdeServices.Crm.updateLead === 'function') {
          return window.VerdeServices.Crm.updateLead(existing.id, {
            status: 'New Lead',
            source: 'Mail Reply',
            priority: 'High',
            company: existing.company || company,
            contactPerson: existing.contactPerson || contactPerson,
            assignedTo: (existing.assignedTo && existing.assignedTo !== 'Unassigned') ? existing.assignedTo : (matchedSalesperson || 'Unassigned'),
            name: nicheTitle,
            mailSubject: cleanSubj,
            notes: appendMailSubjectToNotes(existing.notes, cleanSubj, msg.fromEmail, msg.snippet),
            updatedAt: new Date().toISOString()
          }).then(promoted => {
            updateMailMessage(msg.id, { convertedLeadId: existing.id });
            if (!silent && window.VerdeToast) window.VerdeToast.success(`Promoted to CRM New Lead (${existing.id})`);
            renderAll();
            return promoted || existing;
          });
        }
        // If existing visible lead is Unassigned and we matched a salesperson from the email, assign them automatically
        if ((!existing.assignedTo || existing.assignedTo === 'Unassigned') && matchedSalesperson && typeof window.VerdeServices.Crm.updateLead === 'function') {
          return window.VerdeServices.Crm.updateLead(existing.id, {
            assignedTo: matchedSalesperson,
            updatedAt: new Date().toISOString()
          }).then(updatedLead => {
            updateMailMessage(msg.id, { convertedLeadId: existing.id });
            if (!silent && window.VerdeToast) window.VerdeToast.success(`Assigned lead ${existing.id} to ${matchedSalesperson}`);
            renderAll();
            return updatedLead || existing;
          });
        }
        updateMailMessage(msg.id, { convertedLeadId: existing.id });
        if (!silent && window.VerdeToast) window.VerdeToast.info(`Lead already exists in CRM (${existing.id})`);
        return existing;
      }

      return window.VerdeServices.Crm.createLead({
        name: nicheTitle,
        mailSubject: cleanSubj,
        company: company,
        contactPerson: contactPerson,
        email: msg.fromEmail,
        location: loc,
        assignedTo: matchedSalesperson || 'Unassigned',
        source: 'Mail Reply',
        status: 'New Lead',
        priority: 'High',
        value: 0,
        notes: [{
          id: 'NOTE-' + Date.now(),
          text: `Mail Subject: ${cleanSubj}\nAuto-created from mail reply (${msg.fromEmail}): "${msg.snippet || ''}"`,
          author: getCurrentSenderName(),
          date: new Date().toISOString()
        }]
      }).then(created => {
        if (created && created.id) {
          updateMailMessage(msg.id, { convertedLeadId: created.id });
          if (!silent && window.VerdeToast) window.VerdeToast.success(`Converted to CRM Lead (${created.id})`);
          renderAll();
        }
        return created;
      });
    }).catch(() => null);
  }

  function updateMailMessage(id, patch) {
    const list = readArr(MAIL_KEY);
    let updated = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) {
        list[i] = Object.assign({}, list[i], patch, { updatedAt: new Date().toISOString() });
        updated = list[i];
        break;
      }
    }
    if (updated) writeArr(MAIL_KEY, list);
    return updated;
  }

  function notifyUser(title, body, type) {
    if (window.VerdeServices && window.VerdeServices.Notifications && window.VerdeServices.Notifications.addNotification) {
      window.VerdeServices.Notifications.addNotification(title, body, {
        type: type || 'crm',
        soundType: 'chime',
        url: '/app/mail/index.html'
      });
    }
  }

  /* ── IMAP Sync & Reply Processing ── */
  function syncInbox(manual) {
    if (isSyncing) return Promise.resolve();
    isSyncing = true;
    const icon = document.getElementById('mail-sync-icon');
    const dot = document.getElementById('mail-status-dot');
    const label = document.getElementById('mail-mailbox-label');
    if (icon) icon.classList.add('mail-spinning');

    const { url, anonKey } = getSupabaseConfig();
    const postSync = (folder, limit) => fetch(`${url}/functions/v1/mail-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`
      },
      body: JSON.stringify({ action: 'sync', folder, limit })
    }).then(r => r.json());

    return Promise.all([
      postSync('INBOX', 50),
      postSync('Sent', 150).catch(() => ({ ok: false, messages: [] }))
    ])
      .then(([data, sentData]) => {
        if (!data || !data.ok) {
          throw new Error((data && data.error) || 'Failed to sync mailbox');
        }
        if (dot) dot.classList.add('ok');
        if (label) label.textContent = data.mailbox || 'Connected';
        if (data.mailbox && data.mailbox.includes('@')) {
          activeSenderDomain = data.mailbox.split('@')[1].toLowerCase();
          activeIsCustomDomain = activeSenderDomain !== 'gmail.com';
        }
        const lastSync = document.getElementById('mail-last-sync');
        if (lastSync) lastSync.textContent = 'Synced ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

        const existingList = readArr(MAIL_KEY);
        const byId = {};
        existingList.forEach(m => { if (m && m.id) byId[m.id] = m; });

        const remoteSent = (sentData && sentData.ok && Array.isArray(sentData.messages)) ? sentData.messages : [];
        const prospectMap = buildTargetProspectMap();
        const sentSubjects = new Set(readArr(LOGS_KEY).map(l => normalizeSubject(l.subject)));
        remoteSent.forEach(s => { if (s && s.subject) sentSubjects.add(normalizeSubject(s.subject)); });
        const sentRecipients = new Set(remoteSent.map(s => String(s.toEmail || '').trim().toLowerCase()).filter(Boolean));
        const newInbound = [];

        remoteSent.concat(data.messages || []).forEach(remote => {
          const prev = byId[remote.id];
          const isInbound = remote.direction !== 'outbound';
          const fromLower = String(remote.fromEmail || '').toLowerCase();
          const prospect = isInbound ? (prospectMap[fromLower] || null) : null;
          const isMatchedReply = isInbound && !remote.isBounce && (
            remote.isReply ||
            Boolean(prospect) ||
            sentRecipients.has(fromLower) ||
            sentSubjects.has(normalizeSubject(remote.subject))
          );

          const merged = Object.assign({}, remote, prev ? {
            convertedLeadId: prev.convertedLeadId || '',
            reminderAt: prev.reminderAt || '',
            reminderNote: prev.reminderNote || '',
            reminderNotified: !!prev.reminderNotified,
            isDeleted: !!prev.isDeleted
          } : {});

          merged.isTargetClient = Boolean(prospect || (isInbound && sentRecipients.has(fromLower)));
          merged.isReply = Boolean(isInbound && (merged.isReply || isMatchedReply));

          if (isInbound && !prev && !merged.isBounce) {
            newInbound.push({ msg: merged, prospect });
          }
          byId[merged.id] = merged;
        });

        const mergedList = Object.values(byId).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        writeArr(MAIL_KEY, mergedList);

        // Process brand new inbound messages: Notify & Remind (for recent unread), & Auto-Convert Target Clients
        const cutoffMs = Date.now() - 48 * 60 * 60 * 1000;
        const convertPromises = newInbound.map(({ msg, prospect }) => {
          const msgTs = msg.date ? new Date(msg.date).getTime() : Date.now();
          const isRecentUnread = !msg.isRead && (!isNaN(msgTs) ? msgTs >= cutoffMs : true);

          if (msg.isTargetClient || msg.isReply) {
            if (isRecentUnread) {
              notifyUser(
                `Mail Reply: ${msg.fromName || msg.fromEmail}`,
                `${msg.subject} — ${msg.snippet || ''}`.slice(0, 140),
                'crm'
              );
              if (!msg.reminderAt) {
                const remDt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
                updateMailMessage(msg.id, {
                  reminderAt: remDt,
                  reminderNote: `Follow up on reply from ${msg.fromName || msg.fromEmail}`,
                  reminderNotified: false
                });
              }
            }
            return convertMailToCrmLead(msg, prospect, true);
          } else if (isRecentUnread) {
            notifyUser(
              `New Email: ${msg.fromName || msg.fromEmail}`,
              `${msg.subject}`,
              'crm'
            );
          }
          return Promise.resolve();
        });

        return Promise.all(convertPromises)
          .then(() => reconcileUnassignedMailLeads(prospectMap))
          .then(() => {
            renderAll();
            if (manual && window.VerdeToast) {
              window.VerdeToast.success(`Synced ${(data.messages || []).length} inbox & ${remoteSent.length} sent messages`);
            }
          });
      })
      .catch(err => {
        if (dot) dot.classList.remove('ok');
        if (label) label.textContent = 'Sync Issue';
        if (manual && window.VerdeToast) window.VerdeToast.error(err.message || 'Inbox sync failed');
      })
      .finally(() => {
        isSyncing = false;
        if (icon) icon.classList.remove('mail-spinning');
      });
  }

  function checkDueReminders() {
    const nowIso = new Date().toISOString();
    const list = readArr(MAIL_KEY);
    let changed = false;
    list.forEach(m => {
      if (!m || m.isDeleted || !m.reminderAt || m.reminderNotified) return;
      if (m.reminderAt <= nowIso) {
        m.reminderNotified = true;
        changed = true;
        notifyUser(
          `Mail Follow-up Reminder`,
          `${m.fromName || m.fromEmail}: ${m.reminderNote || m.subject}`,
          'task'
        );
      }
    });
    if (changed) {
      writeArr(MAIL_KEY, list);
      renderAll();
    }
  }

  function syncRemoteFlag(msg, action, value) {
    if (!msg || !msg.uid) return;
    const { url, anonKey } = getSupabaseConfig();
    fetch(`${url}/functions/v1/mail-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      body: JSON.stringify({ action, folder: msg.folder || 'INBOX', uid: msg.uid, value })
    }).catch(() => { });
  }

  /* ── Unified Messages (Inbox + Sent Logs, deduplicated) ── */
  function getAllMessages() {
    const mailMsgs = readArr(MAIL_KEY).filter(m => m && !m.isDeleted);
    const seenIds = new Set(mailMsgs.map(m => m.id));
    const logs = readArr(LOGS_KEY).filter(l => l && l.status === 'Sent');

    // Enrich IMAP outbound messages with toName/company from Sent logs and track matched logs
    const matchedLogIds = new Set();
    const enrichedMail = mailMsgs.map(m => {
      if (m.direction !== 'outbound') return m;
      const mTo = String(m.toEmail || '').trim().toLowerCase();
      const mSubj = normalizeSubject(m.subject);
      const mTs = m.date ? new Date(m.date).getTime() : 0;
      const hit = logs.find(l => {
        if (m.messageId && l.providerMessageId && m.messageId === l.providerMessageId) return true;
        const lTo = String(l.toEmail || '').trim().toLowerCase();
        if (lTo !== mTo || normalizeSubject(l.subject) !== mSubj) return false;
        const lTs = (l.sentAt || l.createdAt) ? new Date(l.sentAt || l.createdAt).getTime() : 0;
        return !mTs || !lTs || Math.abs(mTs - lTs) <= 10 * 60 * 1000;
      });
      if (hit) {
        matchedLogIds.add(hit.id);
        return Object.assign({}, m, {
          toName: m.toName || hit.toName || '',
          company: m.company || hit.company || '',
          fromName: m.fromName || hit.sentBy || getCurrentSenderName()
        });
      }
      return m;
    });

    const sentOnly = logs
      .filter(l => !matchedLogIds.has(l.id))
      .map(l => ({
        id: 'SENT-' + l.id,
        folder: 'Sent',
        direction: 'outbound',
        fromName: l.sentBy || getCurrentSenderName(),
        fromEmail: 'info@verdelabs.in',
        toEmail: l.toEmail || '',
        toName: l.toName || '',
        company: l.company || '',
        subject: l.subject || '(No Subject)',
        snippet: l.bodyPreview || '',
        bodyText: l.bodyPreview || '',
        date: l.sentAt || l.createdAt || '',
        isRead: true,
        isStarred: false,
        isReply: false,
        isBounce: false,
        isTargetClient: false,
        convertedLeadId: ''
      }))
      .filter(s => !seenIds.has(s.id));

    return enrichedMail.concat(sentOnly).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  function getFilteredMessages() {
    const all = getAllMessages();
    const q = currentQuery.trim().toLowerCase();

    return all.filter(m => {
      if (currentFolder === 'inbox' && (m.direction !== 'inbound' || m.isBounce)) return false;
      if (currentFolder === 'replies' && (m.direction !== 'inbound' || m.isBounce || (!m.isReply && !m.isTargetClient))) return false;
      if (currentFolder === 'sent' && m.direction !== 'outbound') return false;
      if (currentFolder === 'starred' && !m.isStarred) return false;
      if (currentFolder === 'reminders' && !m.reminderAt) return false;
      if (currentFolder === 'bounces' && !m.isBounce) return false;

      if (currentChip === 'unread' && m.isRead) return false;
      if (currentChip === 'leads' && !m.convertedLeadId) return false;

      if (q) {
        const hay = `${m.fromName} ${m.fromEmail} ${m.toEmail} ${m.company} ${m.subject} ${m.snippet}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderFolderBadges() {
    const all = getAllMessages();
    const inboxUnread = all.filter(m => m.direction === 'inbound' && !m.isBounce && !m.isRead).length;
    const repliesCount = all.filter(m => m.direction === 'inbound' && !m.isBounce && (m.isReply || m.isTargetClient)).length;
    const sentCount = all.filter(m => m.direction === 'outbound').length;
    const starredCount = all.filter(m => m.isStarred).length;
    const remCount = all.filter(m => Boolean(m.reminderAt)).length;
    const bounceCount = all.filter(m => m.isBounce).length;

    const setB = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setB('badge-inbox', inboxUnread);
    setB('badge-replies', repliesCount);
    setB('badge-sent', sentCount);
    setB('badge-starred', starredCount);
    setB('badge-reminders', remCount);
    setB('badge-bounces', bounceCount);
    setB('badge-templates', getTemplates().length);
    setB('badge-logs', getLogs().length);
  }

  function renderMessageList() {
    const body = document.getElementById('mail-list-body');
    const titleEl = document.getElementById('mail-list-title');
    if (!body) return;

    const folderLabels = {
      inbox: 'Inbox',
      replies: 'Client Replies',
      sent: 'Sent',
      starred: 'Starred',
      reminders: 'Follow-up Reminders',
      bounces: 'Delivery Bounces'
    };
    if (titleEl) titleEl.textContent = folderLabels[currentFolder] || 'Inbox';

    const items = getFilteredMessages();
    const bulkBar = document.getElementById('mail-bulk-bar');
    const selectModeBtn = document.getElementById('mail-btn-select-mode');
    const selectAllChk = document.getElementById('mail-bulk-select-all');
    const bulkCountEl = document.getElementById('mail-bulk-count');
    const bulkDelBtn = document.getElementById('mail-btn-bulk-delete');
    if (selectModeBtn) selectModeBtn.classList.toggle('active', selectMode);
    if (bulkBar) bulkBar.style.display = selectMode ? 'flex' : 'none';
    if (selectMode) {
      const visibleIds = new Set(items.map(x => x.id));
      Array.from(selectedIds).forEach(sid => { if (!visibleIds.has(sid)) selectedIds.delete(sid); });
      if (bulkCountEl) bulkCountEl.textContent = `${selectedIds.size} selected`;
      if (bulkDelBtn) {
        bulkDelBtn.disabled = selectedIds.size === 0;
        bulkDelBtn.textContent = selectedIds.size > 0 ? `Delete (${selectedIds.size})` : 'Delete';
      }
      if (selectAllChk) {
        selectAllChk.checked = items.length > 0 && selectedIds.size === items.length;
        selectAllChk.indeterminate = selectedIds.size > 0 && selectedIds.size < items.length;
      }
    }

    if (items.length === 0) {
      body.innerHTML = `<div class="mail-empty">No messages in ${esc(folderLabels[currentFolder] || 'this folder')}.</div>`;
      return;
    }

    body.innerHTML = items.map(m => {
      const sender = m.direction === 'outbound'
        ? `To: ${m.toName || m.company || m.toEmail}`
        : (m.fromName || m.fromEmail || 'Unknown');
      const tags = [];
      if (m.isBounce) tags.push('<span class="mail-tag bounce">Bounce</span>');
      else if (m.isReply || m.isTargetClient) tags.push('<span class="mail-tag reply">Reply</span>');
      if (m.convertedLeadId) tags.push(`<span class="mail-tag lead">Lead ${esc(m.convertedLeadId)}</span>`);
      if (m.reminderAt) tags.push('<span class="mail-tag reminder">Reminder</span>');
      if (m.isStarred) tags.push('<span style="color:#F59E0B;font-size:12px;">★</span>');
      const isChecked = selectedIds.has(m.id);

      return `<div class="mail-item${m.isRead ? '' : ' unread'}${m.id === selectedId ? ' active' : ''}${selectMode ? ' select-mode' : ''}" data-id="${esc(m.id)}">
        ${selectMode ? `<input type="checkbox" class="mail-item-check" data-chk-id="${esc(m.id)}"${isChecked ? ' checked' : ''} />` : ''}
        <div class="mail-item-content">
          <div class="mail-item-top">
            <div class="mail-item-sender">
              ${m.isRead ? '' : '<span class="mail-unread-dot"></span>'}
              <span>${esc(sender)}</span>
            </div>
            <span class="mail-item-time">${esc(formatShortDate(m.date))}</span>
          </div>
          <div class="mail-item-subject">${esc(m.subject)}</div>
          <div class="mail-item-snippet">${esc(m.snippet || '')}</div>
          ${tags.length ? `<div class="mail-item-tags">${tags.join('')}</div>` : ''}
        </div>
      </div>`;
    }).join('');

    body.querySelectorAll('.mail-item').forEach(el => {
      el.addEventListener('click', ev => {
        const id = el.getAttribute('data-id');
        if (selectMode) {
          if (selectedIds.has(id)) selectedIds.delete(id);
          else selectedIds.add(id);
          renderMessageList();
          return;
        }
        selectMessage(id);
      });
    });
  }

  function selectMessage(id) {
    selectedId = id;
    const msg = getAllMessages().find(m => m.id === id);
    if (msg && !msg.isRead && msg.direction === 'inbound') {
      updateMailMessage(msg.id, { isRead: true });
      syncRemoteFlag(msg, 'markRead', true);
    }
    renderAll();
  }

  function renderReader() {
    const emptyEl = document.getElementById('mail-reader-empty');
    const contentEl = document.getElementById('mail-reader-content');
    if (!emptyEl || !contentEl) return;

    const all = getAllMessages();
    const msg = all.find(m => m.id === selectedId);
    if (!msg) {
      emptyEl.style.display = 'flex';
      contentEl.style.display = 'none';
      return;
    }

    emptyEl.style.display = 'none';
    contentEl.style.display = 'flex';

    document.getElementById('mail-reader-subject').textContent = msg.subject || '(No Subject)';

    const badges = [];
    if (msg.isBounce) badges.push('<span class="mail-tag bounce">Delivery Failure</span>');
    if (msg.isTargetClient) badges.push('<span class="mail-tag reply">Target Client</span>');
    if (msg.convertedLeadId) badges.push(`<span class="mail-tag lead">CRM Lead: ${esc(msg.convertedLeadId)}</span>`);
    document.getElementById('mail-reader-badges').innerHTML = badges.join('');

    const convertBtn = document.getElementById('mail-act-convert');
    if (convertBtn) {
      if (msg.isBounce || msg.direction === 'outbound') {
        convertBtn.style.display = 'none';
      } else {
        convertBtn.style.display = 'inline-flex';
        convertBtn.textContent = msg.convertedLeadId ? 'View CRM Lead' : 'Convert to Lead';
      }
    }

    const unreadBtn = document.getElementById('mail-act-unread');
    if (unreadBtn) unreadBtn.style.display = msg.direction === 'inbound' ? 'inline-flex' : 'none';

    const starBtn = document.getElementById('mail-act-star');
    if (starBtn) starBtn.textContent = msg.isStarred ? '★ Starred' : '☆ Star';

    const remBanner = document.getElementById('mail-reminder-banner');
    if (remBanner) {
      if (msg.reminderAt) {
        const dtStr = new Date(msg.reminderAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
        remBanner.textContent = `⏰ Follow-up Reminder: ${dtStr}${msg.reminderNote ? ' — ' + msg.reminderNote : ''}`;
        remBanner.style.display = 'block';
      } else {
        remBanner.style.display = 'none';
      }
    }

    // Build thread: all messages sharing normalized subject & counterparty email
    const normSubj = normalizeSubject(msg.subject);
    const counterparty = (msg.direction === 'outbound' ? msg.toEmail : msg.fromEmail).toLowerCase();
    const thread = all.filter(m => {
      if (m.id === msg.id) return true;
      const mCounter = (m.direction === 'outbound' ? m.toEmail : m.fromEmail).toLowerCase();
      return mCounter && counterparty && mCounter === counterparty && normalizeSubject(m.subject) === normSubj;
    }).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

    const threadEl = document.getElementById('mail-thread-list');
    threadEl.innerHTML = thread.map(item => {
      const fromLbl = item.direction === 'outbound' ? `You (${item.fromName || 'Verde Labs'})` : `${item.fromName || item.fromEmail} <${item.fromEmail}>`;
      const toLbl = item.direction === 'outbound' ? `To: ${item.toEmail}` : `To: ${item.toEmail || 'info@verdelabs.in'}`;
      const dtLbl = item.date ? new Date(item.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
      return `<div class="mail-thread-card${item.direction === 'outbound' ? ' outbound' : ''}">
        <div class="mail-thread-meta">
          <div>
            <div class="mail-thread-from">${esc(fromLbl)}</div>
            <div class="mail-thread-to">${esc(toLbl)}</div>
          </div>
          <div class="mail-thread-date">${esc(dtLbl)}</div>
        </div>
        <div class="mail-thread-body">${esc(item.bodyText || item.snippet || '')}</div>
      </div>`;
    }).join('');

    const replyForm = document.getElementById('mail-reply-form');
    const replyToLbl = document.getElementById('mail-reply-to-label');
    if (replyForm) {
      replyForm.style.display = msg.isBounce ? 'none' : 'flex';
      if (replyToLbl) replyToLbl.textContent = counterparty || msg.toEmail || '';
    }
  }

  function renderAll() {
    renderFolderBadges();
    renderMessageList();
    renderReader();
    if (document.getElementById('cm-logs-tbody')) renderLogs();
  }

  /* ── Sending Email & Replies via send-cold-mail Edge Function ── */
  function sendEmailPayload({ toEmail, toName, company, location, subject, bodyRaw, brandedCard, syncCrm, nicheId, nicheName, templateId, templateName, inReplyTo, references, senderNameOverride }) {
    const senderName = senderNameOverride || getCurrentSenderName();
    const ctx = {
      name: toName || 'there',
      company: company || toName || 'your company',
      location: location || '',
      niche: (nicheName && nicheName !== 'All Niches') ? nicheName : 'your industry',
      senderName: senderName
    };
    const resolvedSubject = applyTokens(subject, ctx);
    const resolvedBodyRaw = applyTokens(bodyRaw, ctx);
    const isPlainText = !brandedCard;
    const bodyHtml = isPlainText ? '' : renderBrandedEmailHtml(resolvedBodyRaw);
    const bodyText = renderPlainTextBody(resolvedBodyRaw);

    const { url, anonKey } = getSupabaseConfig();
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
    return fetch(`${url}/functions/v1/send-cold-mail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({
        toEmail,
        toName,
        company,
        subject: resolvedSubject,
        bodyHtml,
        bodyText,
        plainTextOnly: isPlainText,
        fromName: senderName,
        inReplyTo: inReplyTo || '',
        references: references || ''
      })
    })
      .then(r => { if (timer) clearTimeout(timer); return r.json(); })
      .catch(err => {
        if (timer) clearTimeout(timer);
        if (err && err.name === 'AbortError') throw new Error('Mail server timed out (20s). Please retry.');
        throw err;
      })
      .then(res => {
        const now = new Date().toISOString();
        const logs = readArr(LOGS_KEY);
        const ok = Boolean(res && res.ok);
        logs.unshift({
          id: 'CML-' + Date.now(),
          nicheId: nicheId || '',
          nicheName: nicheName || 'Direct Mail',
          templateId: templateId || '',
          templateName: templateName || 'Custom',
          toEmail,
          toName,
          company,
          location: location || '',
          subject: resolvedSubject,
          bodyPreview: bodyText.slice(0, 220),
          status: ok ? 'Sent' : 'Failed',
          error: ok ? '' : ((res && res.error) || 'Delivery error'),
          providerMessageId: (res && res.messageId) || '',
          sentBy: senderName,
          sentAt: now,
          createdAt: now,
          updatedAt: now,
          lastModifiedTimestamp: Date.now()
        });
        writeArr(LOGS_KEY, logs.slice(0, 500));

        if (!ok) {
          renderAll();
          throw new Error((res && res.error) || 'Failed to send email');
        }

        if (syncCrm && window.VerdeServices && window.VerdeServices.Crm) {
          window.VerdeServices.Crm.getLeads().then(leads => {
            const exists = (leads || []).some(l => l.email && l.email.toLowerCase() === toEmail.toLowerCase());
            if (!exists) {
              const matchedSp = matchTeamMemberByName(senderName);
              window.VerdeServices.Crm.createLead({
                name: (nicheName && nicheName !== 'Direct Mail' && nicheName !== 'Mail Reply') ? nicheName : resolvedSubject,
                company: company || toName || toEmail.split('@')[0],
                contactPerson: toName || '',
                email: toEmail,
                location: location || '',
                assignedTo: matchedSp || senderName || '',
                source: `Cold Mail (${nicheName || 'Mail'})`,
                status: 'Contacted',
                priority: 'Medium',
                value: 0,
                notes: `Mail Subject: ${resolvedSubject}\nReached out via Cold Mail (${nicheName || 'General'}).`
              });
            }
          }).catch(() => { });
        }

        renderAll();
        if (typeof refreshColdDatasPicker === 'function') refreshColdDatasPicker();
        return res;
      });
  }

  /* ── Compose Modal + Datas Picker + Templates ── */
  function initComposeModal() {
    const modal = document.getElementById('mail-compose-modal');
    const openBtn = document.getElementById('mail-btn-compose');
    const closeBtn = document.getElementById('mail-compose-close');
    const cancelBtn = document.getElementById('mail-cmp-cancel');
    const form = document.getElementById('mail-compose-form');
    const nicheSel = document.getElementById('mail-cmp-niche');
    const tplSel = document.getElementById('mail-cmp-template');
    const wbSel = document.getElementById('mail-datas-workbook');
    const searchInp = document.getElementById('mail-datas-search');
    const dd = document.getElementById('mail-datas-dropdown');
    const countEl = document.getElementById('mail-datas-count');
    const senderSel = document.getElementById('mail-cmp-sender');

    function populateComposeOptions() {
      if (senderSel) {
        const members = getTeamMembersList();
        const curName = getCurrentSenderName();
        const matchedCur = matchTeamMemberByName(curName);
        senderSel.innerHTML = members.map(m =>
          `<option value="${esc(m.name)}"${(matchedCur && matchedCur === m.name) ? ' selected' : ''}>${esc(m.name)}</option>`
        ).join('');
      }
      const niches = getNiches();
      const tpls = getTemplates();
      if (nicheSel) {
        nicheSel.innerHTML = '<option value="">Direct Email (No Template)</option>' +
          niches.map(n => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('');
      }
      if (tplSel) {
        const nid = nicheSel ? nicheSel.value : '';
        const list = nid ? tpls.filter(t => t.nicheId === nid) : tpls;
        tplSel.innerHTML = '<option value="">Write custom email...</option>' +
          list.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
      }

      if (wbSel) {
        const workbooks = loadDatasWorkbooks();
        const allC = extractDatasContacts('all');
        wbSel.innerHTML = `<option value="all">All Datas Sheets (${allC.length})</option>` +
          workbooks.map(wb => {
            const c = extractDatasContacts(wb.id);
            return c.length ? `<option value="${esc(wb.id)}">${esc(wb.title || wb.name || 'Sheet')} (${c.length})</option>` : '';
          }).join('');
        if (countEl) countEl.textContent = `${allC.length} contacts`;
      }
    }

    function renderDatasList(qStr) {
      if (!dd) return;
      const contacts = extractDatasContacts(wbSel ? wbSel.value : 'all');
      const q = String(qStr || '').trim().toLowerCase();
      const matches = q ? contacts.filter(c =>
        `${c.company} ${c.name} ${c.email} ${c.location} ${c.category}`.toLowerCase().includes(q)
      ) : contacts;
      if (matches.length === 0) {
        dd.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--text-3);text-align:center;">No contacts found in Datas.</div>';
        dd.classList.add('open');
        return;
      }
      const shown = matches.slice(0, 50);
      dd.innerHTML = shown.map((c, idx) => `<div class="mail-datas-item" data-idx="${idx}">
        <div>
          <div class="mail-datas-item-title">${esc(c.company || c.name || c.email)}</div>
          <div class="mail-datas-item-sub">${esc([c.email, c.location].filter(Boolean).join(' • '))}</div>
        </div>
        <span class="mail-tag lead">${esc(c.workbookName)}</span>
      </div>`).join('');
      dd.querySelectorAll('.mail-datas-item').forEach(el => {
        el.addEventListener('mousedown', e => {
          e.preventDefault();
          const c = shown[parseInt(el.getAttribute('data-idx'), 10)];
          if (!c) return;
          document.getElementById('mail-cmp-to').value = c.email || '';
          document.getElementById('mail-cmp-name').value = c.name || '';
          document.getElementById('mail-cmp-company').value = c.company || '';
          document.getElementById('mail-cmp-location').value = c.location || '';
          if (searchInp) searchInp.value = `${c.company || c.name} (${c.email})`;
          dd.classList.remove('open');
        });
      });
      dd.classList.add('open');
    }

    function openCompose() {
      populateComposeOptions();
      if (modal) {
        modal.style.display = 'flex';
        modal.classList.add('active');
      }
    }
    function closeCompose() {
      if (modal) {
        modal.classList.remove('active');
        modal.style.display = 'none';
      }
    }

    if (openBtn) openBtn.addEventListener('click', openCompose);
    if (closeBtn) closeBtn.addEventListener('click', closeCompose);
    if (cancelBtn) cancelBtn.addEventListener('click', closeCompose);
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeCompose(); });
    if (nicheSel) nicheSel.addEventListener('change', () => {
      const tpls = getTemplates();
      const nid = nicheSel.value;
      const list = nid ? tpls.filter(t => t.nicheId === nid) : tpls;
      tplSel.innerHTML = '<option value="">Write custom email...</option>' +
        list.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
    });
    if (tplSel) tplSel.addEventListener('change', () => {
      const t = getTemplates().find(x => x && x.id === tplSel.value);
      if (t) {
        document.getElementById('mail-cmp-subject').value = t.subject || '';
        document.getElementById('mail-cmp-body').value = t.bodyHtml || t.bodyText || '';
      }
    });
    if (searchInp) {
      searchInp.addEventListener('focus', () => renderDatasList(searchInp.value));
      searchInp.addEventListener('input', () => renderDatasList(searchInp.value));
    }
    if (wbSel) wbSel.addEventListener('change', () => renderDatasList(searchInp ? searchInp.value : ''));
    document.addEventListener('click', e => {
      const picker = document.getElementById('mail-datas-picker');
      if (picker && !picker.contains(e.target) && dd) dd.classList.remove('open');
    });

    if (form) {
      form.addEventListener('submit', e => {
        e.preventDefault();
        const btn = document.getElementById('mail-cmp-send');
        const toEmail = document.getElementById('mail-cmp-to').value.trim();
        const subject = document.getElementById('mail-cmp-subject').value.trim();
        const bodyRaw = document.getElementById('mail-cmp-body').value.trim();
        if (!toEmail || !subject || !bodyRaw) return;
        if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }

        const nicheOpt = nicheSel && nicheSel.selectedOptions[0];
        const tplOpt = tplSel && tplSel.selectedOptions[0];
        sendEmailPayload({
          toEmail,
          toName: document.getElementById('mail-cmp-name').value.trim(),
          company: document.getElementById('mail-cmp-company').value.trim(),
          location: document.getElementById('mail-cmp-location').value.trim(),
          subject,
          bodyRaw,
          brandedCard: document.getElementById('mail-cmp-branded').checked,
          syncCrm: document.getElementById('mail-cmp-crm').checked,
          nicheId: nicheSel ? nicheSel.value : '',
          nicheName: nicheOpt && nicheSel.value ? nicheOpt.textContent : 'Direct Mail',
          templateId: tplSel ? tplSel.value : '',
          templateName: tplOpt && tplSel.value ? tplOpt.textContent : '',
          senderNameOverride: senderSel ? senderSel.value : ''
        }).then(() => {
          form.reset();
          if (searchInp) searchInp.value = '';
          closeCompose();
          if (window.VerdeToast) window.VerdeToast.success(`Email sent to ${toEmail}`);
        }).catch(err => {
          if (window.VerdeToast) window.VerdeToast.error(err.message || 'Send failed');
        }).finally(() => {
          if (btn) { btn.disabled = false; btn.textContent = 'Send Email'; }
        });
      });
    }
  }

  /* ── Cold Mail Sub-Views (Composer + Live Preview + Templates & Niches + Delivery Logs) ── */
  function switchMailFolder(folderName) {
    currentFolder = folderName || 'inbox';
    document.querySelectorAll('.mail-folder-btn[data-folder]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-folder') === currentFolder);
    });
    const ws = document.getElementById('mail-workspace');
    const subPane = document.getElementById('mail-subview-pane');
    const isColdView = COLD_SUBVIEWS.has(currentFolder);

    if (ws) ws.classList.toggle('subview-mode', isColdView);
    if (subPane) subPane.style.display = isColdView ? 'block' : 'none';

    if (isColdView) {
      document.querySelectorAll('.mail-subview-section').forEach(sec => {
        sec.classList.toggle('active', sec.id === 'mail-subview-' + currentFolder);
      });
      refreshColdMailUI();
    } else {
      renderMessageList();
      renderReader();
    }
  }

  function populateColdSendAs() {
    const sel = document.getElementById('cm-send-as');
    if (!sel) return;
    const prev = sel.value;
    const members = getTeamMembersList();
    const matchedCur = matchTeamMemberByName(getCurrentSenderName());
    sel.innerHTML = members.map(m =>
      `<option value="${esc(m.name)}">${esc(m.name)}</option>`
    ).join('');
    if (prev && members.some(m => m.name === prev)) {
      sel.value = prev;
    } else if (matchedCur && members.some(m => m.name === matchedCur)) {
      sel.value = matchedCur;
    }
  }

  function getColdComposerSenderName() {
    const sel = document.getElementById('cm-send-as');
    return (sel && sel.value) ? sel.value : getCurrentSenderName();
  }

  function populateNicheDropdowns() {
    const niches = getNiches();
    const composeNiche = document.getElementById('cm-compose-niche');
    const tplNiche = document.getElementById('cm-tpl-niche');
    const tplFilterNiche = document.getElementById('cm-tpl-filter-niche');
    const logsFilterNiche = document.getElementById('cm-logs-filter-niche');

    if (composeNiche) {
      const prevCompose = composeNiche.value;
      let html = '<option value="ALL">All Niches</option>';
      niches.forEach(n => { html += `<option value="${esc(n.id)}">${esc(n.name)}</option>`; });
      composeNiche.innerHTML = html;
      if (prevCompose && Array.from(composeNiche.options).some(o => o.value === prevCompose)) {
        composeNiche.value = prevCompose;
      } else if (niches.length > 0) {
        composeNiche.value = niches[0].id;
      }
    }

    if (tplNiche) {
      const prevTplNiche = tplNiche.value;
      tplNiche.innerHTML = niches.map(n => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('');
      if (prevTplNiche && niches.some(n => n.id === prevTplNiche)) tplNiche.value = prevTplNiche;
    }

    [tplFilterNiche, logsFilterNiche].forEach(sel => {
      if (!sel) return;
      const prev = sel.value || 'ALL';
      let html = '<option value="ALL">All Niches</option>';
      niches.forEach(n => { html += `<option value="${esc(n.id)}">${esc(n.name)}</option>`; });
      sel.innerHTML = html;
      if (Array.from(sel.options).some(o => o.value === prev)) sel.value = prev;
    });
  }

  function populateComposeTemplates(preferredTemplateId) {
    const nicheSel = document.getElementById('cm-compose-niche');
    const tplSel = document.getElementById('cm-compose-template');
    if (!tplSel) return;

    const nicheId = nicheSel ? nicheSel.value : 'ALL';
    const allTemplates = getTemplates();
    const matching = nicheId === 'ALL' ? allTemplates : allTemplates.filter(t => t.nicheId === nicheId);

    if (matching.length === 0) {
      tplSel.innerHTML = '<option value="">No templates uploaded for this niche yet</option>';
      return;
    }

    const prevId = preferredTemplateId || tplSel.value;
    tplSel.innerHTML = '<option value="">-- Choose Uploaded Template --</option>' +
      matching.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${t.fileName ? ` (${esc(t.fileName)})` : ''}</option>`).join('');

    if (prevId && matching.some(t => t.id === prevId)) {
      tplSel.value = prevId;
    } else if (matching.length > 0) {
      tplSel.value = matching[0].id;
    }
    loadSelectedTemplateIntoComposer();
  }

  function loadSelectedTemplateIntoComposer() {
    const tplSel = document.getElementById('cm-compose-template');
    const subjEl = document.getElementById('cm-compose-subject');
    const bodyEl = document.getElementById('cm-compose-body');
    if (!tplSel || !subjEl || !bodyEl) return;

    const tpl = getTemplates().find(t => t.id === tplSel.value);
    if (!tpl) {
      updateColdPreview();
      return;
    }
    subjEl.value = tpl.subject || '';
    let bodyVal = tpl.bodyHtml || tpl.bodyText || '';
    if (tpl.id === 'tpl-webdev-real-estate' || tpl.id === 'tpl-webdev-inbox-safe') {
      bodyVal = bodyVal.replace(/\bBusiness Bay(?:,\s*Dubai)?\b/gi, '[Location]');
    }
    bodyEl.value = bodyVal;
    updateColdPreview();
  }

  function updateColdPreview() {
    const nicheSel = document.getElementById('cm-compose-niche');
    const toEmail = (document.getElementById('cm-to-email') ? document.getElementById('cm-to-email').value : '').trim();
    const toName = (document.getElementById('cm-to-name') ? document.getElementById('cm-to-name').value : '').trim();
    const toCompany = (document.getElementById('cm-to-company') ? document.getElementById('cm-to-company').value : '').trim();
    const toLocation = (document.getElementById('cm-to-location') ? document.getElementById('cm-to-location').value : '').trim();
    const rawSubject = document.getElementById('cm-compose-subject') ? document.getElementById('cm-compose-subject').value : '';
    const rawBody = document.getElementById('cm-compose-body') ? document.getElementById('cm-compose-body').value : '';

    const nicheName = nicheSel && nicheSel.selectedOptions[0] ? nicheSel.selectedOptions[0].textContent : 'General';
    const ctx = {
      name: toName || 'there',
      company: toCompany || 'your company',
      location: toLocation,
      niche: nicheName === 'All Niches' ? 'your industry' : nicheName,
      senderName: getColdComposerSenderName()
    };

    const badge = document.getElementById('cm-preview-niche-badge');
    if (badge) badge.textContent = nicheName;

    const prevTo = document.getElementById('cm-prev-to');
    if (prevTo) prevTo.textContent = toEmail ? (toName ? `${toName} <${toEmail}>` : toEmail) : '—';

    const prevSubj = document.getElementById('cm-prev-subject');
    const mergedSubject = rawSubject ? applyTokens(rawSubject, ctx) : '';
    if (prevSubj) prevSubj.textContent = mergedSubject || '—';

    const isBrandedCard = document.getElementById('cm-branded-card') ? document.getElementById('cm-branded-card').checked : true;
    const isPlainText = !isBrandedCard;
    const mergedRaw = applyTokens(rawBody, ctx);

    const prevBody = document.getElementById('cm-prev-body');
    if (prevBody) {
      if (!mergedRaw) {
        prevBody.classList.remove('branded');
        prevBody.innerHTML = '<div style="color:var(--text-3); font-size:12.5px; padding:14px;">Select a niche and template to preview your email.</div>';
      } else if (isPlainText) {
        prevBody.classList.remove('branded');
        prevBody.innerHTML = `<div style="white-space:pre-wrap;">${esc(renderPlainTextBody(mergedRaw))}</div>`;
      } else {
        prevBody.classList.add('branded');
        prevBody.innerHTML = renderBrandedPreviewHtml(mergedRaw);
      }
    }

    const spamBox = document.getElementById('cm-spam-check');
    if (spamBox) {
      if (!mergedRaw && !mergedSubject) {
        spamBox.className = 'cm-spam-box';
        spamBox.innerHTML = '<strong>Inbox Check:</strong> Write or pick a template to check for Gmail spam triggers.';
      } else {
        const warnings = analyzeDeliverability(mergedSubject, mergedRaw, isPlainText);
        if (warnings.length === 0) {
          spamBox.className = 'cm-spam-box ok';
          spamBox.innerHTML = '<strong>Inbox Check: Clean</strong> — No common spam triggers or cold links detected.';
        } else {
          spamBox.className = 'cm-spam-box warn';
          spamBox.innerHTML = `<strong>Spam Risk (${warnings.length}):</strong><ul>${warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
        }
      }
    }
  }

  function renderNichesList() {
    const wrap = document.getElementById('cm-niches-list');
    if (!wrap) return;
    const niches = getNiches();
    const templates = getTemplates();

    if (niches.length === 0) {
      wrap.innerHTML = '<span style="font-size:12px; color:var(--text-3);">No niches yet. Add one above.</span>';
      return;
    }

    wrap.innerHTML = niches.map(n => {
      const count = templates.filter(t => t.nicheId === n.id).length;
      return `
        <span class="cm-niche-pill">
          <span>${esc(n.name)} <span style="color:var(--text-3); font-weight:500;">(${count})</span></span>
          <button type="button" class="cm-niche-del" data-del-niche="${esc(n.id)}" title="Delete niche" aria-label="Delete ${esc(n.name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
            </svg>
          </button>
        </span>
      `;
    }).join('');

    wrap.querySelectorAll('[data-del-niche]').forEach(btn => {
      btn.addEventListener('click', function () {
        const id = this.getAttribute('data-del-niche');
        const all = readStorageWithFallback(NICHES_KEY, STARTER_NICHES);
        const now = new Date().toISOString();
        const updated = all.map(item => item.id === id ? Object.assign({}, item, { isDeleted: true, updatedAt: now, lastModifiedTimestamp: Date.now() }) : item);
        writeArr(NICHES_KEY, updated);
        try {
          const delIds = readTombstones();
          delIds.add(id);
          localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(Array.from(delIds)));
        } catch (e) { }
        refreshColdMailUI();
        renderFolderBadges();
        if (window.VerdeToast) window.VerdeToast.success('Niche removed');
      });
    });
  }

  function renderTemplatesLibrary() {
    const listEl = document.getElementById('cm-templates-list');
    const countEl = document.getElementById('cm-tpl-library-count');
    if (!listEl) return;

    const filterNiche = document.getElementById('cm-tpl-filter-niche') ? document.getElementById('cm-tpl-filter-niche').value : 'ALL';
    const q = (document.getElementById('cm-tpl-search') ? document.getElementById('cm-tpl-search').value : '').trim().toLowerCase();
    const niches = getNiches();

    let items = getTemplates();
    if (filterNiche && filterNiche !== 'ALL') {
      items = items.filter(t => t.nicheId === filterNiche);
    }
    if (q) {
      items = items.filter(t =>
        (t.name && t.name.toLowerCase().includes(q)) ||
        (t.subject && t.subject.toLowerCase().includes(q)) ||
        (t.nicheName && t.nicheName.toLowerCase().includes(q))
      );
    }

    if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'template' : 'templates'}`;

    if (items.length === 0) {
      listEl.innerHTML = '<div style="padding:24px; text-align:center; font-size:12.5px; color:var(--text-3);">No matching templates. Upload a file or create one on the left.</div>';
      return;
    }

    listEl.innerHTML = items.map(t => {
      const nObj = niches.find(n => n.id === t.nicheId);
      const nicheLabel = nObj ? nObj.name : (t.nicheName || 'General');
      return `
        <div class="cm-tpl-item">
          <div class="cm-tpl-item-top">
            <div style="min-width:0;">
              <div class="cm-tpl-item-title">${esc(t.name)}</div>
              <div class="cm-tpl-item-subj">Subject: ${esc(t.subject || '—')}</div>
            </div>
            <span class="badge badge-primary">${esc(nicheLabel)}</span>
          </div>
          ${t.fileName ? `<div style="font-size:11px; color:var(--text-3);">File: ${esc(t.fileName)}</div>` : ''}
          <div class="cm-tpl-item-actions">
            <button type="button" class="btn btn-sm btn-primary" data-use-tpl="${escapeHtmlAttr(t.id)}">Use in Composer</button>
            <button type="button" class="btn btn-sm btn-secondary" data-edit-tpl="${escapeHtmlAttr(t.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-ghost" data-del-tpl="${escapeHtmlAttr(t.id)}" style="color:var(--danger);">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-use-tpl]').forEach(btn => {
      btn.addEventListener('click', function () {
        const tpl = getTemplates().find(t => t.id === this.getAttribute('data-use-tpl'));
        if (!tpl) return;
        const composeNiche = document.getElementById('cm-compose-niche');
        if (composeNiche && tpl.nicheId) composeNiche.value = tpl.nicheId;
        populateComposeTemplates(tpl.id);
        switchMailFolder('cold-compose');
      });
    });

    listEl.querySelectorAll('[data-edit-tpl]').forEach(btn => {
      btn.addEventListener('click', function () {
        const tpl = getTemplates().find(t => t.id === this.getAttribute('data-edit-tpl'));
        if (!tpl) return;
        document.getElementById('cm-tpl-edit-id').value = tpl.id;
        document.getElementById('cm-tpl-form-title').textContent = 'Edit Template';
        document.getElementById('cm-tpl-niche').value = tpl.nicheId || '';
        document.getElementById('cm-tpl-name').value = tpl.name || '';
        document.getElementById('cm-tpl-subject').value = tpl.subject || '';
        document.getElementById('cm-tpl-body').value = tpl.bodyHtml || tpl.bodyText || '';
        document.getElementById('cm-tpl-filename-hint').textContent = tpl.fileName ? `Current file: ${tpl.fileName}` : '';
      });
    });

    listEl.querySelectorAll('[data-del-tpl]').forEach(btn => {
      btn.addEventListener('click', function () {
        const id = this.getAttribute('data-del-tpl');
        const all = readStorageWithFallback(TEMPLATES_KEY, STARTER_TEMPLATES);
        const now = new Date().toISOString();
        const updated = all.map(item => item.id === id ? Object.assign({}, item, { isDeleted: true, updatedAt: now, lastModifiedTimestamp: Date.now() }) : item);
        writeArr(TEMPLATES_KEY, updated);
        try {
          const delIds = readTombstones();
          delIds.add(id);
          localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(Array.from(delIds)));
        } catch (e) { }
        refreshColdMailUI();
        renderFolderBadges();
        if (window.VerdeToast) window.VerdeToast.success('Template deleted');
      });
    });
  }

  function escapeHtmlAttr(v) { return esc(v); }

  function renderLogs() {
    const logs = getLogs();
    const templates = getTemplates();
    const niches = getNiches();

    const todayPrefix = new Date().toISOString().split('T')[0];
    const sentLogs = logs.filter(l => l.status === 'Sent');
    const sentToday = sentLogs.filter(l => (l.sentAt || '').startsWith(todayPrefix)).length;

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setVal('cm-kpi-sent', sentLogs.length);
    setVal('cm-kpi-today', sentToday);
    setVal('cm-kpi-templates', templates.length);
    setVal('cm-kpi-niches', niches.length);

    const tbody = document.getElementById('cm-logs-tbody');
    if (!tbody) return;

    const fNiche = document.getElementById('cm-logs-filter-niche') ? document.getElementById('cm-logs-filter-niche').value : 'ALL';
    const fStatus = document.getElementById('cm-logs-filter-status') ? document.getElementById('cm-logs-filter-status').value : 'All';
    const q = (document.getElementById('cm-logs-search') ? document.getElementById('cm-logs-search').value : '').trim().toLowerCase();

    let rows = logs.slice().sort((a, b) => new Date(b.sentAt || 0) - new Date(a.sentAt || 0));
    if (fNiche && fNiche !== 'ALL') rows = rows.filter(r => r.nicheId === fNiche);
    if (fStatus && fStatus !== 'All') rows = rows.filter(r => r.status === fStatus);
    if (q) {
      rows = rows.filter(r =>
        (r.toEmail && r.toEmail.toLowerCase().includes(q)) ||
        (r.toName && r.toName.toLowerCase().includes(q)) ||
        (r.company && r.company.toLowerCase().includes(q)) ||
        (r.subject && r.subject.toLowerCase().includes(q))
      );
    }

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--text-3); padding:24px;">No cold mails sent yet.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(r => {
      const dt = r.sentAt ? new Date(r.sentAt).toLocaleString() : '—';
      const badgeCls = r.status === 'Sent' ? 'badge-success' : 'badge-danger';
      return `
        <tr>
          <td style="white-space:nowrap; font-size:11.5px; color:var(--text-2);">${esc(dt)}</td>
          <td>
            <div style="font-weight:600;">${esc(r.toName || r.toEmail)}</div>
            ${r.toName ? `<div style="font-size:11px; color:var(--text-3);">${esc(r.toEmail)}</div>` : ''}
          </td>
          <td>${esc(r.company || '—')}</td>
          <td><span class="badge badge-neutral">${esc(r.nicheName || 'General')}</span></td>
          <td style="font-size:12px;">${esc(r.templateName || 'Custom')}</td>
          <td style="max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${esc(r.subject)}">${esc(r.subject)}</td>
          <td><span class="badge ${badgeCls}" title="${esc(r.error || '')}">${esc(r.status || 'Sent')}</span></td>
        </tr>
      `;
    }).join('');
  }

  function refreshColdDatasPicker() {
    const wbSel = document.getElementById('cm-datas-workbook');
    const countEl = document.getElementById('cm-datas-count');
    if (!wbSel) return;

    const prev = wbSel.value || 'all';
    const workbooks = loadDatasWorkbooks();
    const allContacts = extractDatasContacts('all');

    let opts = `<option value="all">All Datas Sheets (${allContacts.length})</option>`;
    workbooks.forEach(wb => {
      const contacts = extractDatasContacts(wb.id);
      if (contacts.length > 0) {
        opts += `<option value="${esc(wb.id)}">${esc(wb.title || wb.name || 'Sheet')} (${contacts.length})</option>`;
      }
    });
    wbSel.innerHTML = opts;
    if (Array.from(wbSel.options).some(o => o.value === prev)) wbSel.value = prev;

    const selectedCount = extractDatasContacts(wbSel.value).length;
    if (countEl) {
      countEl.textContent = selectedCount === 1 ? '1 contact' : `${selectedCount} contacts`;
    }
    const sendAllBtn = document.getElementById('cm-btn-send-all');
    const sendAllTopBtn = document.getElementById('cm-btn-send-all-top');
    [sendAllBtn, sendAllTopBtn].forEach(b => {
      if (!b) return;
      b.textContent = selectedCount > 0 ? `Send to All in Sheet (${selectedCount})` : 'Send to All in Sheet';
      b.disabled = selectedCount === 0;
    });
  }

  function applyColdDatasContact(contact) {
    if (!contact) return;
    const toEmailEl = document.getElementById('cm-to-email');
    const toNameEl = document.getElementById('cm-to-name');
    const toCompEl = document.getElementById('cm-to-company');
    const toLocEl = document.getElementById('cm-to-location');
    const searchEl = document.getElementById('cm-datas-search');
    const ddEl = document.getElementById('cm-datas-dropdown');

    if (toEmailEl) toEmailEl.value = contact.email || '';
    if (toNameEl) toNameEl.value = contact.name || '';
    if (toCompEl) toCompEl.value = contact.company || '';
    if (toLocEl) toLocEl.value = contact.location || '';
    if (searchEl) searchEl.value = `${contact.company || contact.name} (${contact.email})`;
    if (ddEl) ddEl.classList.remove('open');

    updateColdPreview();
  }

  function renderColdDatasDropdown(queryStr, forceOpen) {
    const ddEl = document.getElementById('cm-datas-dropdown');
    const wbSel = document.getElementById('cm-datas-workbook');
    if (!ddEl) return;

    const wbId = wbSel ? wbSel.value : 'all';
    const contacts = extractDatasContacts(wbId);
    const sentSet = new Set(getLogs().filter(l => l.status === 'Sent' && l.toEmail).map(l => l.toEmail.toLowerCase()));
    const q = String(queryStr || '').trim().toLowerCase();

    const filtered = q ? contacts.filter(c => {
      const hay = `${c.company} ${c.name} ${c.email} ${c.category} ${c.location} ${c.workbookName}`.toLowerCase();
      return hay.includes(q);
    }) : contacts;

    if (filtered.length === 0) {
      ddEl.innerHTML = `<div class="cm-datas-empty">${contacts.length === 0 ? 'No contacts with email found in Datas yet.' : 'No matching contacts in Datas.'}</div>`;
      if (forceOpen) ddEl.classList.add('open');
      return;
    }

    const shown = filtered.slice(0, 60);
    ddEl.innerHTML = shown.map((c, idx) => {
      const primary = c.company || c.name || c.email;
      const subParts = [c.name && c.name !== primary ? c.name : '', c.email, c.location].filter(Boolean);
      const isSent = sentSet.has(c.email.toLowerCase());
      return `
        <div class="cm-datas-item" data-datas-idx="${idx}">
          <div class="cm-datas-item-main">
            <div class="cm-datas-item-title">${esc(primary)}</div>
            <div class="cm-datas-item-sub">${esc(subParts.join(' • '))}</div>
          </div>
          <div class="cm-datas-item-meta">
            ${isSent ? '<span class="cm-datas-badge sent">Sent</span>' : ''}
            <span class="cm-datas-badge" title="${esc(c.workbookName)}">${esc(c.category || c.workbookName)}</span>
          </div>
        </div>
      `;
    }).join('') + (filtered.length > shown.length
      ? `<div class="cm-datas-empty">Showing top ${shown.length} of ${filtered.length} — keep typing to narrow results</div>`
      : '');

    ddEl.querySelectorAll('.cm-datas-item').forEach(item => {
      item.addEventListener('mousedown', function (e) {
        e.preventDefault();
        const idx = parseInt(this.getAttribute('data-datas-idx'), 10);
        if (!isNaN(idx) && shown[idx]) applyColdDatasContact(shown[idx]);
      });
    });

    if (forceOpen) ddEl.classList.add('open');
  }

  function refreshColdMailUI() {
    populateColdSendAs();
    populateNicheDropdowns();
    populateComposeTemplates();
    renderNichesList();
    renderTemplatesLibrary();
    renderLogs();
    updateColdPreview();
    refreshColdDatasPicker();
  }

  function initColdMailViews() {
    const sendForm = document.getElementById('cm-send-form');
    if (!sendForm) return;

    ensureStarterWebDevSeed();
    refreshColdMailUI();

    const btnGotoTpl = document.getElementById('cm-btn-goto-templates');
    if (btnGotoTpl) btnGotoTpl.addEventListener('click', () => switchMailFolder('templates'));
    const btnGotoLogs = document.getElementById('cm-btn-goto-logs');
    if (btnGotoLogs) btnGotoLogs.addEventListener('click', () => switchMailFolder('logs'));
    const btnBackComp = document.getElementById('cm-btn-back-compose');
    if (btnBackComp) btnBackComp.addEventListener('click', () => switchMailFolder('cold-compose'));
    const btnLogsComp = document.getElementById('cm-logs-goto-compose');
    if (btnLogsComp) btnLogsComp.addEventListener('click', () => switchMailFolder('cold-compose'));

    const composeNiche = document.getElementById('cm-compose-niche');
    const composeTpl = document.getElementById('cm-compose-template');
    if (composeNiche) composeNiche.addEventListener('change', () => populateComposeTemplates());
    if (composeTpl) composeTpl.addEventListener('change', loadSelectedTemplateIntoComposer);
    ['cm-to-email', 'cm-to-name', 'cm-to-company', 'cm-to-location', 'cm-compose-subject', 'cm-compose-body'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', updateColdPreview);
    });
    const sendAsSel = document.getElementById('cm-send-as');
    if (sendAsSel) sendAsSel.addEventListener('change', updateColdPreview);
    const brandedChk = document.getElementById('cm-branded-card');
    if (brandedChk) brandedChk.addEventListener('change', updateColdPreview);

    const btnClear = document.getElementById('cm-btn-clear');
    if (btnClear) {
      btnClear.addEventListener('click', () => {
        document.getElementById('cm-to-email').value = '';
        document.getElementById('cm-to-name').value = '';
        document.getElementById('cm-to-company').value = '';
        if (document.getElementById('cm-to-location')) document.getElementById('cm-to-location').value = '';
        if (document.getElementById('cm-datas-search')) document.getElementById('cm-datas-search').value = '';
        loadSelectedTemplateIntoComposer();
      });
    }

    sendForm.addEventListener('submit', e => {
      e.preventDefault();
      const toEmail = document.getElementById('cm-to-email').value.trim();
      const toName = document.getElementById('cm-to-name').value.trim();
      const toCompany = document.getElementById('cm-to-company').value.trim();
      const locEl = document.getElementById('cm-to-location');
      const toLocation = locEl ? locEl.value.trim() : '';
      const rawSubject = document.getElementById('cm-compose-subject').value.trim();
      const rawBody = document.getElementById('cm-compose-body').value.trim();
      const syncCrm = document.getElementById('cm-sync-crm').checked;

      const needsLocation = /\{\{\s*location\s*\}\}|\[(?:Location|City|Area)\]/i.test(`${rawSubject}\n${rawBody}`);
      if (needsLocation && !toLocation) {
        if (window.VerdeToast) window.VerdeToast.error('Please enter Location before sending (so [Location] is replaced).');
        if (locEl) locEl.focus();
        return;
      }

      const nicheSel = document.getElementById('cm-compose-niche');
      const tplSel = document.getElementById('cm-compose-template');
      const nicheId = nicheSel ? nicheSel.value : '';
      const nicheName = nicheSel && nicheSel.selectedOptions[0] ? nicheSel.selectedOptions[0].textContent : 'General';
      const tplObj = getTemplates().find(t => t.id === (tplSel ? tplSel.value : ''));
      const sendBtn = document.getElementById('cm-btn-send');
      if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.classList.add('btn-loading');
      }

      sendEmailPayload({
        toEmail,
        toName,
        company: toCompany,
        location: toLocation,
        subject: rawSubject,
        bodyRaw: rawBody,
        brandedCard: document.getElementById('cm-branded-card') ? document.getElementById('cm-branded-card').checked : true,
        syncCrm,
        nicheId,
        nicheName,
        templateId: tplObj ? tplObj.id : '',
        templateName: tplObj ? tplObj.name : 'Custom',
        senderNameOverride: getColdComposerSenderName()
      })
        .then(() => {
          if (window.VerdeToast) window.VerdeToast.success(`Cold mail sent to ${toEmail}`);
          document.getElementById('cm-to-email').value = '';
          document.getElementById('cm-to-name').value = '';
          document.getElementById('cm-to-company').value = '';
          if (locEl) locEl.value = '';
          updateColdPreview();
        })
        .catch(err => {
          if (window.VerdeToast) window.VerdeToast.error((err && err.message) || 'Failed to send cold mail');
        })
        .finally(() => {
          if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.classList.remove('btn-loading');
          }
        });
    });

    // Bulk 1-Click Send to All Leads in Selected Sheet (with Warnings, Double Confirm, 5s Undo, & Cancel)
    const sendAllBtn = document.getElementById('cm-btn-send-all');
    const sendAllTopBtn = document.getElementById('cm-btn-send-all-top');
    let bulkSendCancelled = false;

    const triggerBulkSendAll = () => {
        const wbSel = document.getElementById('cm-datas-workbook');
        const wbId = wbSel ? wbSel.value : 'all';
        const wbName = (wbSel && wbSel.selectedOptions[0]) ? wbSel.selectedOptions[0].textContent : 'All Sheets';
        const allContacts = extractDatasContacts(wbId);
        if (!allContacts.length) {
          if (window.VerdeToast) window.VerdeToast.error('No valid email contacts found in the selected sheet.');
          return;
        }
        const rawSubject = (document.getElementById('cm-compose-subject') ? document.getElementById('cm-compose-subject').value : '').trim();
        const rawBody = (document.getElementById('cm-compose-body') ? document.getElementById('cm-compose-body').value : '').trim();
        if (!rawSubject || !rawBody) {
          if (window.VerdeToast) window.VerdeToast.error('Please enter Subject Line and Email Body before bulk sending.');
          return;
        }

        const nicheSel = document.getElementById('cm-compose-niche');
        const nicheName = (nicheSel && nicheSel.selectedOptions[0]) ? nicheSel.selectedOptions[0].textContent : 'General';
        const senderName = getColdComposerSenderName();
        const isBrandedCard = document.getElementById('cm-branded-card') ? document.getElementById('cm-branded-card').checked : true;
        const sentSet = new Set(getLogs().filter(l => l.status === 'Sent' && l.toEmail).map(l => String(l.toEmail).toLowerCase()));
        const alreadySentCount = allContacts.filter(c => sentSet.has(c.email.toLowerCase())).length;
        const freshCount = allContacts.length - alreadySentCount;
        const defaultLoc = normalizeRegionLocation((document.getElementById('cm-to-location') ? document.getElementById('cm-to-location').value : '').trim()) || 'UAE';

        // Audit missing fields across contacts
        const missingNameCount = allContacts.filter(c => !c.name && !c.company).length;
        const missingLocCount = allContacts.filter(c => !normalizeRegionLocation(c.location)).length;

        // Audit spam / deliverability using a sample contact
        const sampleC = allContacts[0] || {};
        const sampleCtx = {
          name: sampleC.name || sampleC.company || 'there',
          company: sampleC.company || sampleC.name || 'your company',
          location: normalizeRegionLocation(sampleC.location) || defaultLoc,
          niche: nicheName === 'All Niches' ? 'your industry' : nicheName,
          senderName
        };
        const spamWarnings = analyzeDeliverability(applyTokens(rawSubject, sampleCtx), applyTokens(rawBody, sampleCtx), !isBrandedCard);

        const runBulkSend = async (skipSent, fallbackLoc) => {
          const queue = skipSent ? allContacts.filter(c => !sentSet.has(c.email.toLowerCase())) : allContacts.slice();
          if (!queue.length) {
            if (window.VerdeToast) window.VerdeToast.info('All contacts in this sheet have already been emailed.');
            return;
          }
          bulkSendCancelled = false;
          const progEl = document.getElementById('cm-bulk-progress');
          const singleBtn = document.getElementById('cm-btn-send');
          if (sendAllBtn) sendAllBtn.disabled = true;
          if (sendAllTopBtn) sendAllTopBtn.disabled = true;
          if (singleBtn) singleBtn.disabled = true;

          const renderProg = (text, canCancel, isUndo) => {
            if (!progEl) return;
            progEl.style.display = 'flex';
            progEl.style.alignItems = 'center';
            progEl.style.justifyContent = 'space-between';
            progEl.style.gap = '10px';
            progEl.style.flexWrap = 'wrap';
            progEl.innerHTML =
              `<span>${esc(text)}</span>` +
              (canCancel
                ? `<button type="button" id="cm-bulk-cancel-btn" class="btn btn-sm" style="background:#dc2626; color:#fff; border:none; padding:5px 12px; font-weight:700; border-radius:6px; cursor:pointer;">${isUndo ? 'Undo / Cancel' : 'Cancel Sending'}</button>`
                : '');
            const cBtn = document.getElementById('cm-bulk-cancel-btn');
            if (cBtn) {
              cBtn.addEventListener('click', () => {
                bulkSendCancelled = true;
                cBtn.disabled = true;
                cBtn.textContent = isUndo ? 'Undoing...' : 'Stopping...';
              });
            }
          };

          if (progEl) progEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

          // 5-second Undo grace countdown before first email leaves SMTP
          for (let sec = 5; sec > 0; sec--) {
            if (bulkSendCancelled) break;
            renderProg(`Starting bulk send to ${queue.length} contact(s) in ${sec}s...`, true, true);
            await new Promise(r => setTimeout(r, 1000));
          }

          if (bulkSendCancelled) {
            if (sendAllBtn) sendAllBtn.disabled = false;
            if (sendAllTopBtn) sendAllTopBtn.disabled = false;
            if (singleBtn) singleBtn.disabled = false;
            renderProg('Bulk send undone — 0 emails were sent.', false, false);
            if (window.VerdeToast) window.VerdeToast.info('Bulk send undone before any email was sent.');
            return;
          }

          const tplSel = document.getElementById('cm-compose-template');
          const nicheId = nicheSel ? nicheSel.value : '';
          const tplObj = getTemplates().find(t => t.id === (tplSel ? tplSel.value : ''));
          const syncCrm = document.getElementById('cm-sync-crm') ? document.getElementById('cm-sync-crm').checked : false;

          let sent = 0, failed = 0, completed = 0;
          const BATCH_SIZE = 4;
          for (let i = 0; i < queue.length; i += BATCH_SIZE) {
            if (bulkSendCancelled) break;
            const batch = queue.slice(i, i + BATCH_SIZE);
            const batchEnd = Math.min(i + batch.length, queue.length);
            renderProg(`Sending ${i + 1}-${batchEnd} / ${queue.length} (${batch.map(b => b.email).slice(0, 2).join(', ')}${batch.length > 2 ? '...' : ''}) — Sent: ${sent}, Failed: ${failed}`, true, false);
            await Promise.allSettled(batch.map(async (c) => {
              try {
                await sendEmailPayload({
                  toEmail: c.email,
                  toName: c.name || c.company || 'there',
                  company: c.company || c.name || 'your company',
                  location: normalizeRegionLocation(c.location) || fallbackLoc,
                  subject: rawSubject,
                  bodyRaw: rawBody,
                  brandedCard: isBrandedCard,
                  syncCrm,
                  nicheId,
                  nicheName,
                  templateId: tplObj ? tplObj.id : '',
                  templateName: tplObj ? tplObj.name : 'Custom',
                  senderNameOverride: senderName
                });
                sent++;
              } catch (err) {
                failed++;
              } finally {
                completed++;
                if (!bulkSendCancelled) {
                  renderProg(`Sending ${completed} / ${queue.length} — Sent: ${sent}, Failed: ${failed}`, true, false);
                }
              }
            }));
            if (bulkSendCancelled) break;
            if (batchEnd < queue.length) await new Promise(r => setTimeout(r, 150));
          }

          if (sendAllBtn) sendAllBtn.disabled = false;
          if (sendAllTopBtn) sendAllTopBtn.disabled = false;
          if (singleBtn) singleBtn.disabled = false;
          const skipped = allContacts.length - queue.length;
          const remaining = Math.max(0, queue.length - (sent + failed));
          const summary = bulkSendCancelled
            ? `Bulk send cancelled: ${sent} sent, ${remaining} stopped/unsent, ${failed} failed.`
            : `Bulk send complete: ${sent} sent, ${skipped} skipped, ${failed} failed.`;
          renderProg(summary, false, false);
          if (window.VerdeToast) {
            if (bulkSendCancelled) window.VerdeToast.warning(summary);
            else window.VerdeToast.success(summary);
          }
        };

        const warningsHtml = spamWarnings.length
          ? `<div style="padding:8px 10px; border-radius:8px; background:#fef3c7; border:1px solid #f59e0b; color:#92400e; font-size:12px;">` +
              `<strong>Spam / Deliverability Warnings (${spamWarnings.length}):</strong>` +
              `<ul style="margin:4px 0 0 16px; padding:0;">${spamWarnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` +
            `</div>`
          : `<div style="padding:8px 10px; border-radius:8px; background:#dcfce7; border:1px solid #86efac; color:#166534; font-size:12px; font-weight:600;">Inbox Check: Clean — No common spam triggers or cold links detected.</div>`;

        const missingItems = [];
        if (missingNameCount > 0) missingItems.push(`${missingNameCount} contact(s) missing Name/Company (will use "there" / "your company")`);
        if (missingLocCount > 0) missingItems.push(`${missingLocCount} contact(s) missing Location (will use fallback region)`);
        const missingHtml = missingItems.length
          ? `<div style="padding:8px 10px; border-radius:8px; background:#fee2e2; border:1px solid #fca5a5; color:#991b1b; font-size:12px;">` +
              `<strong>Missing Fields Detected:</strong>` +
              `<ul style="margin:4px 0 0 16px; padding:0;">${missingItems.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` +
            `</div>`
          : `<div style="padding:6px 10px; border-radius:8px; background:var(--bg-2); border:1px solid var(--border); font-size:12px; color:#166534;">All contacts have Name/Company &amp; Region populated.</div>`;

        if (window.VerdeModal && typeof window.VerdeModal.confirm === 'function') {
          window.VerdeModal.confirm({
            title: 'Pre-Send Check & Bulk Confirmation (Step 1 of 2)',
            body:
              `<div style="display:grid; gap:10px; font-size:13px;">` +
                `<div>Sheet: <strong>${esc(wbName)}</strong> &nbsp;|&nbsp; Send As: <strong>${esc(senderName)}</strong></div>` +
                `<div style="padding:8px 10px; background:var(--bg-2); border-radius:8px; border:1px solid var(--border);">` +
                  `Total valid contacts: <strong>${allContacts.length}</strong> &nbsp;|&nbsp; Already contacted: <strong>${alreadySentCount}</strong> &nbsp;|&nbsp; New: <strong>${freshCount}</strong>` +
                `</div>` +
                warningsHtml +
                missingHtml +
                `<label style="display:flex; align-items:center; gap:8px; cursor:pointer;">` +
                  `<input type="checkbox" id="cm-bulk-skip-sent" checked />` +
                  `<span>Skip already-contacted emails (${alreadySentCount})</span>` +
                `</label>` +
                `<div><label style="font-size:12px; font-weight:700; display:block; margin-bottom:4px;">Fallback Region (if a row has no Location)</label>` +
                  `<input id="cm-bulk-fallback-loc" class="modal-table-input" style="padding:7px 10px;" value="${esc(defaultLoc)}" />` +
                `</div>` +
              `</div>`,
            confirmText: 'Continue to Final Confirm',
            onConfirm: () => {
              const skip = document.getElementById('cm-bulk-skip-sent') ? document.getElementById('cm-bulk-skip-sent').checked : true;
              const fbLoc = normalizeRegionLocation((document.getElementById('cm-bulk-fallback-loc') ? document.getElementById('cm-bulk-fallback-loc').value : '').trim()) || defaultLoc;
              const targetCount = skip ? freshCount : allContacts.length;
              if (targetCount === 0) {
                if (window.VerdeToast) window.VerdeToast.info('All contacts in this sheet have already been emailed.');
                return;
              }
              // Second confirmation before starting
              setTimeout(() => {
                window.VerdeModal.confirm({
                  title: 'Final Confirmation (Step 2 of 2)',
                  body:
                    `<div style="font-size:13px; line-height:1.5;">` +
                      `You are about to send <strong>${targetCount}</strong> personalized email(s) from <strong>${esc(senderName)}</strong>.` +
                      (spamWarnings.length ? `<div style="margin-top:8px; color:#b45309; font-weight:600;">Note: ${spamWarnings.length} spam/deliverability warning(s) were detected above.</div>` : '') +
                      `<div style="margin-top:8px; color:var(--text-3); font-size:12px;">A 5-second Undo countdown will run before the first email is sent, and you can click Cancel Sending at any time.</div>` +
                    `</div>`,
                  confirmText: `Confirm & Send ${targetCount} Emails`,
                  onConfirm: () => runBulkSend(skip, fbLoc)
                });
              }, 120);
            }
          });
        } else {
          runBulkSend(true, defaultLoc);
        }
    };
    if (sendAllBtn) sendAllBtn.addEventListener('click', triggerBulkSendAll);
    if (sendAllTopBtn) sendAllTopBtn.addEventListener('click', triggerBulkSendAll);

    // Clear Sent History
    const clearLogsBtn = document.getElementById('cm-btn-clear-logs');
    if (clearLogsBtn) {
      clearLogsBtn.addEventListener('click', () => {
        const curLogs = getLogs();
        if (!curLogs || curLogs.length === 0) {
          if (window.VerdeToast) window.VerdeToast.info('Sent history is already empty.');
          return;
        }
        if (window.confirm && !window.confirm(`Clear all ${curLogs.length} sent history record(s)?`)) return;
        try {
          const set = readTombstones();
          curLogs.forEach(l => { if (l && l.id) set.add(l.id); });
          localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(Array.from(set)));
        } catch (e) { }
        if (window.verdeSupabase) {
          window.verdeSupabase.from('cold_mail_logs').delete().neq('id', '').catch(() => { });
        }
        writeArr(LOGS_KEY, []);
        renderAll();
        if (window.VerdeToast) window.VerdeToast.success('Sent history cleared.');
      });
    }

    // Template File Upload (.html / .txt)
    const fileInput = document.getElementById('cm-tpl-file');
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        const file = this.files && this.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
          const content = String((ev.target && ev.target.result) || '');
          const bodyEl = document.getElementById('cm-tpl-body');
          const nameEl = document.getElementById('cm-tpl-name');
          const subjEl = document.getElementById('cm-tpl-subject');
          const hintEl = document.getElementById('cm-tpl-filename-hint');

          if (bodyEl) bodyEl.value = content;
          if (nameEl && !nameEl.value.trim()) nameEl.value = file.name.replace(/\.(html?|txt)$/i, '');
          const titleMatch = content.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          if (subjEl && !subjEl.value.trim() && titleMatch && titleMatch[1]) subjEl.value = titleMatch[1].trim();
          if (hintEl) hintEl.textContent = `Loaded from ${file.name}`;
          if (window.VerdeToast) window.VerdeToast.success(`Loaded template file: ${file.name}`);
        };
        reader.readAsText(file);
      });
    }

    // Token chip insertion
    document.querySelectorAll('.cm-token-chip').forEach(chip => {
      chip.addEventListener('click', function () {
        const token = this.getAttribute('data-token') || '';
        const bodyEl = document.getElementById('cm-tpl-body');
        if (!bodyEl) return;
        const start = bodyEl.selectionStart || bodyEl.value.length;
        const end = bodyEl.selectionEnd || bodyEl.value.length;
        bodyEl.value = bodyEl.value.slice(0, start) + token + bodyEl.value.slice(end);
        bodyEl.focus();
      });
    });

    // Save Template
    const tplForm = document.getElementById('cm-template-form');
    if (tplForm) {
      tplForm.addEventListener('submit', e => {
        e.preventDefault();
        const editId = document.getElementById('cm-tpl-edit-id').value.trim();
        const nicheId = document.getElementById('cm-tpl-niche').value;
        const nicheObj = getNiches().find(n => n.id === nicheId);
        const name = document.getElementById('cm-tpl-name').value.trim();
        const subject = document.getElementById('cm-tpl-subject').value.trim();
        const bodyVal = document.getElementById('cm-tpl-body').value.trim();
        const fileEl = document.getElementById('cm-tpl-file');
        const fileName = (fileEl && fileEl.files && fileEl.files[0]) ? fileEl.files[0].name : '';

        const all = readStorageWithFallback(TEMPLATES_KEY, STARTER_TEMPLATES);
        const now = new Date().toISOString();

        let savedTplId = editId;
        if (editId) {
          const updated = all.map(t => t.id === editId ? Object.assign({}, t, {
            nicheId,
            nicheName: nicheObj ? nicheObj.name : '',
            name,
            subject,
            bodyHtml: bodyVal,
            bodyText: bodyVal.replace(/<[^>]+>/g, ' ').trim(),
            fileName: fileName || t.fileName || '',
            updatedAt: now,
            lastModifiedTimestamp: Date.now()
          }) : t);
          writeArr(TEMPLATES_KEY, updated);
          if (window.VerdeToast) window.VerdeToast.success('Template updated');
        } else {
          savedTplId = 'TPL-' + Date.now();
          all.unshift({
            id: savedTplId,
            nicheId,
            nicheName: nicheObj ? nicheObj.name : '',
            name,
            subject,
            bodyHtml: bodyVal,
            bodyText: bodyVal.replace(/<[^>]+>/g, ' ').trim(),
            fileName,
            createdBy: getCurrentSenderName(),
            createdAt: now,
            updatedAt: now,
            lastModifiedTimestamp: Date.now()
          });
          writeArr(TEMPLATES_KEY, all);
          if (window.VerdeToast) window.VerdeToast.success(`Saved "${name}" under ${nicheObj ? nicheObj.name : 'niche'}`);
        }

        document.getElementById('cm-tpl-edit-id').value = '';
        document.getElementById('cm-tpl-form-title').textContent = 'Upload or Create Template';
        tplForm.reset();
        document.getElementById('cm-tpl-filename-hint').textContent = '';
        refreshColdMailUI();
        renderFolderBadges();
        const composeNicheSel = document.getElementById('cm-compose-niche');
        if (composeNicheSel && nicheId) {
          composeNicheSel.value = nicheId;
          populateComposeTemplates(savedTplId);
        }
      });
    }

    const tplResetBtn = document.getElementById('cm-tpl-reset');
    if (tplResetBtn) {
      tplResetBtn.addEventListener('click', () => {
        document.getElementById('cm-tpl-edit-id').value = '';
        document.getElementById('cm-tpl-form-title').textContent = 'Upload or Create Template';
        if (tplForm) tplForm.reset();
        document.getElementById('cm-tpl-filename-hint').textContent = '';
      });
    }

    // Add Niche
    const nicheForm = document.getElementById('cm-niche-form');
    if (nicheForm) {
      nicheForm.addEventListener('submit', e => {
        e.preventDefault();
        const input = document.getElementById('cm-niche-input');
        const name = input ? input.value.trim() : '';
        if (!name) return;
        const all = readStorageWithFallback(NICHES_KEY, STARTER_NICHES);
        if (all.some(n => !n.isDeleted && n.name.toLowerCase() === name.toLowerCase())) {
          if (window.VerdeToast) window.VerdeToast.warning('This niche already exists');
          return;
        }
        const now = new Date().toISOString();
        all.push({
          id: 'NICHE-' + Date.now(),
          name,
          description: '',
          createdAt: now,
          updatedAt: now,
          lastModifiedTimestamp: Date.now()
        });
        writeArr(NICHES_KEY, all);
        input.value = '';
        refreshColdMailUI();
        renderFolderBadges();
        if (window.VerdeToast) window.VerdeToast.success(`Added niche: ${name}`);
      });
    }

    ['cm-tpl-filter-niche', 'cm-tpl-search'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', renderTemplatesLibrary);
    });
    ['cm-logs-filter-niche', 'cm-logs-filter-status', 'cm-logs-search'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', renderLogs);
    });

    const datasWbSel = document.getElementById('cm-datas-workbook');
    const datasSearchEl = document.getElementById('cm-datas-search');
    const datasDd = document.getElementById('cm-datas-dropdown');
    if (datasWbSel) {
      datasWbSel.addEventListener('change', () => {
        refreshColdDatasPicker();
        if (datasSearchEl) renderColdDatasDropdown(datasSearchEl.value, true);
      });
    }
    if (datasSearchEl && datasDd) {
      datasSearchEl.addEventListener('focus', () => {
        cmDatasActiveIndex = -1;
        renderColdDatasDropdown(datasSearchEl.value, true);
      });
      datasSearchEl.addEventListener('input', () => {
        cmDatasActiveIndex = -1;
        renderColdDatasDropdown(datasSearchEl.value, true);
      });
      datasSearchEl.addEventListener('keydown', e => {
        const items = datasDd.querySelectorAll('.cm-datas-item');
        if (!datasDd.classList.contains('open') || items.length === 0) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          cmDatasActiveIndex = (cmDatasActiveIndex + 1) % items.length;
          items.forEach((el, i) => el.classList.toggle('active', i === cmDatasActiveIndex));
          items[cmDatasActiveIndex].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          cmDatasActiveIndex = (cmDatasActiveIndex - 1 + items.length) % items.length;
          items.forEach((el, i) => el.classList.toggle('active', i === cmDatasActiveIndex));
          items[cmDatasActiveIndex].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const pick = cmDatasActiveIndex >= 0 ? items[cmDatasActiveIndex] : items[0];
          if (pick) pick.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        } else if (e.key === 'Escape') {
          datasDd.classList.remove('open');
        }
      });
      document.addEventListener('click', e => {
        const picker = document.getElementById('cm-datas-picker');
        if (picker && !picker.contains(e.target)) datasDd.classList.remove('open');
      });
    }
  }

  /* ── Init ── */
  function initMailModule() {
    if (!document.getElementById('mail-workspace')) return;

    const appContent = document.querySelector('.app-content');
    if (appContent && !appContent.classList.contains('mail-main')) {
      appContent.classList.add('mail-main');
    }
    const shellMain = document.querySelector('.shell-main');
    if (shellMain) shellMain.scrollTop = 0;

    document.querySelectorAll('.mail-folder-btn[data-folder]').forEach(btn => {
      btn.addEventListener('click', () => {
        switchMailFolder(btn.getAttribute('data-folder'));
      });
    });

    document.querySelectorAll('.mail-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.mail-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        currentChip = chip.getAttribute('data-chip');
        renderMessageList();
      });
    });

    const searchInput = document.getElementById('mail-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        currentQuery = searchInput.value;
        renderMessageList();
      });
    }

    const syncBtn = document.getElementById('mail-btn-sync');
    if (syncBtn) syncBtn.addEventListener('click', () => syncInbox(true));

    // Reader actions
    const actConvert = document.getElementById('mail-act-convert');
    if (actConvert) {
      actConvert.addEventListener('click', () => {
        const msg = getAllMessages().find(m => m.id === selectedId);
        if (!msg) return;
        if (msg.convertedLeadId) {
          window.location.href = '../crm/index.html';
          return;
        }
        const prospect = buildTargetProspectMap()[String(msg.fromEmail || '').toLowerCase()] || null;
        convertMailToCrmLead(msg, prospect, false);
      });
    }

    const actUnread = document.getElementById('mail-act-unread');
    if (actUnread) {
      actUnread.addEventListener('click', () => {
        const msg = getAllMessages().find(m => m.id === selectedId);
        if (!msg) return;
        updateMailMessage(msg.id, { isRead: false });
        syncRemoteFlag(msg, 'markRead', false);
        renderAll();
      });
    }

    const actStar = document.getElementById('mail-act-star');
    if (actStar) {
      actStar.addEventListener('click', () => {
        const msg = getAllMessages().find(m => m.id === selectedId);
        if (!msg) return;
        const next = !msg.isStarred;
        updateMailMessage(msg.id, { isStarred: next });
        syncRemoteFlag(msg, 'star', next);
        renderAll();
      });
    }

    function deleteMessagesByIds(ids) {
      if (!ids || !ids.length) return;
      const logIdsToDelete = [];
      ids.forEach(id => {
        if (String(id).startsWith('SENT-')) {
          logIdsToDelete.push(String(id).slice(5));
        } else {
          updateMailMessage(id, { isDeleted: true });
        }
      });
      if (logIdsToDelete.length) {
        const logs = readArr(LOGS_KEY);
        const delSet = new Set(logIdsToDelete);
        const remaining = logs.filter(l => l && !delSet.has(l.id));
        writeArr(LOGS_KEY, remaining);
        try {
          const tSet = readTombstones();
          logIdsToDelete.forEach(lid => tSet.add(lid));
          localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(Array.from(tSet)));
        } catch (e) {}
        if (typeof window.verdeDeleteRecord === 'function') {
          logIdsToDelete.forEach(lid => window.verdeDeleteRecord('cold_mail_logs', lid, LOGS_KEY));
        }
      }
      if (selectedId && ids.includes(selectedId)) selectedId = null;
    }

    const selectModeBtn = document.getElementById('mail-btn-select-mode');
    const selectCancelBtn = document.getElementById('mail-btn-select-cancel');
    const selectAllChk = document.getElementById('mail-bulk-select-all');
    const bulkDelBtn = document.getElementById('mail-btn-bulk-delete');

    if (selectModeBtn) {
      selectModeBtn.addEventListener('click', () => {
        selectMode = !selectMode;
        if (!selectMode) selectedIds.clear();
        renderMessageList();
      });
    }
    if (selectCancelBtn) {
      selectCancelBtn.addEventListener('click', () => {
        selectMode = false;
        selectedIds.clear();
        renderMessageList();
      });
    }
    if (selectAllChk) {
      selectAllChk.addEventListener('change', () => {
        const items = getFilteredMessages();
        selectedIds.clear();
        if (selectAllChk.checked) items.forEach(m => selectedIds.add(m.id));
        renderMessageList();
      });
    }
    if (bulkDelBtn) {
      bulkDelBtn.addEventListener('click', () => {
        const ids = Array.from(selectedIds);
        if (!ids.length) return;
        const doBulkDelete = () => {
          deleteMessagesByIds(ids);
          selectedIds.clear();
          selectMode = false;
          renderAll();
          if (window.VerdeToast) window.VerdeToast.success(`Deleted ${ids.length} message(s)`);
        };
        if (window.VerdeModal && typeof window.VerdeModal.delete === 'function') {
          window.VerdeModal.delete('Delete Selected Chats', `Delete <strong>${ids.length}</strong> selected email(s)?`, doBulkDelete);
        } else if (!window.confirm || window.confirm(`Delete ${ids.length} selected email(s)?`)) {
          doBulkDelete();
        }
      });
    }

    const actDel = document.getElementById('mail-act-delete');
    if (actDel) {
      actDel.addEventListener('click', () => {
        const msg = getAllMessages().find(m => m.id === selectedId);
        if (!msg) return;
        deleteMessagesByIds([msg.id]);
        selectedId = null;
        renderAll();
        if (window.VerdeToast) window.VerdeToast.success('Message deleted');
      });
    }

    // Reminder Modal
    const remModal = document.getElementById('mail-reminder-modal');
    const actRemind = document.getElementById('mail-act-remind');
    const remClose = document.getElementById('mail-rem-close');
    const remClear = document.getElementById('mail-rem-clear');
    const remForm = document.getElementById('mail-rem-form');
    function closeRem() { if (remModal) { remModal.classList.remove('active'); remModal.style.display = 'none'; } }

    if (actRemind && remModal) {
      actRemind.addEventListener('click', () => {
        const msg = getAllMessages().find(m => m.id === selectedId);
        if (!msg) return;
        reminderTargetId = msg.id;
        const dtInp = document.getElementById('mail-rem-dt');
        const noteInp = document.getElementById('mail-rem-note');
        const baseDt = msg.reminderAt ? new Date(msg.reminderAt) : new Date(Date.now() + 2 * 60 * 60 * 1000);
        const localIso = new Date(baseDt.getTime() - baseDt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        if (dtInp) dtInp.value = localIso;
        if (noteInp) noteInp.value = msg.reminderNote || `Follow up with ${msg.fromName || msg.fromEmail}`;
        remModal.style.display = 'flex';
        remModal.classList.add('active');
      });
    }
    if (remClose) remClose.addEventListener('click', closeRem);
    if (remModal) remModal.addEventListener('click', e => { if (e.target === remModal) closeRem(); });
    if (remClear) remClear.addEventListener('click', () => {
      if (reminderTargetId) updateMailMessage(reminderTargetId, { reminderAt: '', reminderNote: '', reminderNotified: false });
      closeRem();
      renderAll();
    });
    if (remForm) {
      remForm.addEventListener('submit', e => {
        e.preventDefault();
        const dtVal = document.getElementById('mail-rem-dt').value;
        const noteVal = document.getElementById('mail-rem-note').value.trim();
        if (reminderTargetId && dtVal) {
          updateMailMessage(reminderTargetId, {
            reminderAt: new Date(dtVal).toISOString(),
            reminderNote: noteVal,
            reminderNotified: false
          });
          if (window.VerdeToast) window.VerdeToast.success('Follow-up reminder saved');
        }
        closeRem();
        renderAll();
      });
    }

    // Inline Reply
    const replyForm = document.getElementById('mail-reply-form');
    if (replyForm) {
      replyForm.addEventListener('submit', e => {
        e.preventDefault();
        const msg = getAllMessages().find(m => m.id === selectedId);
        const bodyEl = document.getElementById('mail-reply-body');
        const sendBtn = document.getElementById('mail-reply-send-btn');
        if (!msg || !bodyEl || !bodyEl.value.trim()) return;

        const targetEmail = msg.direction === 'outbound' ? msg.toEmail : msg.fromEmail;
        const subj = /^re:/i.test(msg.subject || '') ? msg.subject : ('Re: ' + (msg.subject || ''));
        if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Sending...'; }

        sendEmailPayload({
          toEmail: targetEmail,
          toName: msg.fromName || '',
          company: msg.company || '',
          subject: subj,
          bodyRaw: bodyEl.value.trim(),
          brandedCard: document.getElementById('mail-reply-branded').checked,
          syncCrm: false,
          nicheName: 'Mail Reply',
          inReplyTo: msg.messageId || '',
          references: [msg.references, msg.messageId].filter(Boolean).join(' ')
        }).then(() => {
          bodyEl.value = '';
          if (window.VerdeToast) window.VerdeToast.success(`Reply sent to ${targetEmail}`);
        }).catch(err => {
          if (window.VerdeToast) window.VerdeToast.error(err.message || 'Reply failed');
        }).finally(() => {
          if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Send Reply'; }
        });
      });
    }

    initColdMailViews();
    initComposeModal();
    renderAll();

    try {
      const params = new URLSearchParams(window.location.search || '');
      const reqView = (params.get('view') || params.get('tab') || '').toLowerCase();
      if (reqView === 'compose' || reqView === 'cold-compose' || reqView === 'cold-mail') {
        switchMailFolder('cold-compose');
      } else if (reqView === 'templates' || reqView === 'niches') {
        switchMailFolder('templates');
      } else if (reqView === 'logs') {
        switchMailFolder('logs');
      }
    } catch (e) { }

    syncInbox(false);
    checkDueReminders();

    if (!window._verdeMailDocListenersBound) {
      window._verdeMailDocListenersBound = true;
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          const cm = document.getElementById('mail-compose-modal');
          const rm = document.getElementById('mail-reminder-modal');
          if (cm && cm.classList.contains('active')) { cm.classList.remove('active'); cm.style.display = 'none'; }
          if (rm && rm.classList.contains('active')) { rm.classList.remove('active'); rm.style.display = 'none'; }
        }
      });
      const refreshEverything = () => {
        renderAll();
        refreshColdMailUI();
      };
      window.addEventListener('verde:mail-updated', refreshEverything);
      window.addEventListener('verde:cold-mail-updated', refreshEverything);
      window.addEventListener('verde:datas-updated', refreshEverything);
      window.addEventListener('verde:supabase-ready', refreshEverything);
    }

    if (window._verdeMailSyncInterval) clearInterval(window._verdeMailSyncInterval);
    if (window._verdeMailRemInterval) clearInterval(window._verdeMailRemInterval);
    window._verdeMailSyncInterval = setInterval(() => {
      if (document.getElementById('mail-workspace')) syncInbox(false);
    }, 45000);
    window._verdeMailRemInterval = setInterval(() => {
      if (document.getElementById('mail-workspace')) checkDueReminders();
    }, 30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMailModule);
  } else {
    initMailModule();
  }
})();
