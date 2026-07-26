const API = '/api/issues';
let currentSort = { field: null, order: 'asc' };
let editingId = null;

function showToast(message, type) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = 'toast ' + type + ' show';
  setTimeout(() => { el.classList.remove('show'); el.classList.add('hidden'); }, 3500);
}

function showState(which) {
  ['loading', 'empty', 'error'].forEach(id => {
    document.getElementById(id).classList.toggle('hidden', id !== which);
  });
  document.getElementById('tableSection').style.display = (which === 'loading' || which === 'empty' || which === 'error') ? 'none' : '';
}

function showFieldError(fieldId, message) {
  const field = document.getElementById(fieldId);
  const existing = field.parentElement.querySelector('.field-error');
  if (existing) existing.remove();
  const err = document.createElement('span');
  err.className = 'field-error';
  err.textContent = message;
  field.parentElement.appendChild(err);
  field.classList.add('input-error');
}

function clearFieldErrors() {
  document.querySelectorAll('.field-error').forEach(e => e.remove());
  document.querySelectorAll('.input-error').forEach(e => e.classList.remove('input-error'));
}

const fieldErrorMap = {
  'Book ID is required': 'bookId',
  'Title is required': 'titleInput',
  'Member name is required': 'memberName',
  'Member name cannot be empty': 'memberName',
  'Issue date is required': 'issueDate',
  'Invalid issue date format': 'issueDate',
  'Issue date cannot be in the future': 'issueDate',
  'Invalid issue date': 'issueDate',
  'Invalid return date': 'returnDate',
  'Return date cannot be before issue date': 'returnDate'
};

function applyFieldErrors(errorMsg) {
  if (!errorMsg) return;
  if (errorMsg.includes('; ')) {
    errorMsg.split('; ').forEach(part => {
      const fieldId = fieldErrorMap[part];
      if (fieldId) showFieldError(fieldId, part);
    });
  } else {
    const fieldId = fieldErrorMap[errorMsg];
    if (fieldId) showFieldError(fieldId, errorMsg);
  }
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatFine(fine) {
  if (!fine) return '<span class="fine-none">—</span>';
  return `<span class="fine-amount">₹${fine}</span>`;
}

function statusBadge(issue) {
  const labels = { returned: 'Returned', issued: 'Issued', overdue: 'Overdue' };
  let text = labels[issue.status] || issue.status;
  if (issue.status === 'overdue' && issue.days_overdue) {
    text += ` (${issue.days_overdue}d)`;
  }
  return `<span class="badge badge-${issue.status}">${issue.status === 'overdue' ? '&#9888;' : issue.status === 'returned' ? '&#10003;' : '&#9679;'} ${text}</span>`;
}

function actionButtons(issue) {
  let btns = '';
  btns += `<button class="btn-edit" onclick="editRecord(${issue.issue_id})">Edit</button>`;
  if (issue.status !== 'returned') {
    btns += `<button class="btn-return" onclick="returnBook(${issue.issue_id})">Return</button>`;
  }
  btns += `<button class="btn-delete" onclick="deleteRecord(${issue.issue_id})">Delete</button>`;
  return btns;
}

function renderDesktop(issues) {
  const tbody = document.getElementById('issuesBody');
  if (!issues.length) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:#888;padding:2rem;">No records to show</td></tr>';
    return;
  }
  tbody.innerHTML = issues.map(i => `
    <tr>
      <td><strong>${i.title}</strong></td>
      <td>${i.book_id}</td>
      <td>${i.member_name}</td>
      <td>${formatDate(i.issue_date)}</td>
      <td>${formatDate(i.due_date)}</td>
      <td>${formatDate(i.return_date)}</td>
      <td>${i.days_overdue ? i.days_overdue : '—'}</td>
      <td class="fine-cell">${formatFine(i.fine)}</td>
      <td>${statusBadge(i)}</td>
      <td class="actions-cell">${actionButtons(i)}</td>
    </tr>
  `).join('');
}

function renderMobile(issues) {
  const container = document.getElementById('cardContainer');
  if (!issues.length) {
    container.innerHTML = '<div class="state-message">No records to show</div>';
    return;
  }
  container.innerHTML = issues.map(i => `
    <div class="issue-card">
      <div class="card-row">
        <span class="card-label">Title</span>
        <span class="card-value"><strong>${i.title}</strong></span>
      </div>
      <div class="card-row">
        <span class="card-label">Book ID</span>
        <span class="card-value">${i.book_id}</span>
      </div>
      <div class="card-row">
        <span class="card-label">Member</span>
        <span class="card-value">${i.member_name}</span>
      </div>
      <div class="card-row">
        <span class="card-label">Issued / Due</span>
        <span class="card-value">${formatDate(i.issue_date)} → ${formatDate(i.due_date)}</span>
      </div>
      <div class="card-row">
        <span class="card-label">Returned / Days</span>
        <span class="card-value">${formatDate(i.return_date)} ${i.days_overdue ? ' / ' + i.days_overdue + ' days overdue' : ''}</span>
      </div>
      <div class="card-row">
        <span class="card-label">Fine</span>
        <span class="card-value">${formatFine(i.fine)}</span>
      </div>
      <div class="card-row">
        <span class="card-label">Status</span>
        <span class="card-value">${statusBadge(i)}</span>
      </div>
      <div class="card-actions">${actionButtons(i)}</div>
    </div>
  `).join('');
}

