/* ── STATE ── */
let state = {
  search: '',
  category: 'all',
  page: 1,
  view: 'grid',
  total: 0,
  pages: 1,
  categories: [],
  categoryCounts: {},
};

const ICONS = {
  pdf: '📕', word: '📘', excel: '📗', ppt: '📙', txt: '📃', img: '🖼️', file: '📄'
};

/* ── INIT ── */
document.addEventListener('DOMContentLoaded', () => {
  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

  // drag & drop for upload zone
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');

  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) setFile(fileInput.files[0]);
  });

  loadDocs();
  loadCategories();
});

/* ── DATA ── */
async function loadDocs() {
  const params = new URLSearchParams({
    page: state.page,
    limit: 12,
    ...(state.search && { search: state.search }),
    ...(state.category !== 'all' && { category: state.category }),
  });

  try {
    const res = await fetch(`/api/documents?${params}`);
    const data = await res.json();
    state.total = data.total;
    state.pages = data.pages;
    renderDocs(data.items);
    renderPagination();
    updateLabel();
    updateStats();
  } catch (e) {
    document.getElementById('docsGrid').innerHTML =
      '<div class="empty-state"><div class="empty-icon">⚠️</div><h3>Помилка завантаження</h3></div>';
  }
}

async function loadCategories() {
  try {
    const res = await fetch('/api/categories');
    state.categories = await res.json();
    renderCategories();
  } catch {}
}

