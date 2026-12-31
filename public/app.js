/* ==========================================================================
   CMS — Multi-Website BaaS Landing Page Interactivity
   Vanilla JS (Zero dependencies, CSP-safe)
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Utility: Safe HTML escaping for syntax-highlighted code strings
     ------------------------------------------------------------------------ */
  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightJson(obj) {
    const raw = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
    return esc(raw).replace(
      /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
      (match) => {
        if (/^"/.test(match)) {
          if (/:$/.test(match)) {
            return `<span class="s-key">${match}</span>`;
          }
          return `<span class="s-str">${match}</span>`;
        }
        if (/true|false|null/.test(match)) {
          return `<span class="s-bool">${match}</span>`;
        }
        return `<span class="s-num">${match}</span>`;
      }
    );
  }

  function highlightCurl(raw) {
    return raw
      .split('\n')
      .map((line) => {
        if (line.trim().startsWith('#')) {
          return `<span class="s-com">${esc(line)}</span>`;
        }
        return esc(line)
          .replace(/^(curl)/, '<span class="s-cmd">$1</span>')
          .replace(/(\s)(-[XHFd])\b/g, '$1<span class="s-flag">$2</span>')
          .replace(/(&quot;[^&]*&quot;)/g, '<span class="s-str">$1</span>');
      })
      .join('\n');
  }

  async function copyText(text, btn, defaultLabel = 'Copy') {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    btn.textContent = 'Copied';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = defaultLabel;
      btn.classList.remove('copied');
    }, 1500);
  }

  /* ------------------------------------------------------------------------
     Mobile Navigation Toggle & Scroll Spy
     ------------------------------------------------------------------------ */
  const navToggle = document.getElementById('nav-toggle');
  const mobileMenu = document.getElementById('mobile-menu');

  if (navToggle && mobileMenu) {
    navToggle.addEventListener('click', () => {
      const isOpen = mobileMenu.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
      mobileMenu.setAttribute('aria-hidden', String(!isOpen));
    });

    mobileMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenu.classList.remove('open');
        navToggle.setAttribute('aria-expanded', 'false');
        mobileMenu.setAttribute('aria-hidden', 'true');
      });
    });
  }

  const navLinks = Array.from(document.querySelectorAll('.nav-links a'));
  const observedSections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window && observedSections.length) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = `#${entry.target.id}`;
            navLinks.forEach((link) => {
              link.classList.toggle('active', link.getAttribute('href') === id);
            });
          }
        });
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );
    observedSections.forEach((section) => spy.observe(section));
  }

  /* ------------------------------------------------------------------------
     Scroll Reveal Animations
     ------------------------------------------------------------------------ */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const revealObs = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    reveals.forEach((el) => revealObs.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-visible'));
  }

  /* ------------------------------------------------------------------------
     Hero Code Switcher
     ------------------------------------------------------------------------ */
  const heroSnippets = {
    fetch: {
      meta: 'GET /api/v1/content/fBLOG · Read API key',
      status: '200 OK · cached',
      raw: `# Fetch published posts for one site
curl -X GET \\
  "https://api.cms.dev/api/v1/content/fBLOG?page=1" \\
  -H "x-account-guid: K9mP2xQ7vL4nR8wZ" \\
  -H "x-api-key: cms_read_8f9a1c2e..."`,
      render: 'curl',
    },
    upload: {
      meta: 'POST /api/v1/content/uRPAPR · Dedicated PDF pipeline',
      status: '201 Created · INCR',
      raw: `# Upload research paper PDF + metadata
curl -X POST "https://api.cms.dev/api/v1/content/uRPAPR" \\
  -H "Authorization: Bearer $JWT" \\
  -F "websiteId=web_abc123" \\
  -F "title=O(1) Cache Epochs" \\
  -F "authors=A. Rao, K. Sharma" \\
  -F "publishedYear=2026" \\
  -F "paperFile=@paper.pdf;type=application/pdf"`,
      render: 'curl',
    },
    envelope: {
      meta: 'Standard JSON Envelope · src/utils/apiResponse.js',
      status: 'X-Request-Id attached',
      raw: {
        success: true,
        data: {
          items: [
            {
              id: 'cnt_01jq9m2x',
              category: 'BLOG',
              title: 'Zero-Redeploy Publishing',
              status: 'published',
              version: 3,
            },
          ],
        },
        meta: {
          requestId: 'req_7c1d9e4a-2b10-4f88',
          cached: true,
          pagination: { page: 1, limit: 20, total: 42 },
        },
      },
      render: 'json',
    },
  };

  const heroOut = document.getElementById('hero-code-output');
  const heroMeta = document.getElementById('hero-code-meta');
  const heroStatus = document.getElementById('hero-code-status');
  const heroCopyBtn = document.getElementById('hero-copy-btn');
  let activeHeroKey = 'fetch';

  function renderHeroTab(key) {
    activeHeroKey = key;
    const item = heroSnippets[key];
    heroOut.innerHTML = item.render === 'json' ? highlightJson(item.raw) : highlightCurl(item.raw);
    heroMeta.textContent = item.meta;
    heroStatus.textContent = item.status;
    document.querySelectorAll('[data-hero-tab]').forEach((btn) => {
      const selected = btn.dataset.heroTab === key;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });
  }

  document.querySelectorAll('[data-hero-tab]').forEach((btn) => {
    btn.addEventListener('click', () => renderHeroTab(btn.dataset.heroTab));
  });

  if (heroCopyBtn) {
    heroCopyBtn.addEventListener('click', () => {
      const item = heroSnippets[activeHeroKey];
      const text = typeof item.raw === 'string' ? item.raw : JSON.stringify(item.raw, null, 2);
      copyText(text, heroCopyBtn);
    });
  }
  renderHeroTab('fetch');

  /* ------------------------------------------------------------------------
     Interactive API Explorer (Backed by src/constants/contentCategories.js
     and src/validators/content.validator.js)
     ------------------------------------------------------------------------ */
  const categories = {
    BLOG: {
      uploadId: 'uBLOG',
      fetchId: 'fBLOG',
      label: 'Blogs',
      collection: 'blogs',
      maxSize: '10 MB',
      versioned: 'Yes (versions subcollection)',
      mimes: 'image/jpeg, image/png, image/webp, text/markdown',
      pipelineNote: '',
      description:
        'Structured articles and markdown essays with optional cover images, slugs, summaries, and tags.',
      fields: [
        ['websiteId', 'string', 'Required · bound to accountGuid'],
        ['title', 'string', 'Required · 1–200 chars'],
        ['body', 'string', 'Required · markdown or HTML'],
        ['slug', 'string?', 'Optional · 1–160 chars'],
        ['summary', 'string?', 'Optional · max 500 chars'],
        ['status', 'enum', 'draft | published | archived (default: published)'],
        ['tags', 'string[]', 'Optional · max 40 chars each'],
      ],
      uploadCurl: `curl -X POST "http://localhost:4000/api/v1/content/uBLOG" \\
  -H "Authorization: Bearer $JWT" \\
  -F "websiteId=web_abc123" \\
  -F "title=Hybrid Caching with Redis" \\
  -F "body=# Why O(1) Epochs Matter..." \\
  -F "coverImage=@cover.webp"`,
      sampleItem: {
        id: 'cnt_blog_001',
        accountGuid: 'K9mP2xQ7vL4nR8wZ',
        websiteId: 'web_abc123',
        category: 'BLOG',
        title: 'Hybrid Caching with Redis',
        slug: 'hybrid-caching-with-redis',
        status: 'published',
        version: 1,
        media: [{ mimeType: 'image/webp', sizeBytes: 184320 }],
      },
    },
    PRODS: {
      uploadId: 'uPRODS',
      fetchId: 'fPRODS',
      label: 'Products',
      collection: 'products',
      maxSize: '10 MB',
      versioned: 'Yes (versions subcollection)',
      mimes: 'image/jpeg, image/png, image/webp',
      pipelineNote: '',
      description:
        'Catalog items for storefronts with SKU validation, pricing, 3-letter currency code, inventory stock, and product imagery.',
      fields: [
        ['websiteId', 'string', 'Required · bound to accountGuid'],
        ['title', 'string', 'Required · 1–200 chars'],
        ['sku', 'string', 'Required · 1–64 chars'],
        ['price', 'number', 'Required · coerced, non-negative'],
        ['currency', 'string', '3-letter ISO code (default: USD)'],
        ['stock', 'integer', 'Non-negative (default: 0)'],
        ['description', 'string', 'Required'],
      ],
      uploadCurl: `curl -X POST "http://localhost:4000/api/v1/content/uPRODS" \\
  -H "Authorization: Bearer $JWT" \\
  -F "websiteId=web_abc123" \\
  -F "title=Ceramic Desk Lamp" \\
  -F "sku=LMP-042" \\
  -F "price=89.00" \\
  -F "currency=USD" \\
  -F "stock=24" \\
  -F "description=Matte stoneware finish"`,
      sampleItem: {
        id: 'cnt_prod_042',
        accountGuid: 'K9mP2xQ7vL4nR8wZ',
        websiteId: 'web_abc123',
        category: 'PRODS',
        title: 'Ceramic Desk Lamp',
        sku: 'LMP-042',
        price: 89,
        currency: 'USD',
        stock: 24,
        status: 'published',
        version: 1,
      },
    },
    RPAPR: {
      uploadId: 'uRPAPR',
      fetchId: 'fRPAPR',
      label: 'Research Papers',
      collection: 'research_papers',
      maxSize: '50 MB',
      versioned: 'Yes (versions subcollection)',
      mimes: 'application/pdf',
      pipelineNote:
        'Dedicated pipeline (src/services/paper.service.js): enforces PDF attachment presence, normalizes comma-separated or array authors, and sets documentType: "research_paper".',
      description:
        'Academic and technical PDFs with validated bibliographic metadata including abstracts, authors, publication year, DOI, and keywords.',
      fields: [
        ['websiteId', 'string', 'Required · bound to accountGuid'],
        ['title', 'string', 'Required · 1–200 chars'],
        ['abstract', 'string', 'Required · 10–5000 chars'],
        ['authors', 'string[] | string', 'Required · normalized to array'],
        ['publishedYear', 'integer', 'Required · 1900–2100'],
        ['doi', 'string?', 'Optional · max 128 chars'],
        ['paperFile', 'PDF', 'Required unless paperUrl provided (≤ 50 MB)'],
      ],
      uploadCurl: `curl -X POST "http://localhost:4000/api/v1/content/uRPAPR" \\
  -H "Authorization: Bearer $JWT" \\
  -F "websiteId=web_abc123" \\
  -F "title=Multi-Tenant Isolation Benchmarks" \\
  -F "abstract=We evaluate Redis-versioned caching across..." \\
  -F "authors=R. Nair, K. Patel" \\
  -F "publishedYear=2026" \\
  -F "paperFile=@benchmarks.pdf;type=application/pdf"`,
      sampleItem: {
        id: 'cnt_paper_009',
        accountGuid: 'K9mP2xQ7vL4nR8wZ',
        websiteId: 'web_abc123',
        category: 'RPAPR',
        documentType: 'research_paper',
        title: 'Multi-Tenant Isolation Benchmarks',
        authors: ['R. Nair', 'K. Patel'],
        publishedYear: 2026,
        status: 'published',
        version: 1,
      },
    },
    LVID: {
      uploadId: 'uLVID',
      fetchId: 'fLVID',
      label: 'Long-Form Videos',
      collection: 'long_videos',
      maxSize: '2 GB',
      versioned: 'No (immutable media)',
      mimes: 'video/mp4, video/webm, video/quicktime, image/jpeg, image/png, image/webp',
      pipelineNote: '',
      description:
        'Full-length video lectures, demos, and documentaries with duration tracking, thumbnails, and structured chapter markers.',
      fields: [
        ['websiteId', 'string', 'Required · bound to accountGuid'],
        ['title', 'string', 'Required · 1–200 chars'],
        ['description', 'string?', 'Optional · max 4000 chars'],
        ['durationSec', 'number', 'Required · positive number'],
        ['chapters', 'array?', 'Optional · [{ title, startSec }]'],
        ['videoFile', 'video', 'MP4, WebM, or QuickTime (≤ 2 GB)'],
      ],
      uploadCurl: `curl -X POST "http://localhost:4000/api/v1/content/uLVID" \\
  -H "Authorization: Bearer $JWT" \\
  -F "websiteId=web_abc123" \\
  -F "title=Architecture Walkthrough" \\
  -F "durationSec=1420" \\
  -F "videoFile=@walkthrough.mp4;type=video/mp4"`,
      sampleItem: {
        id: 'cnt_lvid_004',
        accountGuid: 'K9mP2xQ7vL4nR8wZ',
        websiteId: 'web_abc123',
        category: 'LVID',
        title: 'Architecture Walkthrough',
        durationSec: 1420,
        chapters: [{ title: 'Redis Cache Epochs', startSec: 320 }],
        status: 'published',
      },
    },
    SVID: {
      uploadId: 'uSVID',
      fetchId: 'fSVID',
      label: 'Short-Form Videos',
      collection: 'short_videos',
      maxSize: '100 MB',
      versioned: 'No (immutable media)',
      mimes: 'video/mp4, video/webm, video/quicktime, image/jpeg, image/png, image/webp',
      pipelineNote: '',
      description:
        'Vertical reels and quick product clips enforcing a strict 180-second duration cap and validated aspect ratios.',
      fields: [
        ['websiteId', 'string', 'Required · bound to accountGuid'],
        ['title', 'string', 'Required · 1–200 chars'],
        ['caption', 'string?', 'Optional · max 500 chars'],
        ['durationSec', 'number', 'Required · positive, max 180s'],
        ['aspectRatio', 'enum', '9:16 | 4:5 | 1:1 (default: 9:16)'],
        ['videoFile', 'video', 'MP4, WebM, or QuickTime (≤ 100 MB)'],
      ],
      uploadCurl: `curl -X POST "http://localhost:4000/api/v1/content/uSVID" \\
  -H "Authorization: Bearer $JWT" \\
  -F "websiteId=web_abc123" \\
  -F "title=Release 0.1 Highlight" \\
  -F "durationSec=45" \\
  -F "aspectRatio=9:16" \\
  -F "videoFile=@reel.mp4;type=video/mp4"`,
      sampleItem: {
        id: 'cnt_svid_018',
        accountGuid: 'K9mP2xQ7vL4nR8wZ',
        websiteId: 'web_abc123',
        category: 'SVID',
        title: 'Release 0.1 Highlight',
        durationSec: 45,
        aspectRatio: '9:16',
        status: 'published',
      },
    },
  };

  let activeCat = 'BLOG';
  let activeMode = 'upload';
  let lastExplorerCurl = '';

  const expMethod = document.getElementById('exp-method');
  const expPath = document.getElementById('exp-path');
  const expDesc = document.getElementById('exp-desc');
  const expPipeline = document.getElementById('exp-pipeline-note');
  const expCollection = document.getElementById('exp-collection');
  const expMaxSize = document.getElementById('exp-max-size');
  const expVersioned = document.getElementById('exp-versioned');
  const expRateLimit = document.getElementById('exp-ratelimit');
  const expMimes = document.getElementById('exp-mimes');
  const expSchemaBody = document.getElementById('exp-schema-body');
  const expCurlCode = document.getElementById('exp-curl-code');
  const expResCode = document.getElementById('exp-res-code');
  const expResStatus = document.getElementById('exp-res-status');
  const expCopyCurl = document.getElementById('exp-copy-curl');

  function renderExplorer() {
    const cat = categories[activeCat];
    expCollection.textContent = cat.collection;
    expMaxSize.textContent = cat.maxSize;
    expVersioned.textContent = cat.versioned;
    expMimes.textContent = cat.mimes;

    if (cat.pipelineNote) {
      expPipeline.hidden = false;
      expPipeline.textContent = cat.pipelineNote;
    } else {
      expPipeline.hidden = true;
    }

    let method = 'POST';
    let badgeClass = 'method-post';
    let path = `/api/v1/content/${cat.uploadId}`;
    let rate = '60 req / min';
    let status = '201 Created';
    let fields = cat.fields;
    let curl = cat.uploadCurl;
    let response = {
      success: true,
      data: cat.sampleItem,
      meta: { requestId: 'req_4f2a9c10-81bc', cached: false },
    };

    if (activeMode === 'fetch') {
      method = 'GET';
      badgeClass = 'method-get';
      path = `/api/v1/content/${cat.fetchId}`;
      rate = '600 req / min';
      status = '200 OK · cacheable';
      fields = [
        ['websiteId', 'string?', 'Optional for JWT · bound automatically for API keys'],
        ['page', 'integer', 'Default: 1 · min: 1'],
        ['limit', 'integer', 'Default: 20 · range: 1–100'],
        ['tag', 'string?', 'Optional tag filter'],
        ['status', 'enum?', 'draft | published | archived (Read key: published only)'],
      ];
      curl = `curl -X GET "http://localhost:4000/api/v1/content/${cat.fetchId}?page=1&limit=20" \\
  -H "x-account-guid: K9mP2xQ7vL4nR8wZ" \\
  -H "x-api-key: cms_read_8f9a1c2e..."`;
      response = {
        success: true,
        data: { items: [cat.sampleItem] },
        meta: {
          requestId: 'req_9b71e20a-104d',
          cached: true,
          pagination: { page: 1, limit: 20, total: 1 },
        },
      };
    } else if (activeMode === 'patch') {
      method = 'PATCH';
      badgeClass = 'method-patch';
      path = `/api/v1/content/${activeCat}/:id`;
      rate = '60 req / min';
      status = '200 OK · INCR epoch';
      fields = [
        ['title', 'string?', 'Optional · 1–200 chars'],
        ['status', 'enum?', 'draft | published | archived'],
        ['tags', 'string[]?', 'Optional · max 40 chars each'],
        ['body / desc / abstract', 'string?', 'Category-specific partial update (≥ 1 field required)'],
      ];
      curl = `curl -X PATCH "http://localhost:4000/api/v1/content/${activeCat}/${cat.sampleItem.id}" \\
  -H "Authorization: Bearer $JWT" \\
  -H "Content-Type: application/json" \\
  -d '{"status":"archived"}'`;
      response = {
        success: true,
        data: { ...cat.sampleItem, status: 'archived', version: cat.sampleItem.version ? 2 : undefined },
        meta: { requestId: 'req_a12b88f1-0c31', cached: false },
      };
    } else if (activeMode === 'delete') {
      method = 'DELETE';
      badgeClass = 'method-delete';
      path = `/api/v1/content/${activeCat}/:id`;
      rate = '60 req / min';
      status = '200 OK · soft delete';
      fields = [
        ['hard', 'boolean?', 'Query param ?hard=true purges Storage objects & versions'],
        ['default', 'soft delete', 'Sets status: "deleted" & deletedAt; excluded from f*'],
      ];
      curl = `# Soft delete (recoverable)
curl -X DELETE "http://localhost:4000/api/v1/content/${activeCat}/${cat.sampleItem.id}" \\
  -H "Authorization: Bearer $JWT"

# Permanent purge from Firestore + Firebase Storage
curl -X DELETE "http://localhost:4000/api/v1/content/${activeCat}/${cat.sampleItem.id}?hard=true" \\
  -H "Authorization: Bearer $JWT"`;
      response = {
        success: true,
        data: { deleted: true, mode: 'soft', id: cat.sampleItem.id },
        meta: { requestId: 'req_f780c12d-5e9a', cached: false },
      };
    }

    expMethod.textContent = method;
    expMethod.className = `method-badge ${badgeClass}`;
    expPath.textContent = path;
    expDesc.textContent = cat.description;
    expRateLimit.textContent = rate;
    expResStatus.textContent = status;

    expSchemaBody.innerHTML = fields
      .map(
        ([name, type, note]) => `
        <tr>
          <td><span class="schema-field">${esc(name)}</span></td>
          <td><span class="schema-type">${esc(type)}</span></td>
          <td><span class="schema-note">${esc(note)}</span></td>
        </tr>`
      )
      .join('');

    lastExplorerCurl = curl;
    expCurlCode.innerHTML = highlightCurl(curl);
    expResCode.innerHTML = highlightJson(response);

    document.querySelectorAll('[data-cat]').forEach((btn) => {
      const selected = btn.dataset.cat === activeCat;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === activeMode);
    });
  }

  document.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.cat;
      renderExplorer();
    });
  });

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.mode;
      renderExplorer();
    });
  });

  if (expCopyCurl) {
    expCopyCurl.addEventListener('click', () => copyText(lastExplorerCurl, expCopyCurl));
  }

  renderExplorer();

  /* ------------------------------------------------------------------------
     Interactive O(1) Redis Cache Epoch Simulator
     ------------------------------------------------------------------------ */
  const simEpochEl = document.getElementById('sim-epoch');
  const simHitsEl = document.getElementById('sim-hits');
  const simReadsEl = document.getElementById('sim-reads');
  const simKeyspaceEl = document.getElementById('sim-keyspace');
  const simLogEl = document.getElementById('sim-log');

  const simState = {
    epoch: 1,
    hits: 0,
    reads: 0,
    keys: [], // { name, epoch, label }
    logs: [],
  };

  function addSimLog(type, text) {
    simState.logs.unshift({ type, text });
    if (simState.logs.length > 14) simState.logs.pop();
  }

  function renderSim() {
    simEpochEl.textContent = `v${simState.epoch}`;
    simHitsEl.textContent = String(simState.hits);
    simReadsEl.textContent = String(simState.reads);

    const epochRow = `
      <div class="redis-key-row is-epoch-row">
        <span class="redis-key-name">cache:ver:K9mP2xQ7vL4nR8wZ:web_01:BLOG</span>
        <span class="redis-badge epoch">epoch = ${simState.epoch}</span>
      </div>`;

    const keyRows = simState.keys
      .slice()
      .reverse()
      .map((k) => {
        const isStale = k.epoch < simState.epoch;
        return `
          <div class="redis-key-row ${isStale ? 'is-stale' : 'is-fresh'}">
            <span class="redis-key-name">${esc(k.name)}</span>
            <span class="redis-badge ${isStale ? 'stale' : 'hit'}">
              ${isStale ? 'unreachable · TTL' : 'active · 10m TTL'}
            </span>
          </div>`;
      })
      .join('');

    simKeyspaceEl.innerHTML = epochRow + keyRows;

    simLogEl.innerHTML = simState.logs
      .map(
        (entry) => `
        <div class="log-line">
          <span class="log-tag ${entry.type}">${entry.type.toUpperCase()}</span>
          <span>${esc(entry.text)}</span>
        </div>`
      )
      .join('');
  }

  function simFetch(queryHash, label) {
    const keyName = `cache:f:K9mP2xQ7vL4nR8wZ:web_01:BLOG:v${simState.epoch}:${queryHash}`;
    const exists = simState.keys.some((k) => k.name === keyName);
    if (exists) {
      simState.hits += 1;
      addSimLog('hit', `fBLOG ${label} -> served from v${simState.epoch} (meta.cached: true)`);
    } else {
      simState.reads += 1;
      simState.keys.push({ name: keyName, epoch: simState.epoch, label });
      if (simState.keys.length > 6) simState.keys.shift();
      addSimLog('miss', `fBLOG ${label} -> Firestore query + SET ${queryHash} (v${simState.epoch})`);
    }
    renderSim();
  }

  function simMutate() {
    simState.epoch += 1;
    addSimLog('incr', `uBLOG publish -> INCR cache:ver:...BLOG => v${simState.epoch} (O(1))`);
    renderSim();
  }

  function simReset() {
    simState.epoch = 1;
    simState.hits = 0;
    simState.reads = 0;
    simState.keys = [];
    simState.logs = [];
    addSimLog('miss', 'Simulator ready. Fetch fBLOG to populate Redis epoch v1.');
    renderSim();
  }

  document.getElementById('sim-fetch-p1')?.addEventListener('click', () => simFetch('9f2c10ab34e8', '?page=1'));
  document.getElementById('sim-fetch-p2')?.addEventListener('click', () => simFetch('4a7d81ce90b2', '?page=2&tag=api'));
  document.getElementById('sim-mutate')?.addEventListener('click', simMutate);
  document.getElementById('sim-reset')?.addEventListener('click', simReset);
  simReset();

  /* ------------------------------------------------------------------------
     16-Character Account GUID Generator & Validator
     Mirrors src/utils/guid.js ([A-Za-z0-9]{16})
     ------------------------------------------------------------------------ */
  const GUID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const GUID_REGEX = /^[A-Za-z0-9]{16}$/;
  const guidInput = document.getElementById('guid-input');
  const guidStatus = document.getElementById('guid-status');
  const guidGenBtn = document.getElementById('guid-gen-btn');
  const guidCopyBtn = document.getElementById('guid-copy-btn');
  const nsRedis = document.getElementById('ns-redis');
  const nsStorage = document.getElementById('ns-storage');
  const nsLookup = document.getElementById('ns-lookup');

  function generateGuidClient() {
    const alphabetLen = GUID_ALPHABET.length; // 62
    const maxByte = 256 - (256 % alphabetLen); // 248 (rejection sampling avoids modulo bias)
    const buf = new Uint8Array(1);
    let out = '';
    while (out.length < 16) {
      window.crypto.getRandomValues(buf);
      if (buf[0] < maxByte) {
        out += GUID_ALPHABET[buf[0] % alphabetLen];
      }
    }
    return out;
  }

  function updateGuidPreview() {
    const val = guidInput.value.trim();
    const valid = GUID_REGEX.test(val);
    if (valid) {
      guidStatus.textContent = 'Valid — matches /^[A-Za-z0-9]{16}$/ (header: x-account-guid)';
      guidStatus.className = 'guid-status valid';
      nsRedis.textContent = `cache:ver:${val}:web_abc123:BLOG`;
      nsStorage.textContent = `accounts/${val}/websites/web_abc123/uRPAPR/cnt_002/paper.pdf`;
      nsLookup.textContent = `guid:account:${val}`;
    } else {
      guidStatus.textContent = `Invalid (${val.length} chars) — must be exactly 16 alphanumeric characters [A-Za-z0-9]. Returns 400.`;
      guidStatus.className = 'guid-status invalid';
    }
  }

  if (guidInput) {
    guidInput.addEventListener('input', updateGuidPreview);
    guidGenBtn?.addEventListener('click', () => {
      guidInput.value = generateGuidClient();
      updateGuidPreview();
    });
    guidCopyBtn?.addEventListener('click', () => copyText(guidInput.value.trim(), guidCopyBtn));
  }

  /* ------------------------------------------------------------------------
     Quick-Start Copy Buttons
     ------------------------------------------------------------------------ */
  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (target) {
        copyText(target.textContent, btn);
      }
    });
  });
})();
