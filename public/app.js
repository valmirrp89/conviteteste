/**
 * V&V INSPIRAÇÕES — CONVITE DIGITAL CINEMATOGRÁFICO PREMIUM
 * Core Application Engine
 */

let currentEvent = null;
let currentConfig = null;
let bgAudio = null;
let isAudioPlaying = false;
let currentLightboxIndex = 0;
let galleryImages = [];

// ==============================================================
// 1. INICIALIZAÇÃO DA APLICAÇÃO
// ==============================================================
document.addEventListener('DOMContentLoaded', async () => {
  bgAudio = document.getElementById('audio-theme');

  // Inicializar Canvases de Partículas
  initIntroCanvas();
  initAmbientCanvas();

  // Carregar dados da API
  await loadEventData();
  await loadConfigData();

  // Configurar Listeners
  setupEventListeners();

  // Iniciar Contagem Regressiva
  startCountdown();

  // Gerar QR Code
  initQrCode();
});

// ==============================================================
// 2. CARREGAR DADOS DO EVENTO E MARCA
// ==============================================================
async function loadEventData() {
  const urlParams = new URLSearchParams(window.location.search);
  const eventId = urlParams.get('id') || urlParams.get('e') || 'micaella-4anos';

  try {
    const res = await fetch(`/api/event?id=${encodeURIComponent(eventId)}`);
    if (res.ok) {
      currentEvent = await res.json();
    } else {
      console.warn('Usando dados em cache/fallback.');
    }
  } catch (err) {
    console.warn('Erro ao carregar do servidor, utilizando dados locais:', err);
  }

  // Preencher UI com os dados do evento
  populateEventUI(currentEvent);
}

async function loadConfigData() {
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      currentConfig = await res.json();
      renderCommercialPlans(currentConfig.plans || []);
    }
  } catch (err) {
    console.error('Erro ao carregar configurações de marca:', err);
  }
}

function populateEventUI(event) {
  if (!event) return;

  // Abertura Cinematográfica
  if (event.childName) {
    document.getElementById('intro-title').textContent = event.childName;
  }
  if (event.age) {
    document.getElementById('intro-age').textContent = `FAZ ${event.age.toUpperCase()}`;
    document.getElementById('event-age-badge').textContent = `🌺 ${event.age} de Pura Magia 🌺`;
  }
  if (event.openingQuote) {
    document.getElementById('intro-quote').textContent = event.openingQuote;
  }

  // Seção Principal
  if (event.title) document.getElementById('event-title').textContent = event.title;
  if (event.subtitle) document.getElementById('event-subtitle').textContent = event.subtitle;
  if (event.description) document.getElementById('event-description-display').textContent = event.description;
  if (event.locationName) document.getElementById('event-location-name').textContent = event.locationName;
  if (event.address) document.getElementById('event-address-display').textContent = event.address;

  // Horários e Datas
  if (event.date) {
    const [y, m, d] = event.date.split('-');
    const dateObj = new Date(y, m - 1, d);
    const options = { day: 'numeric', month: 'long', year: 'numeric' };
    document.getElementById('event-date-display').textContent = dateObj.toLocaleDateString('pt-BR', options);
  }
  if (event.time && event.endTime) {
    document.getElementById('event-time-display').textContent = `${event.time} às ${event.endTime}`;
  }
  if (event.cakeTime) {
    document.getElementById('event-cake-display').textContent = `Às ${event.cakeTime} em ponto`;
  }
  if (event.rsvpDeadline) {
    document.getElementById('rsvp-deadline-text').textContent = event.rsvpDeadline;
  }

  // Links de Rotas
  if (event.mapsUrl) {
    document.getElementById('btn-google-maps').href = event.mapsUrl;
  }
  if (event.wazeUrl) {
    document.getElementById('btn-waze').href = event.wazeUrl;
  }
  if (event.whatsappGroupUrl) {
    document.getElementById('btn-wa-group').href = event.whatsappGroupUrl;
  }

  // Galeria de Fotos
  galleryImages = event.gallery || [];
  renderGallery(galleryImages);
}

// ==============================================================
// 3. ABERTURA CINEMATOGRÁFICA & CONTROLE DE ÁUDIO
// ==============================================================
function setupEventListeners() {
  const btnEnter = document.getElementById('btn-enter-experience');
  const btnSkip = document.getElementById('btn-skip-intro');
  const btnMusicToggle = document.getElementById('btn-music-toggle');
  const btnTouchPhoto = document.getElementById('btn-touch-photo');
  const portraitFrame = document.getElementById('portrait-frame');

  if (btnEnter) {
    btnEnter.addEventListener('click', () => {
      playCinematicChime();
      startAudioPlayback();
      dismissIntro();
      triggerWelcomeConfetti();
    });
  }

  if (btnSkip) {
    btnSkip.addEventListener('click', () => {
      dismissIntro();
    });
  }

  if (btnMusicToggle) {
    btnMusicToggle.addEventListener('click', toggleAudio);
  }

  if (btnTouchPhoto) {
    btnTouchPhoto.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAudio();
    });
  }

  if (portraitFrame) {
    portraitFrame.addEventListener('click', toggleAudio);
  }
}