/* ── RENDER DOCS ── */
function renderDocs(docs) {
  const grid = document.getElementById('docsGrid');

  if (!docs.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📂</div>
        <h3>Документи не знайдено</h3>
        <p>Спробуйте змінити пошуковий запит або категорію</p>
      </div>`;
    return;
  }

  grid.innerHTML = docs.map(doc => {
    const icon = ICONS[doc.icon] || '📄';
    const date = new Date(doc.uploadedAt).toLocaleDateString('uk-UA', { day: '2-digit', month: 'short', year: 'numeric' });
    const size = formatSize(doc.size);
    return `
      <div class="doc-card" onclick="openDoc('${doc.id}')">
        <div class="doc-card-icon">
          <div class="file-icon icon-${doc.icon}">
            <span style="font-size:22px;margin-bottom:4px">${icon}</span>
            ${doc.fileLabel}
          </div>
        </div>
        <div class="doc-card-body">
          <span class="doc-category-tag">${escHtml(doc.category)}</span>
          <div class="doc-title">${escHtml(doc.title)}</div>
          ${doc.description ? `<div class="doc-desc">${escHtml(doc.description)}</div>` : ''}
        </div>
        <div class="doc-card-footer">
          <span class="doc-date">${date}</span>
          <span class="doc-size">${size}</span>
          <button class="btn-view-doc" onclick="event.stopPropagation();openDoc('${doc.id}')">Відкрити</button>
        </div>
      </div>`;
  }).join('');
}

/* ── CATEGORIES ── */
function renderCategories() {
  // count per category
  fetch('/api/documents?limit=1000')
    .then(r => r.json())
    .then(data => {
      const counts = {};
      (data.items || []).forEach(d => { counts[d.category] = (counts[d.category] || 0) + 1; });
      state.categoryCounts = counts;
      state.total = data.total;

      document.getElementById('countAll').textContent = data.total;

      const list = document.getElementById('categoryList');
      const allBtn = list.querySelector('[data-category="all"]');

      // Remove old dynamic items
      list.querySelectorAll('[data-dynamic]').forEach(el => el.remove());

      state.categories.forEach(cat => {
        const li = document.createElement('li');
        li.className = 'category-item';
        li.setAttribute('data-dynamic', '1');
        li.innerHTML = `
          <button class="category-btn${state.category === cat ? ' active' : ''}"
                  data-category="${escHtml(cat)}"
                  onclick="filterByCategory('${escHtml(cat)}', this)">
            ${escHtml(cat)} <span class="cat-count">${counts[cat] || 0}</span>
          </button>`;
        list.appendChild(li);
      });

      document.getElementById('totalCats').textContent = state.categories.length;
    })
    .catch(() => {});
}

/* ── FILTERS ── */
function filterByCategory(cat, btn) {
  state.category = cat;
  state.page = 1;
  document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  loadDocs();
}

function doSearch() {
  state.search = document.getElementById('searchInput').value.trim();
  state.page = 1;
  loadDocs();
}

/* ── VIEW ── */
function setView(view, btn) {
  state.view = view;
  document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const grid = document.getElementById('docsGrid');
  if (view === 'list') grid.classList.add('list-view');
  else grid.classList.remove('list-view');
}

/* ── PAGINATION ── */
function renderPagination() {
  const pg = document.getElementById('pagination');
  if (state.pages <= 1) { pg.innerHTML = ''; return; }

  let html = '';
  html += `<button class="page-btn" onclick="goPage(${state.page - 1})" ${state.page === 1 ? 'disabled' : ''}>‹</button>`;

  for (let i = 1; i <= state.pages; i++) {
    if (i === 1 || i === state.pages || Math.abs(i - state.page) <= 2) {
      html += `<button class="page-btn ${i === state.page ? 'active' : ''}" onclick="goPage(${i})">${i}</button>`;
    } else if (Math.abs(i - state.page) === 3) {
      html += `<button class="page-btn" disabled>…</button>`;
    }
  }

  html += `<button class="page-btn" onclick="goPage(${state.page + 1})" ${state.page === state.pages ? 'disabled' : ''}>›</button>`;
  pg.innerHTML = html;
}

function goPage(p) {
  if (p < 1 || p > state.pages) return;
  state.page = p;
  loadDocs();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateLabel() {
  document.getElementById('resultsLabel').innerHTML =
    `Знайдено: <strong>${state.total}</strong> документів`;
}

function updateStats() {
  document.getElementById('totalDocs').textContent = state.total;
}

/* ── UPLOAD MODAL ── */
let selectedFile = null;

function openUploadModal() {
  document.getElementById('uploadModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeUploadModal() {
  document.getElementById('uploadModal').classList.remove('open');
  document.body.style.overflow = '';
  resetUploadForm();
}

function resetUploadForm() {
  document.getElementById('fileInput').value = '';
  document.getElementById('docTitle').value = '';
  document.getElementById('docCategory').value = '';
  document.getElementById('docDesc').value = '';
  document.getElementById('selectedFileInfo').classList.remove('show');
  document.getElementById('uploadProgress').style.display = 'none';
  document.getElementById('progressBar').style.width = '0%';
  document.getElementById('uploadBtn').disabled = false;
  selectedFile = null;
}

function setFile(file) {
  selectedFile = file;
  document.getElementById('selectedFileIcon').textContent = getFileEmoji(file);
  document.getElementById('selectedFileName').textContent = file.name;
  document.getElementById('selectedFileSize').textContent = formatSize(file.size);
  document.getElementById('selectedFileInfo').classList.add('show');

  // auto-fill title from filename
  const titleInput = document.getElementById('docTitle');
  if (!titleInput.value) {
    titleInput.value = file.name.replace(/\.[^.]+$/, '');
  }
}

function getFileEmoji(file) {
  const t = file.type;
  if (t === 'application/pdf') return '📕';
  if (t.includes('word')) return '📘';
  if (t.includes('excel') || t.includes('spreadsheet')) return '📗';
  if (t.includes('powerpoint') || t.includes('presentation')) return '📙';
  if (t === 'text/plain') return '📃';
  if (t.startsWith('image/')) return '🖼️';
  return '📄';
}

async function uploadDocument() {
  if (!selectedFile) { showToast('Оберіть файл', 'error'); return; }
  const title = document.getElementById('docTitle').value.trim();
  const category = document.getElementById('docCategory').value;
  const desc = document.getElementById('docDesc').value.trim();

  if (!title) { showToast('Введіть назву документа', 'error'); return; }
  if (!category) { showToast('Оберіть категорію', 'error'); return; }

  const btn = document.getElementById('uploadBtn');
  btn.disabled = true;
  btn.textContent = 'Завантаження...';

  const progressWrap = document.getElementById('uploadProgress');
  progressWrap.style.display = 'block';

  const formData = new FormData();
  formData.append('file', selectedFile);
  formData.append('title', title);
  formData.append('category', category);
  formData.append('description', desc);

  try {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/documents');

    xhr.upload.onprogress = e => {
      if (e.lengthComputable) {
        const pct = Math.round(e.loaded / e.total * 100);
        document.getElementById('progressBar').style.width = pct + '%';
        document.getElementById('progressLabel').textContent = `Завантаження... ${pct}%`;
      }
    };

    xhr.onload = () => {
      if (xhr.status === 201) {
        showToast('Документ завантажено успішно!', 'success');
        closeUploadModal();
        loadDocs();
        loadCategories();
      } else {
        const err = JSON.parse(xhr.responseText);
        showToast(err.error || 'Помилка завантаження', 'error');
        btn.disabled = false;
        btn.textContent = 'Завантажити';
      }
    };

    xhr.onerror = () => {
      showToast('Помилка мережі', 'error');
      btn.disabled = false;
      btn.textContent = 'Завантажити';
    };

    xhr.send(formData);
  } catch (e) {
    showToast('Помилка завантаження', 'error');
    btn.disabled = false;
    btn.textContent = 'Завантажити';
  }
}

/* ── NAVIGATION ── */
function openDoc(id) {
  location.href = `/view/${id}`;
}

/* ── TOAST ── */
function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

/* ── UTILS ── */
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' Б';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' КБ';
  return (bytes / 1048576).toFixed(1) + ' МБ';
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Close modal on overlay click
document.getElementById('uploadModal').addEventListener('click', function(e) {
  if (e.target === this) closeUploadModal();
});
