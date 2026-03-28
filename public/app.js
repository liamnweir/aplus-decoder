const assignmentInput = document.getElementById('assignmentInput');
const chatInput = document.getElementById('chatInput');
const chatWrap = document.getElementById('chatWrap');
const runBtn = document.getElementById('runBtn');
const runBtnText = document.getElementById('runBtnText');
const runSpinner = document.getElementById('runSpinner');
const clearBtn = document.getElementById('clearBtn');
const resultContent = document.getElementById('resultContent');
const emptyState = document.getElementById('emptyState');
const errorBox = document.getElementById('errorBox');
const paywallBox = document.getElementById('paywallBox');
const statusPill = document.getElementById('statusPill');
const usageLabel = document.getElementById('usageLabel');
const usageFill = document.getElementById('usageFill');
const tabs = [...document.querySelectorAll('.tab')];
const panelEyebrow = document.getElementById('panelEyebrow');
const panelTitle = document.getElementById('panelTitle');
const panelSubtitle = document.getElementById('panelSubtitle');
const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const upgradeModal = document.getElementById('upgradeModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const upgradeButtons = [
  document.getElementById('upgradeBtnSidebar'),
  document.getElementById('upgradeBtnTop'),
  document.getElementById('paywallUpgradeBtn')
].filter(Boolean);

const HISTORY_KEY = 'aplus-decoder-v5-history';
const MAX_HISTORY = 24;

const tabConfig = {
  decode: {
    eyebrow: 'Decode mode',
    title: 'Get the clearest full-credit plan.',
    subtitle: 'Grouped output, fewer boxes, and a cleaner step sequence.',
    button: 'Decode'
  },
  rewrite: {
    eyebrow: 'Rewrite mode',
    title: 'Turn instructions into plain English.',
    subtitle: 'Same requirements, less confusion, cleaner translation.',
    button: 'Rewrite'
  },
  chat: {
    eyebrow: 'Chat mode',
    title: 'Use it like an assignment copilot.',
    subtitle: 'Ask for outlines, drafts, feedback, or direct help with the prompt in view.',
    button: 'Send'
  }
};

const state = {
  tab: 'decode',
  history: loadHistory(),
  usage: { used: 0, limit: 5, remaining: 5, isPro: false }
};

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
}

function saveHistoryItem(item) {
  state.history = [item, ...state.history.filter(x => x.id !== item.id)]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, MAX_HISTORY);
  persistHistory();
  renderHistory();
}

function updateHistoryItem(id, patch) {
  state.history = state.history.map(item => item.id === id ? { ...item, ...patch } : item);
  persistHistory();
  renderHistory();
}

function deleteHistoryItem(id) {
  state.history = state.history.filter(item => item.id !== id);
  persistHistory();
  renderHistory();
}

function renderHistory() {
  if (!state.history.length) {
    historyList.innerHTML = '<div class="history-empty">No saved results yet.</div>';
    return;
  }

  historyList.innerHTML = state.history.map(item => `
    <div class="history-item" data-id="${item.id}">
      <div class="history-top">
        <div class="history-title-row">
          <span class="history-chip">${escapeHtml(item.tab)}</span>
          ${item.pinned ? '<span class="pin-badge">PINNED</span>' : ''}
        </div>
        <div class="history-actions">
          <button class="icon-btn pin-action" title="Pin">${item.pinned ? '★' : '☆'}</button>
          <button class="icon-btn rename-action" title="Rename">✎</button>
          <button class="icon-btn delete-action" title="Delete">✕</button>
        </div>
      </div>
      <button class="history-main load-action">
        <strong>${escapeHtml(item.title || 'Untitled')}</strong>
        <p>${escapeHtml(item.preview || '')}</p>
        <span class="history-time">${formatDate(item.createdAt)}</span>
      </button>
    </div>
  `).join('');

  historyList.querySelectorAll('.history-item').forEach(el => {
    const id = el.dataset.id;
    const item = state.history.find(x => x.id === id);
    if (!item) return;

    el.querySelector('.load-action').addEventListener('click', () => loadHistoryItem(item));
    el.querySelector('.pin-action').addEventListener('click', (e) => {
      e.stopPropagation();
      updateHistoryItem(id, { pinned: !item.pinned });
    });
    el.querySelector('.delete-action').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteHistoryItem(id);
      if (!state.history.length) resetOutput();
    });
    el.querySelector('.rename-action').addEventListener('click', (e) => {
      e.stopPropagation();
      const next = window.prompt('Rename this saved item:', item.title || '');
      if (next && next.trim()) updateHistoryItem(id, { title: next.trim() });
    });
  });
}