function dismissIntro() {
  const curtain = document.getElementById('cinematic-curtain');
  if (curtain) {
    curtain.classList.add('dismissed');
  }
}

function startAudioPlayback() {
  if (!bgAudio) return;
  bgAudio.play().then(() => {
    isAudioPlaying = true;
    updateAudioUI(true);
  }).catch(err => {
    console.warn('Autoplay bloqueado pelo navegador, aguardando interação manual:', err);
    updateAudioUI(false);
  });
}

function toggleAudio() {
  if (!bgAudio) return;
  if (bgAudio.paused) {
    bgAudio.play().then(() => {
      isAudioPlaying = true;
      updateAudioUI(true);
    }).catch(err => console.error(err));
  } else {
    bgAudio.pause();
    isAudioPlaying = false;
    updateAudioUI(false);
  }
}

function updateAudioUI(playing) {
  const btn = document.getElementById('btn-music-toggle');
  const label = document.getElementById('music-label');
  const icon = document.getElementById('music-icon');

  if (playing) {
    btn?.classList.add('playing');
    if (label) label.textContent = 'Pausar Música';
    if (icon) icon.textContent = '🔊';
  } else {
    btn?.classList.remove('playing');
    if (label) label.textContent = 'Tocar Música';
    if (icon) icon.textContent = '🎵';
  }
}

// Sintetizador Web Audio API para Som Mágico de Entrada (sem travar se sem arquivo)
function playCinematicChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
    osc.frequency.exponentialRampToValueAtTime(1046.50, ctx.currentTime + 0.6); // C6

    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 1.2);
  } catch (e) {
    // Silencioso em caso de restrição do navegador
  }
}

// ==============================================================
// 4. CONTAGEM REGRESSIVA ANIMADA
// ==============================================================
function startCountdown() {
  const daysEl = document.getElementById('days');
  const hoursEl = document.getElementById('hours');
  const minsEl = document.getElementById('minutes');
  const secsEl = document.getElementById('seconds');

  function update() {
    // Data alvo do evento: 19 de Dezembro de 2026, 10:00:00
    const targetDate = new Date('2026-12-19T10:00:00-03:00').getTime();
    const now = new Date().getTime();
    const diff = targetDate - now;

    if (diff <= 0) {
      if (daysEl) daysEl.textContent = '00';
      if (hoursEl) hoursEl.textContent = '00';
      if (minsEl) minsEl.textContent = '00';
      if (secsEl) secsEl.textContent = '00';
      return;
    }

    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);

    if (daysEl) daysEl.textContent = d < 10 ? `0${d}` : d;
    if (hoursEl) hoursEl.textContent = h < 10 ? `0${h}` : h;
    if (minsEl) minsEl.textContent = m < 10 ? `0${m}` : m;
    if (secsEl) secsEl.textContent = s < 10 ? `0${s}` : s;
  }

  update();
  setInterval(update, 1000);
}

// ==============================================================
// 5. GALERIA DE FOTOS INTERATIVA COM LIGHTBOX
// ==============================================================
function renderGallery(images) {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;
  grid.innerHTML = '';

  images.forEach((imgData, index) => {
    const item = document.createElement('div');
    item.className = 'gallery-item';
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.setAttribute('aria-label', `Ampliar foto: ${imgData.title}`);

    item.innerHTML = `
      <img src="${imgData.url}" alt="${imgData.title}" class="gallery-thumb" loading="lazy">
      <div class="gallery-overlay-badge">
        <span>${imgData.title}</span>
        <span>🔍 Ampliar</span>
      </div>
    `;

    item.addEventListener('click', () => openLightbox(index));
    grid.appendChild(item);
  });
}

function openLightbox(index) {
  currentLightboxIndex = index;
  const modal = document.getElementById('lightbox-modal');
  const imgEl = document.getElementById('lightbox-img');
  const titleEl = document.getElementById('lightbox-title');
  const descEl = document.getElementById('lightbox-desc');

  const photo = galleryImages[index];
  if (!photo) return;

  imgEl.src = photo.url;
  titleEl.textContent = photo.title;
  descEl.textContent = photo.caption;

  modal.classList.add('open');
}

function closeLightbox(e) {
  if (e && e.target !== e.currentTarget && !e.target.classList.contains('modal-close-btn')) {
    return;
  }
  document.getElementById('lightbox-modal').classList.remove('open');
}

