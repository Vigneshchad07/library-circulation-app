const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function readData() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function toLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function deriveStatus(record) {
  if (record.return_date) return 'returned';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(record.due_date + 'T00:00:00');
  return due < today ? 'overdue' : 'issued';
}

function enhance(record) {
  const computed = deriveStatus(record);
  record.status = computed;
  if (computed === 'overdue') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(record.due_date + 'T00:00:00');
    record.days_overdue = Math.floor((today - due) / (1000 * 60 * 60 * 24));
    record.fine = record.days_overdue * 10;
  } else if (computed === 'returned' && record.return_date && record.due_date) {
    const ret = new Date(record.return_date + 'T00:00:00');
    const due = new Date(record.due_date + 'T00:00:00');
    const lateDays = Math.floor((ret - due) / (1000 * 60 * 60 * 24));
    record.fine = lateDays > 0 ? lateDays * 10 : 0;
    record.days_overdue = null;
  } else {
    record.fine = 0;
    record.days_overdue = null;
  }
  return record;
}

app.get('/api/issues', (req, res) => {
  let issues = readData();
  issues = issues.map(enhance);

  const { status, search, sort, order } = req.query;
  if (status && status !== 'all') {
    issues = issues.filter(i => i.status === status);
  }

  if (search) {
    const q = search.toLowerCase();
    issues = issues.filter(i =>
      i.title.toLowerCase().includes(q) ||
      i.member_name.toLowerCase().includes(q)
    );
  }

  if (sort) {
    const dir = order === 'desc' ? -1 : 1;
    issues.sort((a, b) => {
      if (sort === 'days_overdue') {
        return ((a.days_overdue || 0) - (b.days_overdue || 0)) * dir;
      }
      if (sort === 'issue_date' || sort === 'due_date') {
        return (a[sort] || '').localeCompare(b[sort] || '') * dir;
      }
      return 0;
    });
  }

  res.json(issues);
});

app.get('/api/issues/stats', (req, res) => {
  let issues = readData().map(enhance);

  const total = issues.length;
  const active = issues.filter(i => i.status !== 'returned').length;
  const overdue = issues.filter(i => i.status === 'overdue').length;
  const returned = issues.filter(i => i.status === 'returned').length;
  const totalFine = issues.reduce((sum, i) => sum + (i.fine || 0), 0);
  const outstandingFine = issues.filter(i => i.status !== 'returned').reduce((sum, i) => sum + (i.fine || 0), 0);

  const count = {};
  issues.forEach(i => {
    count[i.title] = (count[i.title] || 0) + 1;
  });
  const mostBorrowed = Object.entries(count)
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const recent = [...issues].sort((a, b) => b.issue_id - a.issue_id).slice(0, 5);

  res.json({ total, active, overdue, returned, totalFine, outstandingFine, mostBorrowed, recent });
});

app.get('/api/issues/:id', (req, res) => {
  let issues = readData();
  const issue = issues.find(i => i.issue_id === parseInt(req.params.id));
  if (!issue) return res.status(404).json({ error: 'Record not found' });
  res.json(enhance(issue));
});

app.post('/api/issues', (req, res) => {
  const { book_id, title, member_name, issue_date } = req.body;

  const errors = [];
  if (!book_id) errors.push('Book ID is required');
  if (!title) errors.push('Title is required');
  if (!member_name || !member_name.trim()) errors.push('Member name is required');
  if (!issue_date) errors.push('Issue date is required');

  if (errors.length) {
    return res.status(400).json({ error: errors.join('; ') });
  }

  const issueDate = new Date(issue_date + 'T00:00:00');
  if (isNaN(issueDate.getTime())) {
    return res.status(400).json({ error: 'Invalid issue date format' });
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (issueDate > today) {
    return res.status(400).json({ error: 'Issue date cannot be in the future' });
  }

  const dueDate = new Date(issueDate);
  dueDate.setDate(dueDate.getDate() + 14);

  const issues = readData();
  const newIssue = {
    issue_id: issues.length ? Math.max(...issues.map(i => i.issue_id)) + 1 : 1,
    book_id: parseInt(book_id),
    title,
    member_name: member_name.trim(),
    issue_date,
    due_date: toLocalDateStr(dueDate),
    return_date: null,
    status: 'issued'
  };

  issues.push(newIssue);
  writeData(issues);
  res.status(201).json(enhance(newIssue));
});

app.put('/api/issues/:id/return', (req, res) => {
  const issues = readData();
  const idx = issues.findIndex(i => i.issue_id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Record not found' });

  if (issues[idx].return_date) {
    return res.status(400).json({ error: 'Book already returned' });
  }

  const today = toLocalDateStr(new Date());
  issues[idx].return_date = today;
  writeData(issues);
  res.json(enhance(issues[idx]));
});

app.put('/api/issues/:id', (req, res) => {
  const issues = readData();
  const idx = issues.findIndex(i => i.issue_id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Record not found' });

  const { member_name, issue_date, return_date } = req.body;

  if (member_name !== undefined) {
    if (!member_name.trim()) return res.status(400).json({ error: 'Member name cannot be empty' });
    issues[idx].member_name = member_name.trim();
  }

  if (issue_date !== undefined) {
    const d = new Date(issue_date + 'T00:00:00');
    if (isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid issue date' });
    if (d > new Date()) return res.status(400).json({ error: 'Issue date cannot be in the future' });
    issues[idx].issue_date = issue_date;
    const due = new Date(d);
    due.setDate(due.getDate() + 14);
    issues[idx].due_date = toLocalDateStr(due);
  }

  if (return_date !== undefined) {
    if (return_date === null || return_date === '') {
      issues[idx].return_date = null;
    } else {
      const d = new Date(return_date + 'T00:00:00');
      if (isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid return date' });
      if (d < new Date(issues[idx].issue_date + 'T00:00:00')) {
        return res.status(400).json({ error: 'Return date cannot be before issue date' });
      }
      issues[idx].return_date = return_date;
    }
  }

  writeData(issues);
  res.json(enhance(issues[idx]));
});

app.delete('/api/issues/:id', (req, res) => {
  let issues = readData();
  const idx = issues.findIndex(i => i.issue_id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Record not found' });
  issues.splice(idx, 1);
  writeData(issues);
  res.json({ message: 'Record deleted' });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Library server running at http://localhost:${PORT}`);
});