function loadHistoryItem(item) {
  setTab(item.tab);
  assignmentInput.value = item.assignment || '';
  if (chatInput) chatInput.value = item.chatMessage || '';
  renderSavedResult(item);
}

function renderSavedResult(item) {
  if (item.tab === 'decode') showResult(renderDecode(item.output));
  if (item.tab === 'rewrite') showResult(renderRewrite(item.output));
  if (item.tab === 'chat') showResult(renderChat(item.output));
  statusPill.textContent = 'Loaded';
  statusPill.className = 'status-pill done';
}

function formatDate(value) {
  return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function markdownToHtml(text = '') {
  return escapeHtml(text)
    .replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/^[-*] (.*)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(?!<h|<u|<li|<p)(.+)$/gm, '<p>$1</p>');
}

function setTab(tab) {
  state.tab = tab;
  tabs.forEach(btn => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  panelEyebrow.textContent = tabConfig[tab].eyebrow;
  panelTitle.textContent = tabConfig[tab].title;
  panelSubtitle.textContent = tabConfig[tab].subtitle;
  runBtnText.textContent = tabConfig[tab].button;
  chatWrap.classList.toggle('hidden', tab !== 'chat');
  hideError();
  hidePaywall();
}

function setLoading(isLoading) {
  runBtn.disabled = isLoading;
  runSpinner.classList.toggle('hidden', !isLoading);
  runBtnText.textContent = isLoading ? 'Working...' : tabConfig[state.tab].button;
  statusPill.textContent = isLoading ? 'Working' : 'Ready';
  statusPill.className = `status-pill ${isLoading ? 'working' : 'ready'}`;
}

function updateUsage(usage) {
  if (!usage) return;
  state.usage = usage;
  usageLabel.textContent = `${usage.used} / ${usage.limit}`;
  const pct = usage.limit ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
  usageFill.style.width = `${pct}%`;
}

async function fetchUsage() {
  try {
    const res = await fetch('/api/usage');
    const data = await res.json();
    updateUsage(data.usage);
  } catch {}
}

function hideError() {
  errorBox.classList.add('hidden');
  errorBox.textContent = '';
}
function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove('hidden');
  statusPill.textContent = 'Error';
  statusPill.className = 'status-pill error';
}
function hidePaywall() { paywallBox.classList.add('hidden'); }
function showPaywall() { paywallBox.classList.remove('hidden'); }

function showResult(html) {
  emptyState.classList.add('hidden');
  resultContent.classList.remove('hidden');
  resultContent.innerHTML = html;
  statusPill.textContent = 'Done';
  statusPill.className = 'status-pill done';
}
function resetOutput() {
  resultContent.classList.add('hidden');
  resultContent.innerHTML = '';
  emptyState.classList.remove('hidden');
  hideError();
  hidePaywall();
}

