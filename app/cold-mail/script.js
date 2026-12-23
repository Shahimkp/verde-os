/* ==========================================================================
   VERDE OS — COLD MAIL WORKSPACE CONTROLLER
   Niche-filtered templates + direct Gmail sending via Supabase Edge Function
   ========================================================================== */

(function () {
  'use strict';

  const NICHES_KEY = 'verde_cold_mail_niches';
  const TEMPLATES_KEY = 'verde_cold_mail_templates';
  const LOGS_KEY = 'verde_cold_mail_logs';
  let activeSenderDomain = 'gmail.com';
  let activeIsCustomDomain = false;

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

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSessionSenderName() {
    try {
      if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
        const u = window.VERDE_SESSION.getUser();
        if (u && (u.name || u.displayName)) return String(u.name || u.displayName).split('—')[0].trim();
      }
    } catch (e) { }
    return 'Verde Labs Team';
  }

  function readStorage(key, starterFallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        if (starterFallback) {
          localStorage.setItem(key, JSON.stringify(starterFallback));
          return starterFallback.slice();
        }
        return [];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(item => item && !item.isDeleted) : [];
    } catch (e) {
      return [];
    }
  }

  function ensureStarterWebDevSeed() {
    try {
      if (localStorage.getItem('verde_cold_mail_webdev_v2_seeded') === '1') return;
      const rawNiches = JSON.parse(localStorage.getItem(NICHES_KEY) || '[]');
      if (Array.isArray(rawNiches) && !rawNiches.some(n => n && (n.id === 'NICHE-WEBDEV' || String(n.name || '').toLowerCase() === 'website development'))) {
        rawNiches.unshift(STARTER_NICHES[0]);
        localStorage.setItem(NICHES_KEY, JSON.stringify(rawNiches));
      }
      const rawTpls = JSON.parse(localStorage.getItem(TEMPLATES_KEY) || '[]');
      if (Array.isArray(rawTpls)) {
        if (!rawTpls.some(t => t && t.id === 'TPL-WEBDEV-INBOX-1')) {
          rawTpls.unshift(STARTER_TEMPLATES[1]);
        }
        if (!rawTpls.some(t => t && t.id === 'TPL-WEBDEV-GENERAL-1')) {
          rawTpls.unshift(STARTER_TEMPLATES[0]);
        }
        localStorage.setItem(TEMPLATES_KEY, JSON.stringify(rawTpls));
      }
      localStorage.setItem('verde_cold_mail_webdev_seeded', '1');
      localStorage.setItem('verde_cold_mail_webdev_v2_seeded', '1');
    } catch (e) { }
  }

  function writeStorage(key, list) {
    localStorage.setItem(key, JSON.stringify(list));
  }

  function getNiches() {
    return readStorage(NICHES_KEY, STARTER_NICHES);
  }

  function getTemplates() {
    return readStorage(TEMPLATES_KEY, STARTER_TEMPLATES);
  }

  function getLogs() {
    return readStorage(LOGS_KEY, null);
  }

  function applyTokens(text, ctx) {
    const companyVal = ctx.company || 'your agency';
    const nameVal = ctx.name || 'there';
    const senderVal = ctx.senderName || getSessionSenderName();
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
    return escapeHtml(line)
      .replace(/\*\*([\s\S]+?)\*\*/g, '<strong style="font-weight:700;color:#111827;">$1</strong>');
  }

  function renderHtmlBody(rawBody) {
    const str = String(rawBody || '').trim();
    if (!str) return '';
    if (/<[a-z][\s\S]*>/i.test(str)) return str;
    return escapeHtml(str)
      .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br/>');
  }

  /** Format plain/markdown body blocks into crisp email paragraphs matching modern card typography. */
  function formatEmailContentHtml(rawBody) {
    const str = String(rawBody || '').trim();
    if (!str) return '';
    if (/<[a-z][\s\S]*>/i.test(str)) return str;

    const blocks = str.replace(/\r\n/g, '\n').split(/\n{2,}/);
    const total = blocks.length;

    return blocks.map((block, idx) => {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length === 0) return '';

      // Greeting block (first short line like "Hello Shahim," / "Hi Apex Properties Team,")
      if (idx === 0 && lines.length === 1 && /^(hello|hi|hey|dear)\b/i.test(lines[0])) {
        return `<p style="margin:0 0 20px 0;font-size:15px;font-weight:700;line-height:1.5;color:#111827;">${escapeHtml(lines[0].replace(/\*\*/g, ''))}</p>`;
      }

      // Bullet list block
      const isBulletBlock = lines.every(l => /^[-•*]\s+/.test(l));
      if (isBulletBlock) {
        const items = lines.map(l => {
          const itemText = l.replace(/^[-•*]\s+/, '');
          return `<li style="margin:0 0 8px 0;color:#1F2937;">${formatInlineMarkdownHtml(itemText)}</li>`;
        }).join('');
        return `<ul style="margin:0 0 18px 0;padding-left:20px;font-size:14px;line-height:1.65;color:#1F2937;">${items}</ul>`;
      }

      // Closing signature block (last 1-2 blocks starting with Warm/Kind/Best regards or short final sign-off)
      const isClosing = idx >= total - 2 && (
        /^(warm|kind|best)\s+regards|sincerely|thanks|cheers/i.test(lines[0]) ||
        (idx === total - 1 && lines.length <= 4 && lines.some(l => /verde\s*labs/i.test(l)))
      );
      if (isClosing) {
        const formattedLines = lines.map((l, lIdx) => {
          const clean = l.replace(/\*\*/g, '');
          const isBrandOrLast = /verde\s*labs/i.test(clean) || (lines.length > 1 && lIdx === lines.length - 1);
          if (isBrandOrLast) {
            return `<strong style="font-weight:700;color:#111827;">${escapeHtml(clean)}</strong>`;
          }
          return formatInlineMarkdownHtml(l);
        }).join('<br/>');
        const mb = idx === total - 1 ? '0' : '14px';
        return `<p style="margin:0 0 ${mb} 0;font-size:14px;line-height:1.65;color:#1F2937;">${formattedLines}</p>`;
      }

      const mb = idx === total - 1 ? '0' : '16px';
      return `<p style="margin:0 0 ${mb} 0;font-size:14px;line-height:1.68;color:#1F2937;">${lines.map(formatInlineMarkdownHtml).join('<br/>')}</p>`;
    }).join('');
  }

  /** Build the centered white-card HTML email with Verde Labs gradient footer banner (table-safe for Gmail/Outlook). */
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
          <td style="padding:26px 40px;background-color:#004493;background-image:linear-gradient(135deg,#001D4A 0%,#004493 52%,#006FEE 100%);color:#FFFFFF;text-align:left;">
            <p style="margin:0 0 10px 0;font-size:13.5px;line-height:1.55;color:#FFFFFF;">
              To talk to us, drop an email to <a href="mailto:${escapeHtml(emailAddr)}" style="color:#FFFFFF;text-decoration:underline;font-weight:600;">${escapeHtml(emailAddr)}</a>
            </p>
            <p style="margin:0;font-size:12px;line-height:1.5;color:rgba(255,255,255,0.86);">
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

  /** Convert template body into clean, paragraph-preserving plain text for Gmail inbox delivery. */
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
      } else {
        const hasMismatchedUrl = urlMatches.some(u => !u.toLowerCase().includes(activeSenderDomain));
        if (hasMismatchedUrl) {
          warnings.push(`Contains an external link to a domain different from @${activeSenderDomain}.`);
        }
      }
    }
    if (/\*\*/.test(body) && plainTextOnly) {
      warnings.push('Markdown **bold** markers will be stripped in Plain Text mode — enable Branded Card Layout to style bold text.');
    }
    if (/\bVERDE LABS\b/.test(body)) {
      warnings.push('Avoid all-caps company names ("VERDE LABS") — "Verde Labs" looks more personal.');
    }
    if (/\[[^\]]+\]|\{\{[^}]+\}\}/.test(combined)) {
      warnings.push('Unreplaced placeholder token detected (check Company / Agency Name or Recipient Name).');
    }
    return warnings;
  }

  function getEdgeFunctionUrl() {
    const cfg = window.VERDE_SUPABASE_CONFIG || {};
    if (!cfg.url) return '';
    return cfg.url.replace(/\/+$/, '') + '/functions/v1/send-cold-mail';
  }

  function checkGmailConnection() {
    const dot = document.getElementById('cm-gmail-dot');
    const txt = document.getElementById('cm-gmail-status-text');
    const url = getEdgeFunctionUrl();
    const anonKey = (window.VERDE_SUPABASE_CONFIG && window.VERDE_SUPABASE_CONFIG.anonKey) || '';

    if (!url || !anonKey) {
      if (dot) dot.className = 'cm-status-dot error';
      if (txt) txt.textContent = 'Supabase Not Configured';
      return;
    }

    if (txt) txt.textContent = 'Checking Gmail...';
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + anonKey,
        'apikey': anonKey
      },
      body: JSON.stringify({ action: 'health' })
    })
      .then(res => res.json().catch(() => ({})))
      .then(data => {
        if (data && data.ok && data.configured) {
          if (data.senderDomain) activeSenderDomain = String(data.senderDomain).toLowerCase();
          activeIsCustomDomain = Boolean(data.isCustomDomain);
          if (dot) dot.className = 'cm-status-dot connected';
          if (txt) {
            const label = activeIsCustomDomain ? 'Sender' : 'Gmail';
            txt.textContent = data.fromEmail ? `${label}: ${data.fromEmail}` : `${label} Connected`;
          }
          updatePreview();
        } else {
          if (dot) dot.className = 'cm-status-dot';
          if (txt) txt.textContent = 'Gmail Setup Required';
        }
      })
      .catch(() => {
        if (dot) dot.className = 'cm-status-dot';
        if (txt) txt.textContent = 'Edge Function Not Deployed';
      });
  }

  function switchTab(tabName) {
    document.querySelectorAll('.cm-tab').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-cm-tab') === tabName);
    });
    document.querySelectorAll('.cm-view').forEach(view => {
      view.classList.toggle('active', view.id === 'cm-view-' + tabName);
    });
  }

  function populateNicheDropdowns() {
    const niches = getNiches();
    const composeNiche = document.getElementById('cm-compose-niche');
    const tplNiche = document.getElementById('cm-tpl-niche');
    const tplFilterNiche = document.getElementById('cm-tpl-filter-niche');
    const logsFilterNiche = document.getElementById('cm-logs-filter-niche');

    const prevCompose = composeNiche ? composeNiche.value : '';
    if (composeNiche) {
      let html = '<option value="ALL">All Niches</option>';
      niches.forEach(n => {
        html += `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`;
      });
      composeNiche.innerHTML = html;
      if (prevCompose && Array.from(composeNiche.options).some(o => o.value === prevCompose)) {
        composeNiche.value = prevCompose;
      } else if (niches.length > 0) {
        composeNiche.value = niches[0].id;
      }
    }

    if (tplNiche) {
      const prevTplNiche = tplNiche.value;
      tplNiche.innerHTML = niches.map(n => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`).join('');
      if (prevTplNiche && niches.some(n => n.id === prevTplNiche)) tplNiche.value = prevTplNiche;
    }

    [tplFilterNiche, logsFilterNiche].forEach(sel => {
      if (!sel) return;
      const prev = sel.value || 'ALL';
      let html = '<option value="ALL">All Niches</option>';
      niches.forEach(n => { html += `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`; });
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
    const matching = nicheId === 'ALL'
      ? allTemplates
      : allTemplates.filter(t => t.nicheId === nicheId);

    if (matching.length === 0) {
      tplSel.innerHTML = '<option value="">No templates uploaded for this niche yet</option>';
      return;
    }

    const prevId = preferredTemplateId || tplSel.value;
    tplSel.innerHTML = '<option value="">-- Choose Uploaded Template --</option>' +
      matching.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}${t.fileName ? ` (${escapeHtml(t.fileName)})` : ''}</option>`).join('');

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
      updatePreview();
      return;
    }
    subjEl.value = tpl.subject || '';
    let bodyVal = tpl.bodyHtml || tpl.bodyText || '';
    if (tpl.id === 'tpl-webdev-real-estate' || tpl.id === 'tpl-webdev-inbox-safe') {
      bodyVal = bodyVal.replace(/\bBusiness Bay(?:,\s*Dubai)?\b/gi, '[Location]');
    }
    bodyEl.value = bodyVal;
    updatePreview();
  }

  function updatePreview() {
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
      senderName: getSessionSenderName()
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
        prevBody.innerHTML = `<div style="white-space:pre-wrap;">${escapeHtml(renderPlainTextBody(mergedRaw))}</div>`;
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
          spamBox.innerHTML = `<strong>Spam Risk (${warnings.length}):</strong><ul>${warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`;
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
          <span>${escapeHtml(n.name)} <span style="color:var(--text-3); font-weight:500;">(${count})</span></span>
          <button type="button" class="cm-niche-del" data-del-niche="${escapeHtml(n.id)}" title="Delete niche" aria-label="Delete ${escapeHtml(n.name)}">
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
        const all = readStorage(NICHES_KEY, STARTER_NICHES);
        const now = new Date().toISOString();
        const updated = all.map(item => item.id === id ? Object.assign({}, item, { isDeleted: true, updatedAt: now, lastModifiedTimestamp: Date.now() }) : item);
        writeStorage(NICHES_KEY, updated);
        refreshAllUI();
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
              <div class="cm-tpl-item-title">${escapeHtml(t.name)}</div>
              <div class="cm-tpl-item-subj">Subject: ${escapeHtml(t.subject || '—')}</div>
            </div>
            <span class="badge badge-primary">${escapeHtml(nicheLabel)}</span>
          </div>
          ${t.fileName ? `<div style="font-size:11px; color:var(--text-3);">File: ${escapeHtml(t.fileName)}</div>` : ''}
          <div class="cm-tpl-item-actions">
            <button type="button" class="btn btn-sm btn-primary" data-use-tpl="${escapeHtml(t.id)}">Use in Composer</button>
            <button type="button" class="btn btn-sm btn-secondary" data-edit-tpl="${escapeHtml(t.id)}">Edit</button>
            <button type="button" class="btn btn-sm btn-ghost" data-del-tpl="${escapeHtml(t.id)}" style="color:var(--danger);">Delete</button>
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
        switchTab('compose');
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
        const all = readStorage(TEMPLATES_KEY, STARTER_TEMPLATES);
        const now = new Date().toISOString();
        const updated = all.map(item => item.id === id ? Object.assign({}, item, { isDeleted: true, updatedAt: now, lastModifiedTimestamp: Date.now() }) : item);
        writeStorage(TEMPLATES_KEY, updated);
        refreshAllUI();
        if (window.VerdeToast) window.VerdeToast.success('Template deleted');
      });
    });
  }

  function renderLogs() {
    const logs = getLogs();
    const templates = getTemplates();
    const niches = getNiches();

    const todayPrefix = new Date().toISOString().split('T')[0];
    const sentLogs = logs.filter(l => l.status === 'Sent');
    const sentToday = sentLogs.filter(l => (l.sentAt || '').startsWith(todayPrefix)).length;

    const kpiSent = document.getElementById('cm-kpi-sent');
    const kpiToday = document.getElementById('cm-kpi-today');
    const kpiTpl = document.getElementById('cm-kpi-templates');
    const kpiNiches = document.getElementById('cm-kpi-niches');
    if (kpiSent) kpiSent.textContent = sentLogs.length;
    if (kpiToday) kpiToday.textContent = sentToday;
    if (kpiTpl) kpiTpl.textContent = templates.length;
    if (kpiNiches) kpiNiches.textContent = niches.length;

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
          <td style="white-space:nowrap; font-size:11.5px; color:var(--text-2);">${escapeHtml(dt)}</td>
          <td>
            <div style="font-weight:600;">${escapeHtml(r.toName || r.toEmail)}</div>
            ${r.toName ? `<div style="font-size:11px; color:var(--text-3);">${escapeHtml(r.toEmail)}</div>` : ''}
          </td>
          <td>${escapeHtml(r.company || '—')}</td>
          <td><span class="badge badge-neutral">${escapeHtml(r.nicheName || 'General')}</span></td>
          <td style="font-size:12px;">${escapeHtml(r.templateName || 'Custom')}</td>
          <td style="max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(r.subject)}">${escapeHtml(r.subject)}</td>
          <td><span class="badge ${badgeCls}" title="${escapeHtml(r.error || '')}">${escapeHtml(r.status || 'Sent')}</span></td>
        </tr>
      `;
    }).join('');
  }

  function syncLeadToCrm(toEmail, toName, company, nicheName) {
    if (!window.VerdeServices || !window.VerdeServices.Crm) return;
    window.VerdeServices.Crm.getLeads().then(leads => {
      const emailLower = toEmail.toLowerCase();
      const exists = (leads || []).some(l => l.email && l.email.toLowerCase() === emailLower);
      if (exists) return;
      window.VerdeServices.Crm.createLead({
        name: toName || company || toEmail.split('@')[0],
        company: company || toName || 'Outbound Prospect',
        contactPerson: toName || '',
        email: toEmail,
        source: `Cold Mail (${nicheName || 'Outreach'})`,
        status: 'Contacted',
        priority: 'Medium',
        value: 0,
        notes: `Reached out via Cold Mail (${nicheName || 'General'}).`
      });
    }).catch(() => { });
  }

  function refreshAllUI() {
    populateNicheDropdowns();
    populateComposeTemplates();
    renderNichesList();
    renderTemplatesLibrary();
    renderLogs();
    updatePreview();
    if (typeof refreshDatasPicker === 'function') refreshDatasPicker();
  }

  /* ── Datas Contact Picker ── */
  const DATAS_STORAGE_KEY = 'verde_os_data_workbooks';
  const DATAS_TOMBSTONE_KEY = 'verde_deleted_ids';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function datasCellText(cell) {
    if (cell == null) return '';
    if (typeof cell === 'object' && !Array.isArray(cell)) {
      return String(cell.v == null ? '' : cell.v).trim();
    }
    return String(cell).trim();
  }

  function loadDatasWorkbooks() {
    let deleted = [];
    try {
      const rawDel = localStorage.getItem(DATAS_TOMBSTONE_KEY);
      const parsedDel = rawDel ? JSON.parse(rawDel) : [];
      if (Array.isArray(parsedDel)) deleted = parsedDel;
    } catch (e) { }

    let list = [];
    try {
      const raw = (window._verdeMemoryStorage && window._verdeMemoryStorage[DATAS_STORAGE_KEY]) || localStorage.getItem(DATAS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (e) { list = []; }

    list = list.filter(w => w && w.id && !w.isDeleted && deleted.indexOf(w.id) === -1);
    if (list.length === 0 && Array.isArray(window.VERDE_DATAS_SEEDS)) {
      list = window.VERDE_DATAS_SEEDS.filter(s => s && s.id && deleted.indexOf(s.id) === -1);
    }
    return list;
  }

  function detectSheetColumns(headerRow) {
    const cols = { email: -1, company: -1, name: -1, location: -1, category: -1, score: 0 };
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
      }
    });
    return cols;
  }

  function extractDatasContacts(workbookId) {
    const workbooks = loadDatasWorkbooks();
    const sentEmails = new Set();
    try {
      readStorage(LOGS_KEY).forEach(l => {
        if (l && l.status === 'Sent' && l.toEmail) sentEmails.add(String(l.toEmail).trim().toLowerCase());
      });
    } catch (e) { }

    const contacts = [];
    const seen = new Set();

    workbooks.forEach(wb => {
      if (workbookId && workbookId !== 'all' && wb.id !== workbookId) return;
      const sheets = Array.isArray(wb.sheets) ? wb.sheets : [];
      sheets.forEach(sh => {
        const rows = Array.isArray(sh.rows) ? sh.rows : [];
        if (rows.length === 0) return;

        let startRow = 0;
        let cols = { email: -1, company: -1, name: -1, location: -1, category: -1, score: 0 };
        if (Array.isArray(sh.headers) && sh.headers.length > 0) {
          cols = detectSheetColumns(sh.headers);
          startRow = 0;
        } else {
          for (let r = 0; r < Math.min(5, rows.length); r++) {
            const detected = detectSheetColumns(rows[r]);
            if (detected.score >= 2 || detected.email !== -1) {
              cols = detected;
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
              if (EMAIL_RE.test(txt)) {
                email = txt;
                emailColUsed = c;
                break;
              }
            }
          }
          if (!email || !EMAIL_RE.test(email)) continue;

          const emailLower = email.toLowerCase();
          const dedupeKey = (workbookId && workbookId !== 'all') ? (wb.id + '|' + emailLower) : emailLower;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);

          let company = cols.company !== -1 ? datasCellText(row[cols.company]) : '';
          let name = cols.name !== -1 ? datasCellText(row[cols.name]) : '';
          const location = cols.location !== -1 ? datasCellText(row[cols.location]) : '';
          const category = cols.category !== -1 ? datasCellText(row[cols.category]) : '';

          if (!company && !name) {
            for (let c = 0; c < row.length; c++) {
              if (c === emailColUsed) continue;
              const txt = datasCellText(row[c]);
              if (txt && txt.toLowerCase() !== 'not available' && !/^\+?\d[\d\s\-()]{5,}$/.test(txt)) {
                company = txt;
                break;
              }
            }
          }

          contacts.push({
            workbookId: wb.id,
            workbookName: wb.title || wb.name || 'Sheet',
            sheetName: sh.name || '',
            email: email,
            company: company || name || '',
            name: name || company || '',
            location: location,
            category: category,
            sent: sentEmails.has(emailLower)
          });
        }
      });
    });

    return contacts;
  }

  let datasActiveIndex = -1;

  function refreshDatasPicker() {
    const wbSelect = document.getElementById('cm-datas-workbook');
    const countEl = document.getElementById('cm-datas-count');
    if (!wbSelect) return;

    const prevVal = wbSelect.value || 'all';
    const workbooks = loadDatasWorkbooks();
    const allContacts = extractDatasContacts('all');

    let opts = `<option value="all">All Datas Sheets (${allContacts.length})</option>`;
    workbooks.forEach(wb => {
      const wbContacts = extractDatasContacts(wb.id);
      if (wbContacts.length > 0) {
        opts += `<option value="${escapeHtml(wb.id)}">${escapeHtml(wb.title || wb.name || 'Untitled')} (${wbContacts.length})</option>`;
      }
    });
    wbSelect.innerHTML = opts;
    if ([...wbSelect.options].some(o => o.value === prevVal)) {
      wbSelect.value = prevVal;
    }

    const currentContacts = extractDatasContacts(wbSelect.value);
    if (countEl) {
      countEl.textContent = `${currentContacts.length} contact${currentContacts.length === 1 ? '' : 's'} ready`;
    }
  }

  function applyDatasContact(contact) {
    if (!contact) return;
    const emailEl = document.getElementById('cm-to-email');
    const nameEl = document.getElementById('cm-to-name');
    const compEl = document.getElementById('cm-to-company');
    const locEl = document.getElementById('cm-to-location');
    const searchEl = document.getElementById('cm-datas-search');
    const dd = document.getElementById('cm-datas-dropdown');

    if (emailEl) emailEl.value = contact.email || '';
    if (nameEl) nameEl.value = contact.name || '';
    if (compEl) compEl.value = contact.company || '';
    if (locEl) locEl.value = contact.location || '';
    if (searchEl) searchEl.value = contact.company && contact.company !== contact.email ? `${contact.company} (${contact.email})` : contact.email;
    if (dd) dd.classList.remove('open');
    datasActiveIndex = -1;
    updatePreview();
  }

  function renderDatasDropdown(queryStr, forceOpen) {
    const wbSelect = document.getElementById('cm-datas-workbook');
    const dd = document.getElementById('cm-datas-dropdown');
    if (!dd) return;

    const wbId = wbSelect ? wbSelect.value : 'all';
    const contacts = extractDatasContacts(wbId);
    const q = String(queryStr || '').trim().toLowerCase();

    const matches = q
      ? contacts.filter(c =>
          (c.company && c.company.toLowerCase().includes(q)) ||
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.location && c.location.toLowerCase().includes(q)) ||
          (c.category && c.category.toLowerCase().includes(q)) ||
          (c.workbookName && c.workbookName.toLowerCase().includes(q))
        )
      : contacts;

    if (matches.length === 0) {
      dd.innerHTML = '<div class="cm-datas-empty">No matching contacts with email found in Datas.</div>';
      if (forceOpen || q) dd.classList.add('open');
      return;
    }

    const shown = matches.slice(0, 60);
    dd.innerHTML = shown.map((c, idx) => {
      const title = c.company || c.name || c.email;
      const subParts = [c.email];
      if (c.location) subParts.push(c.location);
      else if (c.category) subParts.push(c.category);
      return `<div class="cm-datas-item${idx === datasActiveIndex ? ' active' : ''}" data-idx="${idx}">
        <div class="cm-datas-item-main">
          <div class="cm-datas-item-title">${escapeHtml(title)}</div>
          <div class="cm-datas-item-sub">${escapeHtml(subParts.join(' • '))}</div>
        </div>
        <div class="cm-datas-item-meta">
          ${c.sent ? '<span class="cm-datas-badge sent">Sent</span>' : ''}
          <span class="cm-datas-badge" title="${escapeHtml(c.workbookName)}">${escapeHtml(c.workbookName)}</span>
        </div>
      </div>`;
    }).join('');

    dd.querySelectorAll('.cm-datas-item').forEach(item => {
      item.addEventListener('mousedown', function (e) {
        e.preventDefault();
        const idx = parseInt(this.getAttribute('data-idx'), 10);
        if (!isNaN(idx) && shown[idx]) applyDatasContact(shown[idx]);
      });
    });

    if (forceOpen || q) dd.classList.add('open');
  }

  function initColdMail() {
    if (!document.getElementById('cm-send-form')) return;

    ensureStarterWebDevSeed();
    refreshAllUI();
    checkGmailConnection();

    document.querySelectorAll('.cm-tab').forEach(tab => {
      tab.addEventListener('click', function () {
        switchTab(this.getAttribute('data-cm-tab'));
      });
    });

    const btnGotoUpload = document.getElementById('cm-btn-goto-upload');
    if (btnGotoUpload) {
      btnGotoUpload.addEventListener('click', () => switchTab('templates'));
    }

    const btnNewNiche = document.getElementById('cm-btn-new-niche');
    if (btnNewNiche) {
      btnNewNiche.addEventListener('click', () => {
        switchTab('templates');
        const ni = document.getElementById('cm-niche-input');
        if (ni) setTimeout(() => ni.focus(), 40);
      });
    }

    // Gmail Setup Modal controls
    const setupModal = document.getElementById('cm-setup-modal');
    const statusBtn = document.getElementById('cm-gmail-status-btn');
    const closeModalBtn = document.getElementById('cm-close-setup-modal');
    const recheckBtn = document.getElementById('cm-recheck-gmail');
    if (statusBtn && setupModal) statusBtn.addEventListener('click', () => setupModal.classList.add('active'));
    if (closeModalBtn && setupModal) closeModalBtn.addEventListener('click', () => setupModal.classList.remove('active'));
    if (recheckBtn) recheckBtn.addEventListener('click', checkGmailConnection);
    if (setupModal) {
      setupModal.addEventListener('click', function (e) {
        if (e.target === setupModal) setupModal.classList.remove('active');
      });
    }

    // Composer listeners
    const composeNiche = document.getElementById('cm-compose-niche');
    const composeTpl = document.getElementById('cm-compose-template');
    if (composeNiche) composeNiche.addEventListener('change', () => populateComposeTemplates());
    if (composeTpl) composeTpl.addEventListener('change', loadSelectedTemplateIntoComposer);
    ['cm-to-email', 'cm-to-name', 'cm-to-company', 'cm-to-location', 'cm-compose-subject', 'cm-compose-body'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', updatePreview);
    });
    const brandedChk = document.getElementById('cm-branded-card');
    if (brandedChk) brandedChk.addEventListener('change', updatePreview);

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

    // Send Cold Mail Form Submit
    const sendForm = document.getElementById('cm-send-form');
    sendForm.addEventListener('submit', function (e) {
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

      const ctx = {
        name: toName || 'there',
        company: toCompany || 'your company',
        location: toLocation,
        niche: nicheName === 'All Niches' ? 'your industry' : nicheName,
        senderName: getSessionSenderName()
      };
      const isBrandedCard = document.getElementById('cm-branded-card') ? document.getElementById('cm-branded-card').checked : true;
      const isPlainText = !isBrandedCard;
      const mergedSubject = applyTokens(rawSubject, ctx);
      const mergedRawBody = applyTokens(rawBody, ctx);
      const mergedHtml = isPlainText ? '' : renderBrandedEmailHtml(mergedRawBody);
      const mergedText = renderPlainTextBody(mergedRawBody);

      const edgeUrl = getEdgeFunctionUrl();
      const anonKey = (window.VERDE_SUPABASE_CONFIG && window.VERDE_SUPABASE_CONFIG.anonKey) || '';
      if (!edgeUrl || !anonKey) {
        if (window.VerdeToast) window.VerdeToast.error('Supabase configuration missing');
        return;
      }

      const sendBtn = document.getElementById('cm-btn-send');
      if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.classList.add('btn-loading');
      }

      fetch(edgeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + anonKey,
          'apikey': anonKey
        },
        body: JSON.stringify({
          toEmail: toEmail,
          toName: toName,
          subject: mergedSubject,
          bodyHtml: mergedHtml,
          bodyText: mergedText,
          plainTextOnly: isPlainText,
          fromName: getSessionSenderName()
        })
      })
        .then(res => res.json().then(data => ({ ok: res.ok && data && data.ok, data: data || {} })))
        .then(result => {
          const now = new Date().toISOString();
          const logEntry = {
            id: 'CML-' + Date.now(),
            nicheId: nicheId,
            nicheName: nicheName,
            templateId: tplObj ? tplObj.id : '',
            templateName: tplObj ? tplObj.name : 'Custom',
            toEmail: toEmail,
            toName: toName,
            company: toCompany,
            subject: mergedSubject,
            bodyPreview: mergedText.slice(0, 180),
            status: result.ok ? 'Sent' : 'Failed',
            error: result.ok ? '' : (result.data.error || 'Delivery error'),
            providerMessageId: result.data.messageId || '',
            sentBy: getSessionSenderName(),
            sentAt: now,
            createdAt: now,
            updatedAt: now,
            lastModifiedTimestamp: Date.now()
          };

          const logs = getLogs();
          logs.unshift(logEntry);
          writeStorage(LOGS_KEY, logs);
          renderLogs();

          if (result.ok) {
            if (syncCrm) syncLeadToCrm(toEmail, toName, toCompany, nicheName);
            if (window.VerdeToast) window.VerdeToast.success(`Cold mail sent to ${toEmail}`);
            document.getElementById('cm-to-email').value = '';
            document.getElementById('cm-to-name').value = '';
            document.getElementById('cm-to-company').value = '';
            if (document.getElementById('cm-to-location')) document.getElementById('cm-to-location').value = '';
            updatePreview();
          } else {
            if (result.data && result.data.code === 'GMAIL_NOT_CONFIGURED' && setupModal) {
              setupModal.classList.add('active');
            }
            if (window.VerdeToast) window.VerdeToast.error(result.data.error || 'Failed to send email');
          }
        })
        .catch(err => {
          if (window.VerdeToast) window.VerdeToast.error('Edge function unreachable. Open Gmail status to complete setup.');
          if (setupModal) setupModal.classList.add('active');
          console.error('[Cold Mail] Send failed:', err);
        })
        .finally(() => {
          if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.classList.remove('btn-loading');
          }
        });
    });

    // Clear Sent History Button
    const clearLogsBtn = document.getElementById('cm-btn-clear-logs');
    if (clearLogsBtn) {
      clearLogsBtn.addEventListener('click', function () {
        const curLogs = getLogs();
        if (!curLogs || curLogs.length === 0) {
          if (window.VerdeToast) window.VerdeToast.info('Sent history is already empty.');
          return;
        }
        if (!window.confirm(`Clear all ${curLogs.length} sent history record(s)?`)) return;
        try {
          const delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]');
          const set = new Set(Array.isArray(delIds) ? delIds : []);
          curLogs.forEach(l => { if (l && l.id) set.add(l.id); });
          localStorage.setItem('verde_deleted_ids', JSON.stringify(Array.from(set)));
        } catch (e) { }
        if (window.verdeSupabase) {
          window.verdeSupabase.from('cold_mail_logs').delete().neq('id', '').catch(() => { });
        }
        writeStorage(LOGS_KEY, []);
        renderLogs();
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
        reader.onload = function (ev) {
          const content = String((ev.target && ev.target.result) || '');
          const bodyEl = document.getElementById('cm-tpl-body');
          const nameEl = document.getElementById('cm-tpl-name');
          const subjEl = document.getElementById('cm-tpl-subject');
          const hintEl = document.getElementById('cm-tpl-filename-hint');

          if (bodyEl) bodyEl.value = content;
          if (nameEl && !nameEl.value.trim()) {
            nameEl.value = file.name.replace(/\.(html?|txt)$/i, '');
          }
          const titleMatch = content.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          if (subjEl && !subjEl.value.trim() && titleMatch && titleMatch[1]) {
            subjEl.value = titleMatch[1].trim();
          }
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
      tplForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const editId = document.getElementById('cm-tpl-edit-id').value.trim();
        const nicheId = document.getElementById('cm-tpl-niche').value;
        const nicheObj = getNiches().find(n => n.id === nicheId);
        const name = document.getElementById('cm-tpl-name').value.trim();
        const subject = document.getElementById('cm-tpl-subject').value.trim();
        const bodyVal = document.getElementById('cm-tpl-body').value.trim();
        const fileEl = document.getElementById('cm-tpl-file');
        const fileName = (fileEl && fileEl.files && fileEl.files[0]) ? fileEl.files[0].name : '';

        const all = readStorage(TEMPLATES_KEY, STARTER_TEMPLATES);
        const now = new Date().toISOString();

        let savedTplId = editId;
        if (editId) {
          const updated = all.map(t => t.id === editId ? Object.assign({}, t, {
            nicheId: nicheId,
            nicheName: nicheObj ? nicheObj.name : '',
            name: name,
            subject: subject,
            bodyHtml: bodyVal,
            fileName: fileName || t.fileName || '',
            updatedAt: now,
            lastModifiedTimestamp: Date.now()
          }) : t);
          writeStorage(TEMPLATES_KEY, updated);
          if (window.VerdeToast) window.VerdeToast.success('Template updated');
        } else {
          savedTplId = 'TPL-' + Date.now();
          all.unshift({
            id: savedTplId,
            nicheId: nicheId,
            nicheName: nicheObj ? nicheObj.name : '',
            name: name,
            subject: subject,
            bodyHtml: bodyVal,
            bodyText: bodyVal.replace(/<[^>]+>/g, ' ').trim(),
            fileName: fileName,
            createdBy: getSessionSenderName(),
            createdAt: now,
            updatedAt: now,
            lastModifiedTimestamp: Date.now()
          });
          writeStorage(TEMPLATES_KEY, all);
          if (window.VerdeToast) window.VerdeToast.success(`Saved "${name}" under ${nicheObj ? nicheObj.name : 'niche'}`);
        }

        document.getElementById('cm-tpl-edit-id').value = '';
        document.getElementById('cm-tpl-form-title').textContent = 'Upload or Create Template';
        tplForm.reset();
        document.getElementById('cm-tpl-filename-hint').textContent = '';
        refreshAllUI();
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
      nicheForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const input = document.getElementById('cm-niche-input');
        const name = input ? input.value.trim() : '';
        if (!name) return;
        const all = readStorage(NICHES_KEY, STARTER_NICHES);
        if (all.some(n => !n.isDeleted && n.name.toLowerCase() === name.toLowerCase())) {
          if (window.VerdeToast) window.VerdeToast.warning('This niche already exists');
          return;
        }
        const now = new Date().toISOString();
        all.push({
          id: 'NICHE-' + Date.now(),
          name: name,
          description: '',
          createdAt: now,
          updatedAt: now,
          lastModifiedTimestamp: Date.now()
        });
        writeStorage(NICHES_KEY, all);
        input.value = '';
        refreshAllUI();
        if (window.VerdeToast) window.VerdeToast.success(`Added niche: ${name}`);
      });
    }

    // Library & Logs filters
    ['cm-tpl-filter-niche', 'cm-tpl-search'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', renderTemplatesLibrary);
    });
    ['cm-logs-filter-niche', 'cm-logs-filter-status', 'cm-logs-search'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', renderLogs);
    });

    window.addEventListener('verde:cold-mail-updated', refreshAllUI);
    window.addEventListener('verde:datas-updated', refreshDatasPicker);
    window.addEventListener('verde:supabase-ready', refreshDatasPicker);

    const datasWbSel = document.getElementById('cm-datas-workbook');
    const datasSearchEl = document.getElementById('cm-datas-search');
    const datasDd = document.getElementById('cm-datas-dropdown');
    if (datasWbSel) {
      datasWbSel.addEventListener('change', () => {
        refreshDatasPicker();
        if (datasSearchEl) renderDatasDropdown(datasSearchEl.value, true);
      });
    }
    if (datasSearchEl && datasDd) {
      datasSearchEl.addEventListener('focus', () => {
        datasActiveIndex = -1;
        renderDatasDropdown(datasSearchEl.value, true);
      });
      datasSearchEl.addEventListener('input', () => {
        datasActiveIndex = -1;
        renderDatasDropdown(datasSearchEl.value, true);
      });
      datasSearchEl.addEventListener('keydown', (e) => {
        const items = datasDd.querySelectorAll('.cm-datas-item');
        if (!datasDd.classList.contains('open') || items.length === 0) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          datasActiveIndex = (datasActiveIndex + 1) % items.length;
          items.forEach((el, i) => el.classList.toggle('active', i === datasActiveIndex));
          items[datasActiveIndex].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          datasActiveIndex = (datasActiveIndex - 1 + items.length) % items.length;
          items.forEach((el, i) => el.classList.toggle('active', i === datasActiveIndex));
          items[datasActiveIndex].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const pick = datasActiveIndex >= 0 ? items[datasActiveIndex] : items[0];
          if (pick) pick.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        } else if (e.key === 'Escape') {
          datasDd.classList.remove('open');
        }
      });
      document.addEventListener('click', (e) => {
        const picker = document.getElementById('cm-datas-picker');
        if (picker && !picker.contains(e.target)) {
          datasDd.classList.remove('open');
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initColdMail);
  } else {
    initColdMail();
  }
})();
