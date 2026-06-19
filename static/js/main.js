/* ─── main.js ──────────────────────────────────────────────────────────── */

// ── DOM refs ────────────────────────────────────────────────────────────────
const refreshBtn     = document.getElementById('refresh-btn');
const spinnerIcon    = refreshBtn.querySelector('.spinner-icon');
const btnIcon        = refreshBtn.querySelector('.btn-icon');
const lastRefreshed  = document.getElementById('last-refreshed');
const entryCount     = document.getElementById('entry-count');
const errorBanner    = document.getElementById('error-banner');
const errorMsg       = document.getElementById('error-msg');
const cardsContainer = document.getElementById('cards-container');
const loadingState   = document.getElementById('loading-state');
const emptyState     = document.getElementById('empty-state');
const filterBar      = document.getElementById('filter-bar');

// Tweet modal
const tweetModalOverlay = document.getElementById('tweet-modal-overlay');
const tweetTextarea     = document.getElementById('tweet-textarea');
const charCounter       = document.getElementById('char-counter');
const sendTweetBtn      = document.getElementById('send-tweet-btn');
const cancelTweetBtn    = document.getElementById('cancel-tweet-btn');
const modalCloseBtn     = document.getElementById('modal-close-btn');

// ── State ────────────────────────────────────────────────────────────────────
let allEntries   = [];
let activeFilter = 'All';
const TWEET_MAX  = 280;

// ── Category colours ─────────────────────────────────────────────────────────
const BADGE_CLASS = {
  'feature':      'badge-feature',
  'announcement': 'badge-announcement',
  'deprecated':   'badge-deprecated',
  'deprecation':  'badge-deprecated',
  'issue':        'badge-issue',
  'breaking':     'badge-changed',
  'changed':      'badge-changed',
  'security':     'badge-security',
};

function badgeClass(cat) {
  const key = (cat || '').toLowerCase();
  return BADGE_CLASS[key] || 'badge-other';
}

// ── Utility ──────────────────────────────────────────────────────────────────
function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function setLoading(on) {
  refreshBtn.disabled = on;
  refreshBtn.classList.toggle('is-loading', on);
}

function showError(msg) {
  errorBanner.classList.add('visible');
  errorMsg.textContent = msg;
}

function hideError() {
  errorBanner.classList.remove('visible');
}

// ── Skeleton Loaders ─────────────────────────────────────────────────────────
function renderSkeletons(n = 4) {
  cardsContainer.innerHTML = Array.from({ length: n }, () => `
    <div class="skeleton-card">
      <div class="skel-line short"></div>
      <div style="height:8px"></div>
      <div class="skel-line full"></div>
      <div class="skel-line long"></div>
      <div class="skel-line medium"></div>
    </div>
  `).join('');
}

// ── Filter chips ─────────────────────────────────────────────────────────────
function buildFilterBar(entries) {
  const cats = new Set(['All']);
  entries.forEach(e => (e.categories || []).forEach(c => cats.add(c)));

  filterBar.innerHTML = '';
  cats.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'filter-chip' + (cat === activeFilter ? ' active' : '');
    btn.textContent = cat;
    btn.setAttribute('id', `filter-${cat.toLowerCase().replace(/\s+/g, '-')}`);
    btn.addEventListener('click', () => {
      activeFilter = cat;
      document.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderCards();
    });
    filterBar.appendChild(btn);
  });
}

// ── Card rendering ───────────────────────────────────────────────────────────
function buildTweetText(entry) {
  const cleanText = entry.content_text.replace(/\s+/g, ' ').trim();
  const url  = entry.link ? ` ${entry.link}` : '';
  const tag  = ' #BigQuery #GoogleCloud';
  const base = `📢 BigQuery Update – ${entry.date}\n\n`;
  const available = TWEET_MAX - base.length - url.length - tag.length - 3;
  const body = cleanText.length > available
    ? cleanText.slice(0, available - 1) + '…'
    : cleanText;
  return `${base}${body}${url}${tag}`;
}