function bulletList(items = [], cls = 'compact-list') {
  return `<ul class="${cls}">${(items || []).map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

function renderDecode(data) {
  return `
    <div class="result-stack">
      <section class="result-block hero-result">
        <div class="section-head">
          <div>
            <p class="micro-label">Decoded assignment</p>
            <h4>${escapeHtml(data.title || 'Assignment plan')}</h4>
          </div>
          <span class="history-chip">full-credit path</span>
        </div>
        <p class="result-subcopy">${escapeHtml(data.whatProfessorWants || '')}</p>
      </section>

      <section class="result-panel-box">
        <div class="section-head"><h4>Step-by-step plan</h4><span class="mini-pill">grouped</span></div>
        <p class="section-subtitle">Fewer boxes, clearer flow, easier to follow.</p>
        <div class="decode-steps-grid">
          ${(data.stepByStep || []).map(item => `
            <article class="decode-step">
              <div class="step-num">${escapeHtml(item.step)}</div>
              <div class="step-copy">
                <h4>${escapeHtml(item.action || '')}</h4>
                <p><strong>Do this:</strong> ${escapeHtml(item.howToDoIt || '')}</p>
                <p><strong>Why:</strong> ${escapeHtml(item.whyItMatters || '')}</p>
              </div>
            </article>
          `).join('')}
        </div>
      </section>

      <div class="result-grid-2">
        <section class="result-panel-box">
          <h4>Exact structure</h4>
          ${bulletList(data.exactStructure)}
        </section>
        <section class="result-panel-box">
          <h4>Checklist</h4>
          ${bulletList(data.fullCreditChecklist)}
        </section>
      </div>

      <div class="result-grid-2">
        <section class="result-panel-box warn-card">
          <h4>Point losers</h4>
          ${bulletList(data.pointLosers, 'tight-list')}
        </section>
        <section class="result-panel-box">
          <h4>First 15 minutes</h4>
          ${bulletList(data.first15Minutes, 'tight-list')}
        </section>
      </div>

      <section class="result-block tip-card">
        <p class="micro-label">A-level tip</p>
        <h4>${escapeHtml(data.aLevelTip || '')}</h4>
        <p>${escapeHtml(data.qualityBoost || '')}</p>
      </section>
    </div>
  `;
}

function renderRewrite(data) {
  return `
    <div class="result-stack">
      <section class="result-block hero-result">
        <p class="micro-label">Rewritten instructions</p>
        <h4>${escapeHtml(data.title || 'Plain-English version')}</h4>
        <p class="result-subcopy">${escapeHtml(data.rewrittenInstructions || '')}</p>
      </section>

      <div class="result-grid-2">
        <section class="result-panel-box">
          <h4>What you need to turn in</h4>
          ${bulletList(data.deliverables)}
        </section>
        <section class="result-panel-box">
          <h4>Cannot miss</h4>
          ${bulletList(data.requirementsYouCannotMiss)}
        </section>
      </div>

      <section class="result-panel-box">
        <h4>Plain-English breakdown</h4>
        <div class="translation-grid">
          ${(data.simpleTranslation || []).map(item => `
            <article class="rewrite-item">
              <h4>${escapeHtml(item.originalIdea || '')}</h4>
              <p>${escapeHtml(item.plainEnglish || '')}</p>
            </article>
          `).join('')}
        </div>
      </section>

      <section class="result-block">
        <p class="micro-label">Tone and goal</p>
        <h4>${escapeHtml(data.toneAndGoal || '')}</h4>
      </section>
    </div>
  `;
}

function renderChat(data) {
  return `
    <div class="result-stack">
      <section class="chat-bubble markdown-body">
        ${markdownToHtml(data.reply || '')}
      </section>
    </div>
  `;
}

async function runCurrentTab() {
  hideError();
  hidePaywall();
  const assignment = assignmentInput.value.trim();
  const message = chatInput?.value.trim() || '';

  if ((state.tab === 'decode' || state.tab === 'rewrite') && !assignment) {
    showError('Please paste an assignment first.');
    return;
  }
  if (state.tab === 'chat' && !message) {
    showError('Please enter a chat message.');
    return;
  }

  setLoading(true);

  try {
    const endpoint = state.tab === 'decode' ? '/api/decode' : state.tab === 'rewrite' ? '/api/rewrite' : '/api/chat';
    const payload = state.tab === 'chat' ? { assignment, message } : { assignment };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    updateUsage(data.usage);

    if (!res.ok) {
      if (data.paywall) showPaywall();
      throw new Error(data.error || 'Something went wrong.');
    }

    const html = state.tab === 'decode' ? renderDecode(data)
      : state.tab === 'rewrite' ? renderRewrite(data)
      : renderChat(data);

    showResult(html);

    saveHistoryItem({
      id: crypto.randomUUID(),
      tab: state.tab,
      pinned: false,
      title: data.title || inferTitle(assignment || message, state.tab),
      preview: inferPreview(data, state.tab),
      assignment,
      chatMessage: message,
      output: data,
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    showError(error.message || 'Something went wrong.');
  } finally {
    setLoading(false);
  }
}

function inferTitle(source, tab) {
  const clean = (source || '').replace(/\s+/g, ' ').trim();
  if (!clean) return tab === 'chat' ? 'Chat help' : 'Assignment';
  return clean.slice(0, 56);
}

function inferPreview(data, tab) {
  if (tab === 'decode') return data.whatProfessorWants || '';
  if (tab === 'rewrite') return data.rewrittenInstructions || '';
  return (data.reply || '').replace(/[#*_`>-]/g, '').slice(0, 120);
}

runBtn.addEventListener('click', runCurrentTab);
clearBtn.addEventListener('click', () => {
  assignmentInput.value = '';
  if (chatInput) chatInput.value = '';
  resetOutput();
});

tabs.forEach(btn => btn.addEventListener('click', () => setTab(btn.dataset.tab)));
clearHistoryBtn.addEventListener('click', () => {
  state.history = [];
  persistHistory();
  renderHistory();
});
upgradeButtons.forEach(btn => btn.addEventListener('click', () => upgradeModal.classList.remove('hidden')));
closeModalBtn.addEventListener('click', () => upgradeModal.classList.add('hidden'));
upgradeModal.addEventListener('click', (e) => {
  if (e.target === upgradeModal) upgradeModal.classList.add('hidden');
});

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') runCurrentTab();
  if (e.key === 'Escape') upgradeModal.classList.add('hidden');
});

renderHistory();
fetchUsage();
setTab('decode');
