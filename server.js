// Servidor Nativo Node.js - V&V INSPIRAÇÕES: Convite Cinematográfico Premium
// Sem dependências externas - Pronto para rodar com 'node server.js'

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const EVENTS_DIR = path.join(DATA_DIR, 'events');
const GUESTS_DIR = path.join(DATA_DIR, 'guests');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

// Garantir diretórios estruturados
[DATA_DIR, EVENTS_DIR, GUESTS_DIR, PUBLIC_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Sessões em memória para Autenticação Segura no Servidor
const activeSessions = new Map(); // token -> { eventId, createdAt, expiresAt }
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 Horas

function cleanExpiredSessions() {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (session.expiresAt < now) {
      activeSessions.delete(token);
    }
  }
}
setInterval(cleanExpiredSessions, 15 * 60 * 1000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.csv': 'text/csv; charset=utf-8'
};

function readJSON(file, fallback = {}) {
  try {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, JSON.stringify(fallback, null, 2), 'utf-8');
      return fallback;
    }
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (err) {
    console.error(`Erro ao ler ${file}:`, err);
    return fallback;
  }
}

function writeJSON(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error(`Erro ao gravar ${file}:`, err);
    return false;
  }
}

function sendJSON(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      if (body.length > 2e6) { // 2MB
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function getBearerToken(req) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  return null;
}

function verifyAuth(req, expectedEventId = null) {
  const token = getBearerToken(req);
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  if (expectedEventId && session.eventId && session.eventId !== expectedEventId) {
    return null;
  }
  return session;
}

function getEventConfig(eventId) {
  const config = readJSON(CONFIG_FILE, { defaultEventId: 'micaella-4anos' });
  const actualId = eventId || config.defaultEventId || 'micaella-4anos';
  const filePath = path.join(EVENTS_DIR, `${actualId}.json`);
  if (!fs.existsSync(filePath)) {
    // Retornar default se não achar
    const fallbackPath = path.join(EVENTS_DIR, `${config.defaultEventId}.json`);
    if (fs.existsSync(fallbackPath)) {
      return { id: config.defaultEventId, ...readJSON(fallbackPath) };
    }
    return null;
  }
  return { id: actualId, ...readJSON(filePath) };
}

function getGuestsFile(eventId) {
  const config = readJSON(CONFIG_FILE, { defaultEventId: 'micaella-4anos' });
  const actualId = eventId || config.defaultEventId || 'micaella-4anos';
  return path.join(GUESTS_DIR, `${actualId}.json`);
}

const server = http.createServer(async (req, res) => {
  const reqHost = req.headers.host || 'localhost';
  const parsedUrl = new URL(req.url, `http://${reqHost}`);
  const pathname = parsedUrl.pathname;
  const method = req.method;
  const query = parsedUrl.searchParams;

  // CORS Preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  // -------------------------------------------------------------
  // API: CONFIGURAÇÕES GLOBAIS E MARCA V&V INSPIRAÇÕES
  // -------------------------------------------------------------
  if (pathname === '/api/config' && method === 'GET') {
    const config = readJSON(CONFIG_FILE, {});
    return sendJSON(res, 200, config);
  }

  // -------------------------------------------------------------
  // API: DETALHES DO EVENTO (PÚBLICO)
  // -------------------------------------------------------------
  if (pathname === '/api/event' && method === 'GET') {
    const eventId = query.get('id');
    const event = getEventConfig(eventId);
    if (!event) {
      return sendJSON(res, 404, { error: 'Evento não encontrado' });
    }
    // Sanitizar dados sensíveis do retorno público
    const safeEvent = { ...event };
    delete safeEvent.adminPassword;
    return sendJSON(res, 200, safeEvent);
  }

  // -------------------------------------------------------------
  // API: AUTENTICAÇÃO SEGURA NO SERVIDOR (LOGIN)
  // -------------------------------------------------------------
  if (pathname === '/api/auth/login' && method === 'POST') {
    try {
      const body = await parseBody(req);
      const { eventId, password } = body;
      const event = getEventConfig(eventId);

      if (!event) {
        return sendJSON(res, 404, { error: 'Evento não encontrado' });
      }

      const expectedPassword = event.adminPassword || 'AdminVVEvents2026';
      if (!password || password.trim() !== expectedPassword.trim()) {
        return sendJSON(res, 401, { error: 'Senha administrativa incorreta.' });
      }

      // Gerar token de sessão criptográfico seguro
      const token = crypto.randomBytes(32).toString('hex');
      const session = {
        eventId: event.id,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS
      };
      activeSessions.set(token, session);

      return sendJSON(res, 200, {
        success: true,
        token,
        eventId: event.id,
        childName: event.childName,
        expiresIn: SESSION_TTL_MS
      });
    } catch (e) {
      return sendJSON(res, 500, { error: 'Falha no processamento do login.' });
    }
  }

  // -------------------------------------------------------------
  // API: VERIFICAÇÃO DE SESSÃO ATIVA
  // -------------------------------------------------------------
  if (pathname === '/api/auth/check' && method === 'GET') {
    const session = verifyAuth(req);
    if (!session) {
      return sendJSON(res, 401, { authenticated: false });
    }
    return sendJSON(res, 200, {
      authenticated: true,
      eventId: session.eventId,
      expiresAt: session.expiresAt
    });
  }

  // -------------------------------------------------------------
  // API: LOGOUT
  // -------------------------------------------------------------
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const token = getBearerToken(req);
    if (token) activeSessions.delete(token);
    return sendJSON(res, 200, { success: true });
  }

  // -------------------------------------------------------------
  // API: RSVP - CONFIRMAÇÃO DE PRESENÇA (PÚBLICO)
  // -------------------------------------------------------------
  if (pathname === '/api/rsvp' && method === 'POST') {
    try {
      const body = await parseBody(req);
      const { eventId, name, adults, children, companionNames, attending, message } = body;

      if (!name || !name.trim()) {
        return sendJSON(res, 400, { error: 'Por favor, informe seu nome completo.' });
      }

      const event = getEventConfig(eventId);
      const actualEventId = event ? event.id : (eventId || 'micaella-4anos');
      const guestsFile = getGuestsFile(actualEventId);
      const guests = readJSON(guestsFile, []);

      const isAttending = attending !== false && attending !== 'false' && attending !== 0 && attending !== '0';
      const parsedAdults = isAttending ? Math.max(1, parseInt(adults, 10) || 1) : 0;
      const parsedChildren = isAttending ? Math.max(0, parseInt(children, 10) || 0) : 0;

      const newGuest = {
        id: `guest_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        name: name.trim(),
        adults: parsedAdults,
        children: parsedChildren,
        attending: isAttending,
        companionNames: (companionNames || '').trim(),
        message: (message || '').trim(),
        confirmedAt: new Date().toISOString()
      };

      guests.unshift(newGuest);
      writeJSON(guestsFile, guests);

      return sendJSON(res, 201, {
        success: true,
        message: isAttending
          ? `Que alegria ter você com a gente, ${name.trim()}! Presença confirmada com sucesso! 🌺`
          : `Sentiremos sua falta, ${name.trim()}! Agradecemos o carinho em avisar. ❤️`,
        guest: newGuest
      });
    } catch (e) {
      console.error('Erro no RSVP:', e);
      return sendJSON(res, 500, { error: 'Erro ao registrar confirmação.' });
    }
  }

  // -------------------------------------------------------------
  // API ADMIN: LISTA E ESTATÍSTICAS DE CONVIDADOS (PROTEGIDO)
  // -------------------------------------------------------------
  if (pathname === '/api/admin/guests' && method === 'GET') {
    const session = verifyAuth(req);
    if (!session) {
      return sendJSON(res, 401, { error: 'Acesso negado. Faça login no painel.' });
    }

    const eventId = query.get('id') || session.eventId;
    const guestsFile = getGuestsFile(eventId);
    const guests = readJSON(guestsFile, []);

    const stats = guests.reduce(
      (acc, g) => {
        if (g.attending !== false) {
          acc.attendingCount += 1;
          acc.totalAdults += Number(g.adults) || 0;
          acc.totalChildren += Number(g.children) || 0;
          acc.totalPeople += (Number(g.adults) || 0) + (Number(g.children) || 0);
        } else {
          acc.declinedCount += 1;
        }
        acc.totalResponses += 1;
        return acc;
      },
      {
        totalResponses: 0,
        attendingCount: 0,
        declinedCount: 0,
        totalAdults: 0,
        totalChildren: 0,
        totalPeople: 0
      }
    );

    return sendJSON(res, 200, { guests, stats });
  }

  // -------------------------------------------------------------
  // API ADMIN: EXCLUIR CONVIDADO (PROTEGIDO)
  // -------------------------------------------------------------
  if (pathname.startsWith('/api/admin/guests/') && method === 'DELETE') {
    const session = verifyAuth(req);
    if (!session) {
      return sendJSON(res, 401, { error: 'Acesso negado.' });
    }

    const guestId = pathname.replace('/api/admin/guests/', '').trim();
    const eventId = query.get('id') || session.eventId;
    const guestsFile = getGuestsFile(eventId);
    let guests = readJSON(guestsFile, []);

    const initialLen = guests.length;
    guests = guests.filter(g => g.id !== guestId);

    if (guests.length === initialLen) {
      return sendJSON(res, 404, { error: 'Convidado não encontrado.' });
    }

    writeJSON(guestsFile, guests);
    return sendJSON(res, 200, { success: true, message: 'Convidado removido.' });
  }

  // -------------------------------------------------------------
  // API ADMIN: EXPORTAR CONVIDADOS EM CSV / EXCEL (PROTEGIDO)
  // -------------------------------------------------------------
  if (pathname === '/api/admin/export-csv' && method === 'GET') {
    // Permitir token via query param para download direto via link no browser
    const token = query.get('token') || getBearerToken(req);
    const session = token ? activeSessions.get(token) : null;
    if (!session || session.expiresAt < Date.now()) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Acesso expirado ou negado. Faça login novamente.');
    }

    const eventId = query.get('id') || session.eventId;
    const guestsFile = getGuestsFile(eventId);
    const guests = readJSON(guestsFile, []);

    // UTF-8 BOM para Excel reconhecer acentuação perfeitamente
    let csv = '\uFEFF';
    csv += 'Nome do Convidado;Status;Adultos;Crianças;Total Pessoas;Acompanhantes;Mensagem / Recado;Data da Confirmação\n';

    guests.forEach(g => {
      const isAttending = g.attending !== false;
      const status = isAttending ? 'Confirmado' : 'Não Comparecerá';
      const adults = isAttending ? (Number(g.adults) || 1) : 0;
      const children = isAttending ? (Number(g.children) || 0) : 0;
      const total = adults + children;
      const date = g.confirmedAt ? new Date(g.confirmedAt).toLocaleString('pt-BR') : '';
      const esc = (s) => `"${(s || '').toString().replace(/"/g, '""')}"`;

      csv += `${esc(g.name)};${status};${adults};${children};${total};${esc(g.companionNames)};${esc(g.message)};${esc(date)}\n`;
    });

    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="lista_convidados_${eventId}.csv"`,
      'Access-Control-Allow-Origin': '*'
    });
    return res.end(csv);
  }

  // -------------------------------------------------------------
  // API ADMIN: ATUALIZAR DADOS DO EVENTO (PROTEGIDO)
  // -------------------------------------------------------------
  if (pathname === '/api/admin/event' && method === 'POST') {
    const session = verifyAuth(req);
    if (!session) {
      return sendJSON(res, 401, { error: 'Acesso negado.' });
    }

    try {
      const body = await parseBody(req);
      const eventId = body.id || session.eventId;
      const eventFilePath = path.join(EVENTS_DIR, `${eventId}.json`);
      const existing = readJSON(eventFilePath, {});

      // Mesclar dados com segurança
      const updated = {
        ...existing,
        ...body,
        id: eventId
      };

      writeJSON(eventFilePath, updated);
      return sendJSON(res, 200, { success: true, event: updated });
    } catch (e) {
      return sendJSON(res, 400, { error: 'Dados inválidos ao salvar evento.' });
    }
  }

  // -------------------------------------------------------------
  // SERVIR ARQUIVOS ESTÁTICOS COM SUPORTE A RANGE REQUESTS (.MP3)
  // -------------------------------------------------------------
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  let safePath = path.normalize(path.join(PUBLIC_DIR, reqPath));

  // Proteção Directory Traversal
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Acesso Negado');
  }

  fs.stat(safePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback para index.html em caso de SPA
      const fallbackIndex = path.join(PUBLIC_DIR, 'index.html');
      if (fs.existsSync(fallbackIndex)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(fallbackIndex).pipe(res);
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Arquivo não encontrado');
      }
      return;
    }

    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const totalSize = stats.size;
    const range = req.headers.range;

    // HTTP Range Requests para áudio e mídia contínua
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;

      if (start >= totalSize || end >= totalSize) {
        res.writeHead(416, {
          'Content-Range': `bytes */${totalSize}`,
          'Access-Control-Allow-Origin': '*'
        });
        return res.end();
      }

      const chunkSize = (end - start) + 1;
      const fileStream = fs.createReadStream(safePath, { start, end });
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*'
      });
      fileStream.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': totalSize,
        'Accept-Ranges': 'bytes',
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*'
      });
      fs.createReadStream(safePath).pipe(res);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`================================================================`);
  console.log(`🎬 V&V INSPIRAÇÕES - CONVITE DIGITAL CINEMATOGRÁFICO PREMIUM`);
  console.log(`✨ Conceito: Cada momento merece ser inesquecível.`);
  console.log(`🌐 Servidor rodando em: http://localhost:${PORT}`);
  console.log(`📊 Painel Administrativo: http://localhost:${PORT}/admin.html`);
  console.log(`💼 Demonstração Comercial: http://localhost:${PORT}/#comercial`);
  console.log(`================================================================`);
});