function renderCards() {
  const filtered = activeFilter === 'All'
    ? allEntries
    : allEntries.filter(e =>
        (e.categories || []).some(c => c.toLowerCase() === activeFilter.toLowerCase())
      );

  entryCount.textContent = `${filtered.length} update${filtered.length !== 1 ? 's' : ''}`;

  if (filtered.length === 0) {
    cardsContainer.innerHTML = '';
    emptyState.classList.add('visible');
    return;
  }
  emptyState.classList.remove('visible');

  cardsContainer.innerHTML = filtered.map((entry, idx) => {
    const badges = (entry.categories || []).map(c =>
      `<span class="badge ${badgeClass(c)}">${c}</span>`
    ).join('');

    return `
      <div class="release-card" id="card-${idx}" data-idx="${idx}" tabindex="0"
           role="article" aria-label="Release notes for ${entry.date}">
        <div class="card-header">
          <span class="card-date">${entry.date}</span>
          <div class="card-categories">${badges}</div>
        </div>

        <div class="card-body" id="body-${idx}">
          ${entry.content_html || '<p>No content available.</p>'}
        </div>

        <div class="card-footer">
          <button class="btn-expand" id="expand-${idx}"
                  aria-expanded="false" aria-controls="body-${idx}"
                  onclick="toggleExpand(${idx}, this)">
            <span>Show more</span>
            <span class="chevron">▾</span>
          </button>
          <div class="footer-actions">
            ${entry.link ? `
            <a href="${entry.link}" target="_blank" rel="noopener noreferrer"
               class="btn-docs" aria-label="View full release notes for ${entry.date}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                <polyline points="15 3 21 3 21 9"/>
                <line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
              Docs
            </a>` : ''}
            <button class="btn-tweet" id="tweet-btn-${idx}"
                    onclick="openTweetModal(${idx})"
                    aria-label="Tweet about this update">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.733-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
              Tweet
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ── Expand/collapse ──────────────────────────────────────────────────────────
function toggleExpand(idx, btn) {
  const body   = document.getElementById(`body-${idx}`);
  const isOpen = body.classList.toggle('expanded');
  btn.setAttribute('aria-expanded', isOpen);
  btn.querySelector('span:first-child').textContent = isOpen ? 'Show less' : 'Show more';
  btn.querySelector('.chevron').style.transform = isOpen ? 'rotate(180deg)' : '';
}

// ── Tweet Modal ──────────────────────────────────────────────────────────────
function openTweetModal(idx) {
  const entry = allEntries.filter(e =>
    activeFilter === 'All' || (e.categories || []).some(c => c.toLowerCase() === activeFilter.toLowerCase())
  )[idx];
  if (!entry) return;

  const text = buildTweetText(entry);
  tweetTextarea.value = text;
  updateCharCount();
  tweetModalOverlay.classList.add('visible');
  tweetTextarea.focus();
  tweetTextarea.setSelectionRange(0, 0);
}

function closeTweetModal() {
  tweetModalOverlay.classList.remove('visible');
}

function updateCharCount() {
  const len = tweetTextarea.value.length;
  const rem = TWEET_MAX - len;
  charCounter.textContent = `${rem} characters remaining`;
  charCounter.className   = rem < 0 ? 'over' : rem < 30 ? 'warning' : '';
  sendTweetBtn.disabled   = rem < 0 || len === 0;
}

function doTweet() {
  const text = encodeURIComponent(tweetTextarea.value);
  window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank', 'noopener,noreferrer');
  closeTweetModal();
}

// ── Fetch ────────────────────────────────────────────────────────────────────
async function fetchNotes() {
  hideError();
  setLoading(true);
  loadingState.classList.remove('visible');
  renderSkeletons();

  try {
    const res  = await fetch('/api/release-notes');
    const json = await res.json();

    if (!json.ok) throw new Error(json.error || 'Unknown server error');

    allEntries = json.data.entries || [];
    buildFilterBar(allEntries);
    renderCards();
    lastRefreshed.textContent = `Last refreshed at ${formatTime(new Date())}`;
  } catch (err) {
    showError(`Failed to load release notes: ${err.message}`);
    cardsContainer.innerHTML = '';
    entryCount.textContent   = '';
  } finally {
    setLoading(false);
  }
}

// ── Event listeners ──────────────────────────────────────────────────────────
refreshBtn.addEventListener('click', fetchNotes);

tweetTextarea.addEventListener('input', updateCharCount);

cancelTweetBtn.addEventListener('click', closeTweetModal);
modalCloseBtn.addEventListener('click', closeTweetModal);
sendTweetBtn.addEventListener('click', doTweet);

// Close modal on overlay click
tweetModalOverlay.addEventListener('click', (e) => {
  if (e.target === tweetModalOverlay) closeTweetModal();
});

// Keyboard: Escape closes modal
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && tweetModalOverlay.classList.contains('visible')) {
    closeTweetModal();
  }
});

// ── Init ─────────────────────────────────────────────────────────────────────
fetchNotes();
