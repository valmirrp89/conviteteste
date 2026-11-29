/**
 * PAINEL ADMINISTRATIVO — 4º ANIVERSÁRIO DA MICAELLA
 */

let adminToken = sessionStorage.getItem('micaella_admin_token') || '';
let allGuests = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (adminToken) {
    const isValid = await verifyAuthToken();
    if (isValid) {
      hideLoginModal();
      loadDashboardData();
    } else {
      showLoginModal();
    }
  } else {
    showLoginModal();
  }
});

function showLoginModal() {
  document.getElementById('login-modal').style.display = 'flex';
}

function hideLoginModal() {
  document.getElementById('login-modal').style.display = 'none';
}

async function verifyAuthToken() {
  try {
    const res = await fetch('/api/auth/check', {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const password = document.getElementById('admin-password-input').value;
  const errorMsg = document.getElementById('login-error-msg');
  errorMsg.style.display = 'none';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });

    const data = await res.json();
    if (res.ok && data.token) {
      adminToken = data.token;
      sessionStorage.setItem('micaella_admin_token', adminToken);
      hideLoginModal();
      loadDashboardData();
    } else {
      errorMsg.textContent = data.error || 'Senha incorreta. Tente novamente.';
      errorMsg.style.display = 'block';
    }
  } catch (err) {
    errorMsg.textContent = 'Erro de conexão com o servidor.';
    errorMsg.style.display = 'block';
  }
}

async function handleAdminLogout() {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
  } catch (e) {}

  sessionStorage.removeItem('micaella_admin_token');
  adminToken = '';
  location.reload();
}

async function loadDashboardData() {
  await Promise.all([
    loadGuests(),
    loadEventSettings()
  ]);
}

async function loadGuests() {
  try {
    const res = await fetch('/api/admin/guests', {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });

    if (res.status === 401) {
      showLoginModal();
      return;
    }

    const data = await res.json();
    allGuests = data.guests || [];
    updateKpis(data.stats);
    renderGuestsTable(allGuests);
  } catch (e) {
    console.error('Erro ao carregar convidados:', e);
  }
}

function updateKpis(stats) {
  if (!stats) return;
  document.getElementById('kpi-total-responses').textContent = stats.totalResponses || 0;
  document.getElementById('kpi-attending').textContent = stats.attendingCount || 0;
  document.getElementById('kpi-adults').textContent = stats.totalAdults || 0;
  document.getElementById('kpi-children').textContent = stats.totalChildren || 0;
  document.getElementById('kpi-total-people').textContent = stats.totalPeople || 0;
}