function renderIssues(issues) {
  renderDesktop(issues);
  renderMobile(issues);
}

async function loadIssues() {
  showState('loading');
  try {
    const search = document.getElementById('searchInput').value;
    const status = document.getElementById('statusFilter').value;
    let url = API + '?';
    if (search) url += 'search=' + encodeURIComponent(search) + '&';
    if (status && status !== 'all') url += 'status=' + status + '&';
    if (currentSort.field) {
      url += 'sort=' + currentSort.field + '&order=' + currentSort.order;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch');
    const issues = await res.json();
    if (!issues.length) {
      showState('empty');
      const emptyMsg = document.getElementById('emptyMessage');
      emptyMsg.textContent = search || (status && status !== 'all')
        ? 'No records match your search or filter.'
        : 'No records yet — issue the first book!';
      document.querySelector('#empty h3').textContent = search || (status && status !== 'all') ? 'No results' : 'No records yet';
    } else {
      showState(null);
    }
    renderIssues(issues);
  } catch (err) {
    showState('error');
    console.error(err);
  }
}

async function loadStats() {
  try {
    const res = await fetch(API + '/stats');
    if (!res.ok) return;
    const stats = await res.json();
    const bar = document.getElementById('stats');
    bar.innerHTML = `
      <div class="stat-card stat-active">
        <div class="stat-value">${stats.active}</div>
        <div class="stat-label">Active</div>
      </div>
      <div class="stat-card stat-overdue">
        <div class="stat-value">${stats.overdue}</div>
        <div class="stat-label">Overdue</div>
      </div>
      <div class="stat-card stat-returned">
        <div class="stat-value">${stats.returned}</div>
        <div class="stat-label">Returned</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.total}</div>
        <div class="stat-label">Total</div>
      </div>
      <div class="stat-card stat-mostborrowed">
        <div class="stat-value">${stats.mostBorrowed[0] ? stats.mostBorrowed[0].count : 0}</div>
        <div class="stat-label">Most Borrowed</div>
        <div class="stat-sub" title="${stats.mostBorrowed[0] ? stats.mostBorrowed[0].title : '—'}">${stats.mostBorrowed[0] ? stats.mostBorrowed[0].title : '—'}</div>
      </div>
    `;
  } catch (e) { /* stats are non-critical */ }
}

function cancelEdit() {
  editingId = null;
  clearFieldErrors();
  document.getElementById('issueForm').reset();
  document.getElementById('formSubmitBtn').textContent = 'Add Issue';
  document.getElementById('cancelBtn').classList.add('hidden');
  document.getElementById('returnDateGroup').classList.add('hidden');
  document.getElementById('bookId').disabled = false;
  document.getElementById('titleInput').disabled = false;
  document.getElementById('issueDate').valueAsDate = new Date();
}

async function editRecord(id) {
  try {
    const res = await fetch(`${API}/${id}`);
    if (res.status === 404) {
      cancelEdit();
      showToast('This record no longer exists', 'error');
      loadIssues();
      return;
    }
    if (!res.ok) { showToast('Could not load record', 'error'); return; }
    const record = await res.json();

    editingId = id;
    document.getElementById('bookId').value = record.book_id;
    document.getElementById('bookId').disabled = true;
    document.getElementById('titleInput').value = record.title;
    document.getElementById('titleInput').disabled = true;
    document.getElementById('memberName').value = record.member_name;
    document.getElementById('issueDate').value = record.issue_date;
    document.getElementById('returnDate').value = record.return_date || '';
    document.getElementById('formSubmitBtn').textContent = 'Update';
    document.getElementById('cancelBtn').classList.remove('hidden');
    document.getElementById('returnDateGroup').classList.remove('hidden');
    document.getElementById('addForm').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    showToast('Error loading record', 'error');
  }
}

document.getElementById('cancelBtn').addEventListener('click', cancelEdit);

document.getElementById('issueForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFieldErrors();

  if (editingId) {
    const payload = {};
    const memberName = document.getElementById('memberName').value;
    const issueDate = document.getElementById('issueDate').value;
    const returnDate = document.getElementById('returnDate').value;
    if (memberName) payload.member_name = memberName;
    if (issueDate) payload.issue_date = issueDate;
    payload.return_date = returnDate || null;
    try {
      const res = await fetch(`${API}/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json();
        showToast(err.error || 'Failed to update', 'error');
        applyFieldErrors(err.error);
        return;
      }
      cancelEdit();
      showToast('Record updated', 'success');
      loadIssues();
      loadStats();
    } catch (err) {
      showToast('Network error — could not update', 'error');
    }
    return;
  }

  const payload = {
    book_id: document.getElementById('bookId').value,
    title: document.getElementById('titleInput').value,
    member_name: document.getElementById('memberName').value,
    issue_date: document.getElementById('issueDate').value
  };
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || 'Failed to add issue', 'error');
      applyFieldErrors(err.error);
      return;
    }
    document.getElementById('issueForm').reset();
    document.getElementById('issueDate').valueAsDate = new Date();
    clearFieldErrors();
    showToast('Issue added successfully', 'success');
    loadIssues();
    loadStats();
  } catch (err) {
    showToast('Network error — could not save', 'error');
  }
});

async function returnBook(id) {
  if (!confirm('Return this book?')) return;
  try {
    const res = await fetch(`${API}/${id}/return`, { method: 'PUT' });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || 'Failed to return', 'error');
      return;
    }
    showToast('Book returned successfully', 'success');
    loadIssues();
    loadStats();
  } catch (err) {
    showToast('Network error — could not return', 'error');
  }
}

async function deleteRecord(id) {
  if (!confirm('Delete this record permanently?')) return;
  try {
    const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json();
      showToast(err.error || 'Failed to delete', 'error');
      return;
    }
    showToast('Record deleted', 'success');
    loadIssues();
    loadStats();
  } catch (err) {
    showToast('Network error — could not delete', 'error');
  }
}

document.getElementById('searchInput').addEventListener('input', () => {
  loadIssues();
});

document.getElementById('statusFilter').addEventListener('change', () => {
  loadIssues();
});

document.getElementById('retryBtn').addEventListener('click', () => {
  loadIssues();
  loadStats();
});

document.querySelectorAll('#issuesTable th[data-sort]').forEach(th => {
  th.addEventListener('click', () => {
    const field = th.dataset.sort;
    if (currentSort.field === field) {
      currentSort.order = currentSort.order === 'asc' ? 'desc' : 'asc';
    } else {
      currentSort.field = field;
      currentSort.order = 'asc';
    }
    document.querySelectorAll('#issuesTable th').forEach(h => h.classList.remove('sorted-asc', 'sorted-desc'));
    th.classList.add('sorted-' + currentSort.order);
    loadIssues();
  });
});

function exportCSV() {
  const rows = document.querySelectorAll('#issuesBody tr');
  if (!rows.length) { showToast('No data to export', 'error'); return; }
  const headers = ['Title', 'Book ID', 'Member', 'Issue Date', 'Due Date', 'Return Date', 'Days Overdue', 'Fine (₹)', 'Status'];
  const csv = [headers.join(',')];
  rows.forEach(row => {
    const cols = row.querySelectorAll('td');
    const data = [];
    data.push('"' + (cols[0]?.textContent || '') + '"');
    data.push(cols[1]?.textContent || '');
    data.push('"' + (cols[2]?.textContent || '') + '"');
    data.push(cols[3]?.textContent || '');
    data.push(cols[4]?.textContent || '');
    data.push(cols[5]?.textContent || '');
    data.push(cols[6]?.textContent || '');
    data.push('"' + (cols[7]?.textContent || '') + '"');
    data.push('"' + (cols[8]?.textContent || '') + '"');
    csv.push(data.join(','));
  });
  const blob = new Blob([csv.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'library-circulation-export.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSV exported', 'success');
}

document.getElementById('exportBtn').addEventListener('click', exportCSV);

document.getElementById('issueDate').valueAsDate = new Date();

loadStats();
loadIssues();

const themeToggle = document.getElementById('themeToggle');
const sunIcon = themeToggle.querySelector('.icon-sun');
const moonIcon = themeToggle.querySelector('.icon-moon');

if (localStorage.getItem('library-theme') === 'dark') {
  document.body.classList.add('dark-mode');
  sunIcon.style.display = 'none';
  moonIcon.style.display = 'block';
}

themeToggle.addEventListener('click', () => {
  const isDark = document.body.classList.toggle('dark-mode');
  sunIcon.style.display = isDark ? 'none' : 'block';
  moonIcon.style.display = isDark ? 'block' : 'none';
  localStorage.setItem('library-theme', isDark ? 'dark' : 'light');
});