function navigateLightbox(direction) {
  if (!galleryImages.length) return;
  currentLightboxIndex = (currentLightboxIndex + direction + galleryImages.length) % galleryImages.length;
  openLightbox(currentLightboxIndex);
}

// Suporte a teclado no lightbox
document.addEventListener('keydown', (e) => {
  const modal = document.getElementById('lightbox-modal');
  if (!modal || !modal.classList.contains('open')) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowRight') navigateLightbox(1);
  if (e.key === 'ArrowLeft') navigateLightbox(-1);
});

// ==============================================================
// 6. FORMULÁRIO RSVP (CONFIRMAÇÃO DE PRESENÇA)
// ==============================================================
function updateAttendanceChoice(isAttending) {
  const pillYes = document.getElementById('pill-attending-yes');
  const pillNo = document.getElementById('pill-attending-no');
  const detailsFields = document.getElementById('attending-details-fields');

  if (isAttending) {
    pillYes.classList.add('active');
    pillNo.classList.remove('active', 'declined');
    detailsFields.style.display = 'block';
  } else {
    pillNo.classList.add('active', 'declined');
    pillYes.classList.remove('active');
    detailsFields.style.display = 'none';
  }
}

function adjustCount(inputId, delta) {
  const input = document.getElementById(inputId);
  if (!input) return;
  let val = parseInt(input.value, 10) || 0;
  const min = parseInt(input.min, 10) || 0;
  const max = parseInt(input.max, 10) || 15;
  val = Math.max(min, Math.min(max, val + delta));
  input.value = val;
}

async function handleRsvpSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const btnSubmit = document.getElementById('btn-submit-rsvp');
  const textSpan = btnSubmit.querySelector('.btn-text');
  const loaderSpan = btnSubmit.querySelector('.btn-loader');

  const formData = new FormData(form);
  const attendingChoice = formData.get('attending') === 'yes';

  const payload = {
    eventId: currentEvent ? currentEvent.id : 'micaella-4anos',
    name: formData.get('name'),
    attending: attendingChoice,
    adults: attendingChoice ? formData.get('adults') : 0,
    children: attendingChoice ? formData.get('children') : 0,
    companionNames: formData.get('companionNames') || '',
    message: formData.get('message') || ''
  };

  btnSubmit.disabled = true;
  textSpan.style.display = 'none';
  loaderSpan.style.display = 'inline';

  try {
    const res = await fetch('/api/rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (res.ok) {
      triggerWelcomeConfetti();
      openSuccessModal(
        attendingChoice ? 'Presença Confirmada com Sucesso!' : 'Agradecemos o Aviso!',
        data.message || 'Sua resposta foi registrada na lista oficial da festa.'
      );
      form.reset();
      updateAttendanceChoice(true);
    } else {
      alert(data.error || 'Erro ao registrar sua confirmação.');
    }
  } catch (err) {
    alert('Erro de conexão com o servidor. Tente novamente.');
  } finally {
    btnSubmit.disabled = false;
    textSpan.style.display = 'inline';
    loaderSpan.style.display = 'none';
  }
}

function openSuccessModal(title, msg) {
  document.getElementById('success-modal-title').textContent = title;
  document.getElementById('success-modal-message').textContent = msg;
  document.getElementById('success-modal').classList.add('open');
}

function closeSuccessModal() {
  document.getElementById('success-modal').classList.remove('open');
}

