const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DATA_FILE = path.join(__dirname, 'data', 'documents.json');

[UPLOADS_DIR, path.join(__dirname, 'data')].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
}

const ALLOWED_TYPES = {
  'application/pdf': { ext: '.pdf', icon: 'pdf', label: 'PDF' },
  'application/msword': { ext: '.doc', icon: 'word', label: 'DOC' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: '.docx', icon: 'word', label: 'DOCX' },
  'application/vnd.ms-excel': { ext: '.xls', icon: 'excel', label: 'XLS' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { ext: '.xlsx', icon: 'excel', label: 'XLSX' },
  'application/vnd.ms-powerpoint': { ext: '.ppt', icon: 'ppt', label: 'PPT' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { ext: '.pptx', icon: 'ppt', label: 'PPTX' },
  'text/plain': { ext: '.txt', icon: 'txt', label: 'TXT' },
  'image/jpeg': { ext: '.jpg', icon: 'img', label: 'JPG' },
  'image/png': { ext: '.png', icon: 'img', label: 'PNG' },
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const id = uuidv4();
    const info = ALLOWED_TYPES[file.mimetype];
    const ext = info ? info.ext : path.extname(file.originalname);
    cb(null, id + ext);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES[file.mimetype]) return cb(null, true);
    cb(new Error('Непідтримуваний тип файлу'));
  },
  limits: { fileSize: 50 * 1024 * 1024 },
});

function readDocs() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeDocs(docs) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(docs, null, 2));
}

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.get('/api/documents', (req, res) => {
  const { search, category, page = 1, limit = 12 } = req.query;
  let docs = readDocs();

  if (search) {
    const q = search.toLowerCase();
    docs = docs.filter(d =>
      d.title.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q)
    );
  }
  if (category && category !== 'all') {
    docs = docs.filter(d => d.category === category);
  }

  docs = docs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));

  const total = docs.length;
  const start = (page - 1) * limit;
  const items = docs.slice(start, start + parseInt(limit));

  res.json({ items, total, page: parseInt(page), pages: Math.ceil(total / limit) });
});

app.get('/api/documents/:id', (req, res) => {
  const docs = readDocs();
  const doc = docs.find(d => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Документ не знайдено' });
  res.json(doc);
});

app.post('/api/documents', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Файл не завантажено' });

  const { title, description, category } = req.body;
  if (!title || !category) return res.status(400).json({ error: 'Назва та категорія обовʼязкові' });

  const info = ALLOWED_TYPES[req.file.mimetype] || { icon: 'file', label: 'FILE' };
  const doc = {
    id: path.basename(req.file.filename, path.extname(req.file.filename)),
    title: title.trim(),
    description: (description || '').trim(),
    category,
    filename: req.file.filename,
    originalName: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
    mimetype: req.file.mimetype,
    size: req.file.size,
    icon: info.icon,
    fileLabel: info.label,
    uploadedAt: new Date().toISOString(),
  };

  const docs = readDocs();
  docs.push(doc);
  writeDocs(docs);

  res.status(201).json(doc);
});

app.delete('/api/documents/:id', (req, res) => {
  let docs = readDocs();
  const doc = docs.find(d => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Документ не знайдено' });

  const filePath = path.join(UPLOADS_DIR, doc.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  docs = docs.filter(d => d.id !== req.params.id);
  writeDocs(docs);
  res.json({ success: true });
});

app.get('/api/categories', (req, res) => {
  const docs = readDocs();
  const cats = [...new Set(docs.map(d => d.category))].sort();
  res.json(cats);
});

app.get('/files/:filename', (req, res) => {
  const filePath = path.join(UPLOADS_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('Файл не знайдено');
  res.sendFile(filePath);
});

app.get('/view/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view.html'));
});

app.listen(PORT, () => {
  console.log(`Сервер запущено на http://localhost:${PORT}`);
});