function renderGuestsTable(guests) {
  const tbody = document.getElementById('guests-tbody');
  tbody.innerHTML = '';

  if (!guests.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align: center; color: rgba(255,253,247,0.5); padding: 30px;">
          Nenhum convidado confirmado ainda.
        </td>
      </tr>
    `;
    return;
  }

  guests.forEach(g => {
    const tr = document.createElement('tr');
    const isAttending = g.attending !== false;
    const total = (Number(g.adults) || 0) + (Number(g.children) || 0);
    const dateFormatted = g.confirmedAt ? new Date(g.confirmedAt).toLocaleDateString('pt-BR', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    }) : '-';

    tr.innerHTML = `
      <td><strong>${escapeHtml(g.name)}</strong></td>
      <td>
        <span class="status-tag ${isAttending ? 'status-confirmed' : 'status-declined'}">
          ${isAttending ? 'Confirmado' : 'Não Vai'}
        </span>
      </td>
      <td>${isAttending ? g.adults : '-'}</td>
      <td>${isAttending ? g.children : '-'}</td>
      <td><strong>${isAttending ? total : '-'}</strong></td>
      <td>${escapeHtml(g.companionNames || '-')}</td>
      <td style="max-width: 250px; font-style: italic; color: #ffd166;">${escapeHtml(g.message || '-')}</td>
      <td style="font-size: 0.8rem; color: rgba(255,253,247,0.6);">${dateFormatted}</td>
      <td>
        <button type="button" class="btn-del-guest" onclick="deleteGuest('${g.id}', '${escapeHtml(g.name)}')">
          🗑️ Excluir
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function filterGuestsTable() {
  const query = document.getElementById('guest-search-input').value.toLowerCase().trim();
  const statusFilter = document.getElementById('guest-status-filter').value;

  const filtered = allGuests.filter(g => {
    const matchesName = (g.name || '').toLowerCase().includes(query) || (g.companionNames || '').toLowerCase().includes(query);
    const isAttending = g.attending !== false;

    let matchesStatus = true;
    if (statusFilter === 'confirmed') matchesStatus = isAttending;
    if (statusFilter === 'declined') matchesStatus = !isAttending;

    return matchesName && matchesStatus;
  });

  renderGuestsTable(filtered);
}

async function deleteGuest(id, name) {
  if (!confirm(`Remover "${name}" da lista de presença?`)) return;

  try {
    const res = await fetch(`/api/admin/guests/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });

    if (res.ok) {
      await loadGuests();
    } else {
      alert('Erro ao excluir convidado.');
    }
  } catch (err) {
    alert('Erro de conexão ao excluir.');
  }
}

function exportToCsv() {
  window.location.href = `/api/admin/export-csv?token=${adminToken}`;
}

const PREVIEW_MONTHS = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
];
const PREVIEW_WEEKDAYS = [
  'DOMINGO', 'SEGUNDA-FEIRA', 'TERÇA-FEIRA', 'QUARTA-FEIRA',
  'QUINTA-FEIRA', 'SEXTA-FEIRA', 'SÁBADO'
];

function getVal(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

function setVal(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value ?? '';
}

function updateFeaturePreview() {
  const badge = getVal('edit-feature-badge').trim() || '🌺 SALVE ESTA DATA ESPECIAL 🌊';
  const dateStr = getVal('edit-date');
  const timeStart = getVal('edit-time') || '10:00';
  const timeEnd = getVal('edit-end-time') || '18:00';
  const customTimeText = getVal('edit-party-time-display').trim();
  const timeDisplay = customTimeText || (timeEnd ? `${timeStart} às ${timeEnd}` : timeStart);

  const partyLabel = getVal('edit-party-time-label').trim() || 'Horário da Festa:';
  const partyNote = getVal('edit-party-time-note').trim() || '☀️ Piscina liberada o dia todo!';
  const cakeLabel = getVal('edit-cake-time-label').trim() || 'Hora do Bolo & Parabéns:';
  const cakeVal = getVal('edit-cake-time').trim() || '16:00 da tarde';
  const cakeNote = getVal('edit-cake-time-note').trim() || 'Momento especial do bolo e velinhas!';

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (!Number.isNaN(dt.getTime())) {
      document.getElementById('preview-cal-top').textContent = `${PREVIEW_MONTHS[m - 1]} ${y}`;
      document.getElementById('preview-cal-day').textContent = String(d).padStart(2, '0');
      document.getElementById('preview-cal-weekday').textContent = PREVIEW_WEEKDAYS[dt.getDay()];
    }
  }

  document.getElementById('preview-feature-badge').textContent = badge;
  document.getElementById('preview-time-label').textContent = partyLabel;
  document.getElementById('preview-time-display').textContent = timeDisplay;
  document.getElementById('preview-time-note').textContent = partyNote;
  document.getElementById('preview-cake-label').textContent = cakeLabel;
  document.getElementById('preview-cake-display').textContent = cakeVal;
  document.getElementById('preview-cake-note').textContent = cakeNote;
}

async function loadEventSettings() {
  try {
    const res = await fetch('/api/event', { cache: 'no-store' });
    if (res.ok) {
      const ev = await res.json();
      setVal('edit-child-name', ev.childName);
      setVal('edit-age', ev.age);
      setVal('edit-theme-name', ev.themeName);
      setVal('edit-title', ev.title);
      setVal('edit-subtitle', ev.subtitle);
      setVal('edit-opening-quote', ev.openingQuote);

      setVal('edit-feature-badge', ev.featureBadge || '🌺 SALVE ESTA DATA ESPECIAL 🌊');
      setVal('edit-date', ev.date);
      setVal('edit-date-subtext', ev.dateSubtext || 'Sábado de Sol e Diversão');
      setVal('edit-party-time-label', ev.partyTimeLabel || 'Horário da Festa:');
      setVal('edit-party-time-display', ev.partyTimeDisplay || '');
      setVal('edit-time', ev.time);
      setVal('edit-end-time', ev.endTime);
      setVal('edit-party-time-note', ev.partyTimeNote || '☀️ Piscina liberada o dia todo!');
      setVal('edit-cake-time-label', ev.cakeTimeLabel || 'Hora do Bolo & Parabéns:');
      setVal('edit-cake-time', ev.cakeTime || '16:00 da tarde');
      setVal('edit-cake-time-note', ev.cakeTimeNote || 'Momento especial do bolo e velinhas!');

      setVal('edit-rsvp-deadline', ev.rsvpDeadline);
      setVal('edit-location-name', ev.locationName);
      setVal('edit-address', ev.address);
      setVal('edit-music-title', ev.musicTitle);
      setVal('edit-maps-url', ev.mapsUrl);
      setVal('edit-waze-url', ev.wazeUrl);
      setVal('edit-whatsapp-group', ev.whatsappGroupUrl);
      setVal('edit-description', ev.description);

      updateFeaturePreview();
    }
  } catch (err) {
    console.error('Erro ao ler evento:', err);
  }
}

async function handleSaveEventSettings(e) {
  e.preventDefault();
  const statusEl = document.getElementById('save-status-msg');
  const saveBtn = document.getElementById('btn-save-settings');
  if (statusEl) {
    statusEl.style.display = 'none';
    statusEl.classList.remove('error');
  }
  if (saveBtn) saveBtn.disabled = true;

  const childName = getVal('edit-child-name').trim();
  const age = getVal('edit-age').trim();

  const payload = {
    childName,
    age,
    themeName: getVal('edit-theme-name').trim(),
    title: getVal('edit-title').trim(),
    subtitle: getVal('edit-subtitle').trim(),
    openingTitle: childName,
    openingSubtitle: `FAZ ${age.toUpperCase()}`,
    openingQuote: getVal('edit-opening-quote').trim(),
    featureBadge: getVal('edit-feature-badge').trim(),
    date: getVal('edit-date'),
    dateSubtext: getVal('edit-date-subtext').trim(),
    partyTimeLabel: getVal('edit-party-time-label').trim(),
    partyTimeDisplay: getVal('edit-party-time-display').trim(),
    time: getVal('edit-time'),
    endTime: getVal('edit-end-time'),
    partyTimeNote: getVal('edit-party-time-note').trim(),
    cakeTimeLabel: getVal('edit-cake-time-label').trim(),
    cakeTime: getVal('edit-cake-time').trim(),
    cakeTimeNote: getVal('edit-cake-time-note').trim(),
    rsvpDeadline: getVal('edit-rsvp-deadline').trim(),
    locationName: getVal('edit-location-name').trim(),
    address: getVal('edit-address').trim(),
    musicTitle: getVal('edit-music-title').trim(),
    mapsUrl: getVal('edit-maps-url').trim(),
    wazeUrl: getVal('edit-waze-url').trim(),
    whatsappGroupUrl: getVal('edit-whatsapp-group').trim(),
    description: getVal('edit-description').trim()
  };

  const newPwd = getVal('edit-admin-password').trim();
  if (newPwd) payload.adminPassword = newPwd;

  try {
    const res = await fetch('/api/admin/event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify(payload)
    });

    if (res.status === 401) {
      showLoginModal();
      return;
    }

    if (res.ok) {
      setVal('edit-admin-password', '');
      updateFeaturePreview();
      if (statusEl) {
        statusEl.textContent = '✅ Alterações salvas com sucesso! O convite online já foi atualizado.';
        statusEl.style.display = 'inline-block';
      }
      alert('Configurações atualizadas com sucesso! ✨');
    } else {
      if (statusEl) {
        statusEl.textContent = '❌ Erro ao salvar alterações.';
        statusEl.classList.add('error');
        statusEl.style.display = 'inline-block';
      }
      alert('Erro ao salvar alterações.');
    }
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = '❌ Erro de conexão ao salvar.';
      statusEl.classList.add('error');
      statusEl.style.display = 'inline-block';
    }
    alert('Erro de conexão ao salvar.');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

function switchAdminTab(tabId, btn) {
  document.querySelectorAll('.tab-pane').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

  document.getElementById(tabId).classList.add('active');
  btn.classList.add('active');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