// ==============================================================
// 7. UTILITÁRIOS: CALENDÁRIO, WHATSAPP & QR CODE
// ==============================================================
function addToCalendar() {
  const title = encodeURIComponent('4º Aniversário da Micaella! 🌺🌊');
  const details = encodeURIComponent('Venha comemorar os 4 aninhos da Micaella em uma grande aventura tropical com piscina e sol! Endereço: Rua Ouro Velho, 116.');
  const location = encodeURIComponent('Rua Ouro Velho, 116 - Belo Horizonte, MG');
  // 19/12/2026 das 10:00 às 18:00 (UTC 13:00 às 21:00)
  const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=20261219T130000Z/20261219T210000Z&details=${details}&location=${location}`;
  window.open(gcalUrl, '_blank');
}

function shareOnWhatsApp() {
  const text = encodeURIComponent(
    `🌺🌊 Olá! Olha que lindo o convite digital cinematográfico do 4º Aniversário da Micaella! Venha navegar com a gente nessa grande aventura tropical: ${window.location.href}`
  );
  window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
}

function initQrCode() {
  const canvas = document.getElementById('qr-code-canvas');
  const linkDisplay = document.getElementById('qr-link-display');
  const currentUrl = window.location.href;

  if (linkDisplay) linkDisplay.textContent = currentUrl;

  if (canvas && window.QRCode) {
    QRCode.toCanvas(canvas, currentUrl, {
      width: 200,
      margin: 1,
      color: {
        dark: '#07172b',
        light: '#ffffff'
      }
    }, (err) => {
      if (err) console.error('Erro ao gerar QR Code:', err);
    });
  }
}

function openQrModal() {
  initQrCode();
  document.getElementById('qr-modal').classList.add('open');
}

function closeQrModal(e) {
  if (e && e.target !== e.currentTarget && !e.target.classList.contains('modal-close-btn')) {
    return;
  }
  document.getElementById('qr-modal').classList.remove('open');
}

function copyInviteLink() {
  navigator.clipboard.writeText(window.location.href).then(() => {
    alert('Link do convite copiado para a área de transferência! 📋');
  });
}

// ==============================================================
// 8. MODAL COMERCIAL: V&V INSPIRAÇÕES
// ==============================================================
function renderCommercialPlans(plans) {
  const container = document.getElementById('commercial-plans-container');
  if (!container) return;
  container.innerHTML = '';

  plans.forEach(plan => {
    const card = document.createElement('div');
    card.className = `plan-card ${plan.recommended ? 'recommended' : ''}`;
    
    let featuresHTML = '';
    (plan.features || []).forEach(f => {
      featuresHTML += `<li>${f}</li>`;
    });

    card.innerHTML = `
      ${plan.recommended ? '<span class="plan-tag">Mais Escolhido ⭐</span>' : ''}
      <h4 class="plan-title">${plan.name}</h4>
      <p class="plan-desc">${plan.description}</p>
      <ul class="plan-features-list">
        ${featuresHTML}
      </ul>
    `;
    container.appendChild(card);
  });
}

function openCommercialModal() {
  document.getElementById('commercial-modal').classList.add('open');
}

function closeCommercialModal(e) {
  if (e && e.target !== e.currentTarget && !e.target.classList.contains('modal-close-btn')) {
    return;
  }
  document.getElementById('commercial-modal').classList.remove('open');
}

// ==============================================================
// 9. SISTEMA DE CONFETES E PARTÍCULAS CANVAS
// ==============================================================
function triggerWelcomeConfetti() {
  if (typeof confetti !== 'function') return;

  const count = 200;
  const defaults = {
    origin: { y: 0.7 }
  };

  function fire(particleRatio, opts) {
    confetti(Object.assign({}, defaults, opts, {
      particleCount: Math.floor(count * particleRatio)
    }));
  }

  fire(0.25, { spread: 26, startVelocity: 55, colors: ['#ffd166', '#06d6a0', '#f72585'] });
  fire(0.2, { spread: 60, colors: ['#ffd166', '#f8961e', '#ffffff'] });
  fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8, colors: ['#06d6a0', '#ffd166', '#33ccff'] });
  fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
}

// Partículas de Abertura (Stardust & Embers)
function initIntroCanvas() {
  const canvas = document.getElementById('intro-particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = canvas.width = window.innerWidth;
  let height = canvas.height = window.innerHeight;

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const particles = [];
  const particleCount = Math.min(80, Math.floor(width / 15));

  for (let i = 0; i < particleCount; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 2.8 + 0.8,
      speedY: -(Math.random() * 0.8 + 0.2),
      speedX: (Math.random() - 0.5) * 0.5,
      alpha: Math.random() * 0.8 + 0.2,
      color: Math.random() > 0.4 ? '#ffd166' : '#06d6a0'
    });
  }

  function loop() {
    ctx.clearRect(0, 0, width, height);

    particles.forEach(p => {
      p.y += p.speedY;
      p.x += p.speedX;

      if (p.y < -10) {
        p.y = height + 10;
        p.x = Math.random() * width;
      }

      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });

    requestAnimationFrame(loop);
  }

  loop();
}

// Partículas Ambientais de Fundo
function initAmbientCanvas() {
  const canvas = document.getElementById('ambient-particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = canvas.width = window.innerWidth;
  let height = canvas.height = window.innerHeight;

  window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  });

  const sparkles = [];
  const sparkleCount = 40;

  for (let i = 0; i < sparkleCount; i++) {
    sparkles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 2 + 1,
      vy: -(Math.random() * 0.4 + 0.1),
      vx: (Math.random() - 0.5) * 0.3,
      alpha: Math.random() * 0.5 + 0.1
    });
  }

  function animate() {
    ctx.clearRect(0, 0, width, height);

    sparkles.forEach(s => {
      s.y += s.vy;
      s.x += s.vx;

      if (s.y < 0) s.y = height;
      if (s.x < 0) s.x = width;
      if (s.x > width) s.x = 0;

      ctx.fillStyle = '#ffd166';
      ctx.globalAlpha = s.alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    requestAnimationFrame(animate);
  }

  animate();
}
