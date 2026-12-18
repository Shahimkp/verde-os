/* ==========================================================================
   VERDE OS — DATAS MODULE SEED DATA
   Pre-loaded example workbooks structured from user-provided sheets
   ========================================================================== */
(function () {
  'use strict';

  function makeCell(v, opts) {
    opts = opts || {};
    var c = { v: v == null ? '' : String(v) };
    if (opts.bg) c.bg = opts.bg;
    if (opts.color) c.color = opts.color;
    if (opts.bold) c.bold = true;
    if (opts.link) c.link = opts.link;
    if (opts.comment) c.comment = opts.comment;
    return c;
  }

  var REGION_STYLES = {
    UAE: { bg: '#E2EFDA', bold: true },
    'Worldwide (remote)': { bg: '#DDEBF7', bold: true },
    India: { bg: '#FFF2CC', bold: true }
  };

  var NOW = '2026-12-18T08:00:00.000Z';

  window.VERDE_DATAS_SEEDS = [
    /* 1. Client Credentials Vault (Sheet1) */
    {
      id: 'WB-CREDS-01',
      title: 'CLIENT CREDENTIALS',
      department: 'Executive',
      category: 'Credentials',
      folderPath: 'Verde Labs » Executive » Client Credentials',
      isStarred: true,
      sheetMode: 'credentials',
      isSensitive: true,
      pinHash: '',
      allowedRoles: ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director'],
      createdBy: 'Shahim',
      updatedBy: 'Shahim',
      createdAt: NOW,
      updatedAt: NOW,
      sheets: [
        {
          id: 'SH-CREDS-1',
          name: 'Sheet1',
          boxes: [
            {
              id: 'BOX-CABO',
              title: 'CABO TOURS & TRAVELS',
              color: '#2F5597',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderStyle: 'box',
              sections: [
                {
                  id: 'SEC-CABO-GMAIL',
                  name: 'GMAIL',
                  color: '#BDD7EE',
                  items: [
                    { id: 'CR-1', accountId: 'admin@cabotravel.com', password: 'cabocrm2026', url: 'mailto:admin@cabotravel.com', note: '' }
                  ]
                },
                {
                  id: 'SEC-CABO-DOM',
                  name: 'DOMAIN',
                  color: '#BDD7EE',
                  items: [
                    { id: 'CR-2', accountId: 'www.cabotourskerala.in', password: 'middhys gmail', url: 'https://www.cabotourskerala.in/', note: '' }
                  ]
                }
              ]
            },
            {
              id: 'BOX-DIGITECH',
              title: 'DIGITECH',
              color: '#FFD966',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderStyle: 'box',
              sections: [
                { id: 'SEC-DIG-GMAIL', name: 'GMAIL', color: '#BDD7EE', items: [] },
                { id: 'SEC-DIG-DOM', name: 'DOMAIN', color: '#BDD7EE', items: [] }
              ]
            },
            {
              id: 'BOX-AEROCORE',
              title: 'AEROCORE',
              color: '#404040',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderStyle: 'box',
              sections: [
                {
                  id: 'SEC-AERO-GMAIL',
                  name: 'GMAIL',
                  color: '#BDD7EE',
                  items: [
                    { id: 'CR-3', accountId: 'aerocoreuae@gmail.com', password: 'Airfilters123', url: 'mailto:aerocoreuae@gmail.com', note: '' },
                    { id: 'CR-4', accountId: 'sales@aerocoreuae.com', password: '', url: 'mailto:sales@aerocoreuae.com', note: '' },
                    { id: 'CR-5', accountId: 'purchase@aerocoreuae.com', password: '', url: 'mailto:purchase@aerocoreuae.com', note: '' }
                  ]
                },
                { id: 'SEC-AERO-IG', name: 'INSTAGRAM', color: '#E7E6E6', items: [] },
                {
                  id: 'SEC-AERO-DOM',
                  name: 'DOMAIN',
                  color: '#E7E6E6',
                  items: [
                    { id: 'CR-6', accountId: 'aerocoreuae.com', password: 'Airfilters123', url: 'https://aerocoreuae.com', note: '' }
                  ]
                }
              ]
            },
            {
              id: 'BOX-MSTILES',
              title: 'MS TILES',
              color: '#FF0000',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderStyle: 'box',
              sections: [
                { id: 'SEC-MS-GMAIL', name: 'GMAIL', color: '#BDD7EE', items: [] },
                {
                  id: 'SEC-MS-IG',
                  name: 'INSTAGRAM',
                  color: '#E7E6E6',
                  items: [
                    { id: 'CR-7', accountId: 'mstiles__agencies', password: 'Mstiles@2000', url: '', note: '' }
                  ]
                },
                {
                  id: 'SEC-MS-FB',
                  name: 'FACEBOOK',
                  color: '#4472C4',
                  items: [
                    { id: 'CR-8', accountId: '7736203924', password: 'ewanzafar123', url: '', note: '' }
                  ]
                }
              ]
            },
            {
              id: 'BOX-TERRA',
              title: 'TERRA ROOF',
              color: '#C55A11',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderStyle: 'box',
              sections: [
                { id: 'SEC-TR-EMAIL', name: 'EMAIL', color: '#BDD7EE', items: [] },
                {
                  id: 'SEC-TR-IG',
                  name: 'INSTAGRAM',
                  color: '#E7E6E6',
                  items: [
                    { id: 'CR-9', accountId: 'terra__roofing', password: 'Terra@2026', url: '', note: '' }
                  ]
                },
                {
                  id: 'SEC-TR-FB',
                  name: 'FACEBOOK',
                  color: '#4472C4',
                  items: [
                    { id: 'CR-10', accountId: '7736203924', password: 'ewanzafar123', url: '', note: '' }
                  ]
                }
              ]
            },
            {
              id: 'BOX-VERDELABS',
              title: 'VERDELABS',
              color: '#2F5597',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderStyle: 'box',
              sections: [
                {
                  id: 'SEC-VL-GMAIL',
                  name: 'GMAIL',
                  color: '#BDD7EE',
                  items: [
                    { id: 'CR-11', accountId: 'verdelabs.ai@gmail.com', password: 'VerdeStudios_786', url: 'mailto:verdelabs.ai@gmail.com', note: '' },
                    { id: 'CR-12', accountId: 'verdelabs.media@gmail.com', password: 'Verdemedia@786', url: 'mailto:verdelabs.media@gmail.com', note: '' },
                    { id: 'CR-13', accountId: 'verdeodomains@gmail.com', password: '', url: 'mailto:verdeodomains@gmail.com', note: 'Secondary Domains' }
                  ]
                },
                {
                  id: 'SEC-VL-IG',
                  name: 'INSTAGRAM',
                  color: '#E7E6E6',
                  items: [
                    { id: 'CR-14', accountId: 'verdelabs.co', password: 'Verdelabs@786', url: '', note: '' },
                    { id: 'CR-15', accountId: 'verdemedia.co', password: 'Verdelabs.ai@2', url: '', note: '' }
                  ]
                },
                {
                  id: 'SEC-VL-DOM',
                  name: 'DOMAIN',
                  color: '#E7E6E6',
                  items: [
                    { id: 'CR-16', accountId: 'verdelabs.in', password: '', url: 'https://verdelabs.in', note: '' },
                    { id: 'CR-17', accountId: 'Shahimofficiall@gmail.com', password: 'Verdelabs@786', url: 'mailto:Shahimofficiall@gmail.com', note: '' }
                  ]
                },
                {
                  id: 'SEC-VL-GH',
                  name: 'GITHUB',
                  color: '#FFFF00',
                  items: [
                    { id: 'CR-18', accountId: 'verdelabs.ai@gmail.com', password: 'Verdelabs.ai@786', url: 'https://github.com', note: '' }
                  ]
                }
              ]
            }
          ]
        }
      ]
    },

    /* 2. November Sale (Categorized Boxes + Dual Sub-Tables) */
    {
      id: 'WB-NOV-SALE-01',
      title: 'November Sale',
      department: 'Sales & CRM',
      category: 'Sales',
      folderPath: 'Verde Labs » Sales & CRM » November Campaign',
      isStarred: false,
      sheetMode: 'sectioned',
      isSensitive: false,
      pinHash: '',
      allowedRoles: ['*'],
      createdBy: 'Shahim',
      updatedBy: 'Shahim',
      createdAt: NOW,
      updatedAt: NOW,
      sheets: [
        {
          id: 'SH-NOV-1',
          name: 'November Sale',
          sections: [
            {
              id: 'SEC-MARBLE',
              title: 'Marble',
              color: '#0D4DA1',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              borderStyle: 'box',
              tables: [
                {
                  id: 'TBL-MARBLE-REF',
                  title: 'References / Targets',
                  headers: ['REFERENCES / TARGETS', 'DATA'],
                  rows: [
                    ['Kattamadam The Marble Query', 'Insta / Website'],
                    ['A Class Marble', 'Insta / Website'],
                    ['Le Marbles', 'Insta / Website'],
                    ['MG Group', 'Insta / Website']
                  ]
                },
                {
                  id: 'TBL-MARBLE-AUD',
                  title: 'Target Audience',
                  headers: ['S.NO', 'NAME', 'NUMBER', 'LOCATION', 'WEAKNESS', 'OPPORTUNITY', 'WIN / LOSS'],
                  rows: [
                    ['1', 'Marble Mahal', '8113888444', 'Vadakara', 'Instagram', 'SMM', ''],
                    ['2', 'Benoy Marbles & Granites', '95392 10000', 'Trivandrum , Calicut', 'Instagram', 'SMM', ''],
                    ['3', 'Stone city', '95621 82244', 'Feroke , Chungam', 'Instagram', 'SMM', ''],
                    ['4', 'Capital Marbles & Granites', '95626 77888', 'Pantheerankavu', 'Instagram , Website', 'SMM , Website', ''],
                    ['5', 'Toskana Marbles', '85473 05360', 'Malappuram', 'Instagram', 'SMM', ''],
                    ['6', 'CP Marbles', '95266 66644', 'Palakkal', 'Instagram', 'SMM', ''],
                    ['7', 'Allama Marbles', '9447088561', 'Chungam', 'Instagram', 'SMM', '']
                  ]
                }
              ]
            },
            {
              id: 'SEC-RESORTS',
              title: 'Resorts',
              color: '#0D4DA1',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              borderStyle: 'box',
              tables: [
                {
                  id: 'TBL-RESORTS-REF',
                  title: 'Reference / Competitors',
                  headers: ['SI.NO', 'NAME', 'PLACE'],
                  rows: [
                    ['1', 'Nexstay Karimb Resort', 'Anakampozhil , calicut'],
                    ['2', 'Vythiri Mist Resort', 'Vythiri , Wayanad'],
                    ['3', 'Vyna Hillock Resort', 'Wayanad'],
                    ['4', 'Theyila Resort', 'wayanad'],
                    ['5', 'The Willow Resort', 'Wayanad']
                  ]
                },
                {
                  id: 'TBL-RESORTS-AUD',
                  title: 'Target Audience',
                  headers: ['SI NO', 'NAME', 'PHONE', 'LOCATION', 'WEAKNESS', 'OPPORTUNITY', 'WIN / LOSS'],
                  rows: [
                    ['1', 'Sterling Vythiri Wayanad', '79697 92029', 'Vythiri , Wayanad', 'Instagram', 'SMM', ''],
                    ['2', 'Jungle view Resort', '62822 34748', 'Mananthavadi , Wayanad', 'Instagram', 'SMM', ''],
                    ['3', 'Cicodas Nature Resort', '91235 02630', 'Thrikkaipatta , Wayanad', 'Instagram', 'SMM', ''],
                    ['4', 'La Villagio Resort', '94469 76000', 'Wayanad', 'Instagram', 'SMM', ''],
                    ['5', 'Himadri Retreat', '99612 30114', 'Wayanad', 'Instagram', 'SMM', ''],
                    ['6', 'Konfudha', '99612 30114', 'Wayanad', 'Instagram', 'SMM', '']
                  ]
                }
              ]
            },
            {
              id: 'SEC-LIGHTS',
              title: 'Lights',
              color: '#0D4DA1',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              borderStyle: 'box',
              tables: [
                {
                  id: 'TBL-LIGHTS-REF',
                  title: 'Reference / Competitors',
                  headers: ['SI.NO', 'NAME', 'PLACE'],
                  rows: []
                },
                {
                  id: 'TBL-LIGHTS-AUD',
                  title: 'Target Audience',
                  headers: ['SI NO', 'NAME', 'PHONE', 'LOCATION', 'WEAKNESS', 'OPPORTUNITY', 'WIN / LOSS'],
                  rows: []
                }
              ]
            },
            {
              id: 'SEC-BRICKS',
              title: 'Bricks',
              color: '#0D4DA1',
              fontFamily: 'Inter, sans-serif',
              fontSize: '14px',
              borderStyle: 'box',
              tables: [
                {
                  id: 'TBL-BRICKS-REF',
                  title: 'Reference / Competitors',
                  headers: ['SI.NO', 'NAME', 'PLACE'],
                  rows: []
                },
                {
                  id: 'TBL-BRICKS-AUD',
                  title: 'Target Audience',
                  headers: ['SI NO', 'NAME', 'PHONE', 'LOCATION', 'WEAKNESS', 'OPPORTUNITY', 'WIN / LOSS'],
                  rows: []
                }
              ]
            }
          ]
        }
      ]
    },

    /* 3. No Website Leads + Notes (Multi-Tab Grid) */
    {
      id: 'WB-NO-WEB-01',
      title: 'Businesses Without Website UAE',
      department: 'Sales & CRM',
      category: 'Leads',
      folderPath: 'Verde Labs » Sales & CRM » Dubai Prospects',
      isStarred: true,
      sheetMode: 'grid',
      isSensitive: false,
      pinHash: '',
      allowedRoles: ['*'],
      createdBy: 'Shahim',
      updatedBy: 'Shahim',
      createdAt: NOW,
      updatedAt: NOW,
      sheets: [
        {
          id: 'SH-NWL-1',
          name: 'No Website Leads',
          headers: ['Business Name', 'Email', 'Phone Number', "Owner's Number", 'Category', 'Location', 'Website Opportunity', 'Status', 'Done by'],
          rows: [
            ['Silver Tower', 'Not Available', '+971 4 451 8805', '', 'Real estate school', 'Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Four Apple Real Estate', makeCell('markeing@fourapplerealestate.com', { link: 'mailto:markeing@fourapplerealestate.com' }), '+971 50 985 2155', '', 'Real estate agency', 'The Opus by Omniyat - office number B602 - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Primedale Properties', makeCell('info@primedale.ae', { link: 'mailto:info@primedale.ae' }), '+971 4 529 3974', '', 'Real estate agency', 'Court Tower, The Court Tower - Office 802, 8th Floor - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Primrose Real Estate', makeCell('info@primroserealestatedubai.com', { link: 'mailto:info@primroserealestatedubai.com' }), '+971 4 361 8696', '', 'Real estate agency', 'DAMAC XL Tower - 1802 - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['I M J Real Estate Brokers (L.L.C)', makeCell('info@imjrealestate.com', { link: 'mailto:info@imjrealestate.com' }), '+971 4 447 7109', '', 'Real estate agency', '703 Bayswater St - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['XSELL Real Estate', 'info@xsellrealestate.ae', '+971 52 738 3108', '', 'Real estate consultant', 'The Citadel Tower - Office 1205 Marasi Dr - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Grace House Properties', 'info@gracehouseproperties.com', '+971 50 102 5961', '', 'Real estate agency', 'Tower, The Bay Gate - Office 1403 Al saada St - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Beautiful Life Real Estate', 'realestateblife@gmail.com', '+971 58 556 6999', '', 'Real estate consultant', 'The Prism - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Monet Real Estate L.L.C', 'info@monet.ae', '+971 52 320 8619', '', 'Real estate agency', '512 Binary Tower - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Mortgage Consultant Nishaant', 'Not Available', '+971 58 514 0567', '', 'Mortgage broker', 'The Bay Gate - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Almir Real Estate Broker', 'nfo@almir.ae', '+971 4 243 6941', '', 'Real estate agency', 'UNIT 2002, Ontario Tower Business Bay - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['STIFFENERS REAL ESTATE VALUATION SERVICES L.L.C.', makeCell('info@spvcme.com', { link: 'mailto:info@spvcme.com', comment: 'Email came from scraper. Domain does not exactly match the business name, confirm before using.' }), '+971 50 155 1433', '', 'Real estate appraiser', 'Burlington tower - Office No.1505, 15th floor - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Contacted', 'Shahim'],
            ['Arthur Mackenzy Real Estate', 'marketing@arthurmackenzy.com', '+971 4 589 8266', '', 'Real estate agency', 'Office No. 2102 - Burlington Tower - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['MSA REAL ESTATE', 'info@msadubaiproperties.com', '+971 58 904 5505', '', 'Business center', 'Ground floor, Ontario Tower - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Sarh Al Budoor Realty', 'info@sarhalbudoor.ae', '+971 56 768 8806', '', 'Real estate agent', 'Street - Floor 19, The Binary by OMNIYAT - Marasi Dr - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Manzel Estate', 'info@manzelestate.com', '+971 52 774 4434', '', 'Real estate agency', 'Office 711, Binary Tower - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Ziar Properties', makeCell('info@ziarproperties.com', { link: 'mailto:info@ziarproperties.com' }), '+971 50 140 1993', '', 'Real estate agency', 'Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Capital Expert Real Estate', 'info@capitalexpertre.com', '+971 4 410 6770', '', 'Real estate consultant', 'Ontario Tower Level 10 office 1002 - Business Bay - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', ''],
            ['Modern homes properties LLC', 'info@modernhomes.ae', '+971 54 487 8781', '', 'Real estate agency', 'Parklane tower office 1401 - Dubai', makeCell('High', { bg: '#C6EFCE', bold: true }), 'Not Contacted', '']
          ]
        },
        {
          id: 'SH-NWL-2',
          name: 'Notes',
          headers: ['Topic', 'Details'],
          rows: [
            ['How this list was built', ''],
            ['Source', 'maps-scraper CSV (final, fully processed export): 410 businesses (Dubai real estate / property). Kept only rows with an empty Website field: 66 businesses.'],
            ['Duplicates', 'None found (checked Place ID, phone and name).'],
            ['Name', 'Cleaned: removed SEO text after "|" and trailing Arabic text after " - ". Everything else unchanged.'],
            ['Category', 'Primary (first) Google Maps category only.'],
            ['Location', 'Google Maps address with ", United Arab Emirates" removed.'],
            ["Owner's Number", 'Not available in the scraped data. Left blank to fill in manually.'],
            ['Email', 'Opulenza, Win Win Universe and Stiffeners came from scrape; confirm domain before use. Blank means none found.'],
            ['Instagram', 'The scrape returned no Instagram links for any of these businesses.'],
            ['Scrape status', 'Final export: all rows fully processed, no pending data.'],
            ['Website check', 'Google Maps does not always list a business website. Point Blank & Four Apple appear to have one. Verify before pitching.'],
            ['Website Opportunity = High', 'Has a phone number AND Google profile is claimed AND 5+ reviews.'],
            ['Website Opportunity = Low', 'Missing phone, OR unclaimed profile, OR fewer than 5 reviews.'],
            ['Status', 'Defaulted to "Not Contacted".'],
            ['Sort order', 'High opportunity first, then by number of reviews (highest first).']
          ]
        }
      ]
    },

    /* 4. Remote Freelance Leads + Read me (Multi-Tab Grid) */
    {
      id: 'WB-REMOTE-LEADS-01',
      title: 'Lead Scrap 3 — Remote Freelance Leads',
      department: 'Sales & CRM',
      category: 'Leads',
      folderPath: 'Verde Labs » Sales & CRM » Remote Leads',
      isStarred: false,
      sheetMode: 'grid',
      isSensitive: false,
      pinHash: '',
      allowedRoles: ['*'],
      createdBy: 'Shahim',
      updatedBy: 'Shahim',
      createdAt: NOW,
      updatedAt: NOW,
      sheets: [
        {
          id: 'SH-RL-1',
          name: 'Leads',
          headers: ['#', 'Region', 'Platform', 'Category', 'Lead type', 'Client / Company', 'Requirement', 'Location (as stated)', 'Budget (as stated)', 'Posted (as shown)', 'Public email', 'Contact route', 'Link', 'Notes'],
          rows: [
            ['1', 'UAE', 'Twine', 'E-commerce', 'Client project', 'YAS Solutions LLC (Dubai phone retailer)', 'Mobile-first e-commerce storefront: Arabic/Urdu + 4 languages with RTL, Tabby/Tamara instalments, VAT checkout, retainer', 'Dubai, UAE (UAE-only applicants)', '$3,000-$5,000', 'Posted 5 days ago', 'Not published', 'Contact via Twine', 'https://www.twine.net/projects/b9ruy0-mobile-retail-ecommerce-build-ecommerce-developer-in-united-arab-emirates-job', 'Free accounts hit limit; Twine Pro can still apply.'],
            ['2', 'UAE', 'Upwork', 'E-commerce', 'Client project', 'Hookah / specialty products brand', 'Responsive e-commerce site (Shopify/WooCommerce), UAE payment integrations, conversion advice', 'Dubai preferred', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/jobs/~022068291331954660039', 'Check payment-gateway policies before pitching.'],
            ['3', 'UAE', 'Upwork', 'CRM', 'Client project', 'Dubai real estate agent', 'WhatsApp Business API setup + CRM integration + Claude AI for lead outreach at scale', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/jobs/~022067111926136759912', ''],
            ['4', 'UAE', 'Freelancer.com (.pk listing)', 'CRM', 'Client project', 'Coretrst Technical Services L.L.C', 'Zoho CRM, Zoho Books API, REST API integration, Anthropic/Claude API, Zapier', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Bid on Freelancer.com', 'https://www.freelancer.pk/jobs/zoho-crm/', 'Find project by company name.'],
            ['5', 'UAE', 'Freelancer.com', 'CRM', 'Client project', 'RERA-licensed Dubai real estate brokerage', 'Zoho CRM Plus consultant: 8 weeks then maintenance; Zoho Books, Campaigns, JustCall integration', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Bid on Freelancer.com', 'https://www.freelancer.com/projects/analytics/zoho-crm-consultant-for-dubai', 'Status shows In Progress.'],
            ['6', 'UAE', 'Workana', 'E-commerce', 'Client project', 'UAE reseller business', 'Turnkey e-commerce site with supplier catalog sync, order processing, branding, SEO, CRM', 'UAE', 'Not shown', 'Not shown', 'Not published', 'Apply on Workana', 'https://www.workana.com/job/e-commerce-platform-integrated-with-supplier-products', ''],
            ['7', 'UAE', 'Twine (via Naukrigulf)', 'E-commerce', 'Client project', 'Lifestyle brand', 'Visually driven e-commerce site: mobile responsive, Meta ads integration guidance', 'Dubai, UAE', 'Not shown', 'Posted 13 hrs ago', 'Not published', 'Apply via listing', 'https://m.naukrigulf.com/freelance-web-developer-jobs-in-dubai-uae-in-twine-1-to-7-years-n-cd-20010162-jid-081025500720', ''],
            ['8', 'UAE', 'Freelancer.in', 'E-commerce', 'Client project', 'Unnamed', 'E-commerce website of 10+ pages; trade license advantage', 'UAE inferred', 'Not shown', 'Not shown', 'Not published', 'Bid on Freelancer.com', 'https://www.freelancer.in/projects/ecommerce/website-design-maintenance', 'Low confidence.'],
            ['9', 'India', 'Upwork', 'Website', 'Client project', 'Amaze24.com', 'Complete WordPress redevelopment and performance optimisation', 'Client: Indore, India', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/jobs/~022068343107304046258', '$868 spent, 10 hires.'],
            ['10', 'India', 'Upwork', 'Website', 'Client project', 'Medical practice site', 'Modern WordPress redesign without losing SEO or existing functionality', 'Client: Narwana, India', 'Not shown', 'Posted 3 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/WordPress-Expert-Needed-Redesign-Established-Medical-Website-SEO-Functionality-Loss_~022096104741983592792/', '$1.3K spent, 23 hires.'],
            ['11', 'India', 'Upwork', 'Website', 'Client project', 'Individual client (Tech & IT)', 'Professional business website', 'Client: India', 'Not shown', 'Posted 3 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/jobs/~022065353625194235167', ''],
            ['12', 'India', 'Upwork', 'Website', 'Client project', 'Export business (India)', 'Custom-coded corporate website; Hostinger hosting & domain ready', 'India', 'Not shown', 'Posted last week', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/jobs/~022067093119676980129', ''],
            ['13', 'India', 'Upwork', 'Website', 'Client project', 'Business (India)', 'Clean, modern UX-focused business website', 'Client: India', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Professional-Business-Website-Developer_~022104997908939722377/', 'New client account.'],
            ['14', 'India', 'Upwork', 'E-commerce', 'Client project', 'Luxury fashion / jewellery brand', 'Creative web designer & developer for luxury brand website', 'Client: India', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Looking-for-Creative-Web-Designer-Developer-for-Luxury-Fashion-Jewellery-Brand-Website_~022095136840784176907/', ''],
            ['15', 'India', 'LinkedIn (via LaraJobs)', 'Website', 'Client project', 'cdmon India (Iridium Cloud Systems)', 'Freelance partner website developers for business sites, WP/Woo/Shopify, redesigns', 'Remote (cdmon India)', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://larajobs.com/jobs/cdmon-india-freelance-partner-website-developer-8426', 'White-label partner route.'],
            ['16', 'Worldwide (remote)', 'Upwork', 'ERP', 'Client project', 'Name not shown', 'Senior Odoo ERP consultant & developer; remote; 12-month renewable contract', 'Remote (India/UAE eligible)', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Senior-Odoo-ERP-Consultant-Developer-Remote_~022067701916205256359/', 'Best location fit in ERP group.'],
            ['17', 'Worldwide (remote)', 'Upwork', 'ERP', 'Client project', 'Name not shown', 'Odoo developer for custom module development and ERP implementation', 'Worldwide', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Odoo-Developer-for-Custom-Module-Development-ERP-Implementation_~022125852594891268330/', ''],
            ['18', 'Worldwide (remote)', 'Upwork', 'ERP', 'Client project', 'Name not shown', 'Odoo developer to join a growing team', 'Worldwide', 'Not shown', 'Posted yesterday', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Odoo-developer_~022071934933058264504/', ''],
            ['19', 'Worldwide (remote)', 'Upwork', 'ERP', 'Client project', 'Name not shown', 'Odoo-based AI-powered SaaS OS: multilingual, multi-currency, multi-tax (Dubai wholesaler example)', 'Worldwide', 'Not shown', 'Not shown', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Odoo-Based-Powered-SaaS-Operating-System_~022079541456483697104/', 'Large custom build.'],
            ['20', 'Worldwide (remote)', 'Freelancer.com', 'ERP', 'Client project', 'Name not shown', 'ERP and CRM system (Odoo, ERPNext, Zoho, or custom build)', 'Not stated', 'Not shown', 'Not shown', 'Not published', 'Bid on Freelancer.com', 'https://www.fi.freelancer.com/projects/crm/erp-crm-system-developer-needed', ''],
            ['21', 'Worldwide (remote)', 'Freelancer.com', 'ERP', 'Client project', 'Name not shown', 'Migrate Zoho/Excel to Odoo Enterprise + website + e-commerce + Python CPQ', 'Not stated', 'Not shown', 'Not shown', 'Not published', 'Bid on Freelancer.com', 'https://www.freelancer.co.uk/jobs/erp', ''],
            ['22', 'Worldwide (remote)', 'Freelancer.com (.in)', 'ERP', 'Client project', 'Name not shown', 'Create, expand & stabilise Odoo/ERPNext Sales, CRM and Projects modules', 'Not stated', 'Avg bid INR 460/hr', '51 bids', 'Not published', 'Bid on Freelancer.com', 'https://www.freelancer.in/jobs/odoo/', ''],
            ['23', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Name not shown', 'Zoho CRM setup, Creator apps, Books, Deluge scripting, API integrations', 'Worldwide', '$15-$40/hr', 'Posted yesterday', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Zoho-CRM-Setup-and-Integration_~022089246669095818894/', ''],
            ['24', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Agriculture produce export business', 'Zoho CRM + Books setup for leads, orders, contracts, USD invoices', 'Worldwide', '$1,500 fixed', 'Posted last month', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Zoho-CRM-Setup-for-Export-Business_~022064712140024900349/', ''],
            ['25', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Name not shown', 'Odoo CRM expert consultant', 'Worldwide', 'Hourly', 'Posted 3 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Odoo-CRM-Expert-Consultant_~022090306124981815719/', ''],
            ['26', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Name not shown', 'Ongoing Zoho CRM & Deluge development', 'Worldwide', 'Not shown', 'Posted 3 days ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Zoho-CRM-Deluge-Developer-Needed_~022103215819347125133/', ''],
            ['27', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Name not shown', 'Zoho CRM review, automation & business process optimisation', 'Worldwide', 'Not shown', 'Posted 3 days ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Zoho-CRM-Developer-Needed-for-CRM-Setup-Automation-Business-Process-Improvement_~022074569980764782654/', ''],
            ['28', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Name not shown', 'Production-ready real estate CRM + property portal from scratch', 'Worldwide', 'Not shown', 'Posted 3 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Full-Stack-Developer-Needed-for-Real-Estate-CRM-Property-Portal_~022095895009118284492/', ''],
            ['29', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Real estate company', 'Custom property management OS + CRM with AI & automation', 'Worldwide', 'Not shown', 'Not shown', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Hiring-Builder-Developer_~022107552680463911636/', ''],
            ['30', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Name not shown', 'Custom AI-powered CRM platform from the ground up', 'Worldwide', 'Not shown', 'Posted 2 weeks ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Driven-Custom-CRM-Platform_~022104905242555048942/', ''],
            ['31', 'Worldwide (remote)', 'Upwork', 'CRM', 'Client project', 'Agency building for client', 'Real estate CRM platform with AI lead/client/property pipelines', 'Worldwide', 'Not shown', 'Posted 6 days ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Full-Stack-Developer-Real-Estate-CRM-with-Features_~022070160523833624614/', ''],
            ['32', 'Worldwide (remote)', 'Upwork', 'E-commerce', 'Client project', 'Name not shown', 'Build an e-commerce website from scratch', 'Worldwide', 'Not shown', 'Posted 2 days ago', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Experienced-Web-Developer-needed-for-commerce-website_~022114060150921130396/', ''],
            ['33', 'Worldwide (remote)', 'Upwork', 'E-commerce', 'Client project', 'Brand store owner', 'Long-term WordPress/WooCommerce developer for ongoing store growth', 'Worldwide', 'Not shown', 'Not shown', 'Not published', 'Apply via platform proposal', 'https://www.upwork.com/freelance-jobs/apply/Dedicated-WordPress-Website-Developer-Needed-for-Ongoing-Brand-Store-Development_~022110072293255131630/', 'Retainer-style lead.'],
            ['34', 'UAE', 'Glassdoor', 'ERP', 'Company hiring', 'Emirates Properties', 'ERPNext/Frappe + React.js developer (Accounting, CRM, HR, Leasing)', 'Dubai, UAE', 'AED', 'Not shown', 'Not published', 'WhatsApp CV: 0542525008', 'https://www.glassdoor.com/job-listing/erp-next-frappe-developer-react-js-emirates-properties-JV_IC2204498_KO0,34_KE35,54.htm?jl=1010010444887', 'Pitch contract/outsourced work.'],
            ['35', 'UAE', 'Indeed / Glassdoor', 'ERP', 'Company hiring', 'Shubbak Technologies', 'Senior Python/Django backend lead for large-scale ERP', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://ae.indeed.com/q-erp-crm-developer-dubai-l-dubai-jobs.html', ''],
            ['36', 'UAE', 'Indeed', 'ERP', 'Company hiring', 'Voxtron Middle East LLC', 'Odoo developer, project lead, ERP PM, senior consultant', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://ae.indeed.com/q-erp-crm-developer-dubai-l-dubai-jobs.html', 'Subcontracting route.'],
            ['37', 'UAE', 'Indeed', 'ERP', 'Company hiring', 'LEAMS Education Services', 'ERPNext developer', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://ae.indeed.com/q-erp-crm-developer-dubai-l-dubai-jobs.html', ''],
            ['38', 'UAE', 'Indeed', 'ERP', 'Company hiring', 'INDEX Holding', 'Dynamics 365 Business Central & CRM customisation', 'Dubai, UAE', 'Not shown', '~264 days old', 'Not published', 'Apply via listing', 'https://ae.indeed.com/viewjob?jk=5c1c5246389ed64b', 'Probably stale.'],
            ['39', 'UAE', 'startup.jobs', 'ERP', 'Company hiring', 'Kitopi', 'Senior ERP developer (Microsoft stack, 5-8 yrs)', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://startup.jobs/senior-erp-developer-kitopi-2894293', 'Cloud kitchen operator.'],
            ['40', 'UAE', 'Indeed', 'ERP', 'Company hiring', 'Majan Food Industries LLC', 'Senior software developer for ERP & business apps', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://ae.indeed.com/q-erp-developer-l-dubai-jobs.html', ''],
            ['41', 'UAE', 'Indeed', 'ERP', 'Company hiring', 'Symbiosis Owners Association Management Service', 'Full-stack .NET developer for cloud SaaS ERP', 'Dubai Silicon Oasis, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://ae.indeed.com/q-erp-l-dubai-jobs.html', ''],
            ['42', 'UAE', 'Indeed', 'ERP', 'Company hiring', 'EMP GoWin', 'Python / Odoo developer (Owl and Python)', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://ae.indeed.com/q-erp-developer-l-dubai-jobs.html', ''],
            ['43', 'UAE', 'Glassdoor', 'ERP', 'Company hiring', 'Horizon EBS', 'Senior full-stack Angular developer', 'Dubai, UAE', 'AED 3,500-8,000/month', 'Not shown', 'Not published', 'Apply via listing', 'https://www.glassdoor.com/Job/united-arab-emirates-erp-developer-jobs-SRCH_IL.0,20_IN6_KO21,34.htm', ''],
            ['44', 'UAE', 'Glassdoor', 'ERP', 'Company hiring', 'Adroetech', 'Senior frontend developer (Angular + .NET) for ERP/admin panel', 'Dubai, UAE', 'AED 3,000/hr (typo)', 'Not shown', 'Not published', 'Apply via listing', 'https://www.glassdoor.com/Job/united-arab-emirates-erp-developer-jobs-SRCH_IL.0,20_IN6_KO21,34.htm', ''],
            ['45', 'UAE', 'Glassdoor', 'ERP', 'Company hiring', 'FIT', 'Senior full-stack developer (4 yrs ERP preferred)', 'Dubai, UAE', 'AED 3,500-10,000/month', 'Not shown', 'Not published', 'Apply via listing', 'https://www.glassdoor.com/Job/united-arab-emirates-erp-developer-jobs-SRCH_IL.0,20_IN6_KO21,34.htm', ''],
            ['46', 'UAE', 'Glassdoor', 'Website', 'Company hiring', 'BOLI Real Estate Auction LLC', 'Web developer', 'Dubai, UAE', 'Not shown', 'Not shown', 'Not published', 'Apply via listing', 'https://www.glassdoor.com/Job/united-arab-emirates-erp-developer-jobs-SRCH_IL.0,20_IN6_KO21,34.htm', '']
          ].map(function (row) {
            var reg = row[1];
            if (REGION_STYLES[reg]) {
              row[1] = makeCell(reg, REGION_STYLES[reg]);
            }
            return row;
          })
        },
        {
          id: 'SH-RL-2',
          name: 'Read me',
          headers: ['Topic', 'Note'],
          rows: [
            ['What this is', 'Publicly visible requests where businesses are asking for website, e-commerce, ERP or CRM developers, found by web search in Dec 2026.'],
            ['Total rows', '46'],
            ['Public email', 'Platforms such as Upwork, Freelancer and Twine keep client contact details private; respond via platform proposal.'],
            ['Region', 'UAE or India = stated in post; Worldwide (remote) = remote-eligible for India/UAE freelancers.'],
            ['Lead type', 'Client project = direct project brief; Company hiring = employer hiring in-house (pitch contract/outsourced capacity).'],
            ['Dates', 'Posted shows relative age at crawl; verify link before pitching.'],
            ['Links', 'Some links go to a search page where the listing appears; check Notes column.'],
            ['Coverage limits', 'Found through public web search only.'],
            ['Use', 'Follow platform proposal rules and local compliance (India DPDP Act, UAE PDPL) before cold-emailing.']
          ]
        }
      ]
    }
  ];
})();
