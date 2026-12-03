import { CAR_TYPES, silhouettePath } from './cars.js';
import { CIRCUITS } from './track.js';

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}

function el(tag, cls, parent, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export function createHud(root) {
  const hud = {};
  const tl = el('div', 'hud hud-tl panel', root);
  hud.lapLabel = el('div', 'small-label', tl, 'LAP');
  hud.lapBig = el('div', 'lap-big', tl, 'LAP 1/3');
  hud.timeLine = el('div', 'time-line', tl, '0:00.0');
  hud.bestLine = el('div', 'time-line', tl, 'BEST --:--.-');
  hud.bestLine.style.fontSize = '15px';

  const tr = el('div', 'hud hud-tr panel', root);
  hud.posLabel = el('div', 'small-label', tr, 'POSITION');
  hud.posBig = el('div', 'pos-big', tr, 'P8/8');
  hud.gapLine = el('div', 'gap-line', tr, '—');

  const br = el('div', 'hud hud-br', root);
  const speedPanel = el('div', 'panel', br);
  hud.speedBig = el('span', 'speed-big', speedPanel, '0');
  hud.speedUnit = el('span', 'speed-unit', speedPanel, ' km/h');
  hud.driftLine = el('div', 'drift-line', speedPanel, '');
  const boostWrap = el('div', 'boost-wrap', speedPanel);
  el('div', 'boost-label', boostWrap, 'BOOST · SHIFT');
  const boostBar = el('div', 'boost-bar', boostWrap);
  hud.boostFill = el('div', 'boost-fill', boostBar);

  const bl = el('div', 'hud hud-bl panel', root);
  el('div', 'small-label', bl, 'TRACK MAP');
  hud.minimap = document.createElement('canvas');
  hud.minimap.id = 'minimap';
  hud.minimap.width = 336;
  hud.minimap.height = 256;
  bl.appendChild(hud.minimap);
  hud.minimapCtx = hud.minimap.getContext('2d');

  hud.hudEls = [tl, tr, br, bl];

  const center = el('div', 'popup-center', root);
  hud.countLights = el('div', 'count-lights', center);
  hud.countLightEls = [];
  for (let i = 0; i < 3; i++) hud.countLightEls.push(el('div', 'count-light', hud.countLights));
  hud.countLights.classList.add('hidden');
  hud.popupMain = el('div', 'popup-main', center, '');
  hud.popupSub = el('div', 'popup-sub', center, '');
  hud.popupTimer = 0;
  hud.slipTag = el('div', 'popup-sub popup-slip', center, '');
  hud.slipTag.style.marginTop = '8px';

  return hud;
}

export function setHudVisible(hud, visible) {
  for (const node of hud.hudEls) node.classList.toggle('hidden', !visible);
}

export function showPopup(hud, mainText, subText, seconds, mainClass) {
  hud.popupMain.textContent = mainText;
  hud.popupMain.className = 'popup-main' + (mainClass ? ' ' + mainClass : '');
  hud.popupSub.textContent = subText || '';
  hud.popupTimer = seconds;
}

export function updatePopupTimer(hud, dt) {
  if (hud.popupTimer > 0) {
    hud.popupTimer -= dt;
    if (hud.popupTimer <= 0) {
      hud.popupMain.textContent = '';
      hud.popupSub.textContent = '';
    }
  }
}

export function setCountdownLights(hud, stage) {
  if (stage === 'off') {
    hud.countLights.classList.add('hidden');
    return;
  }
  hud.countLights.classList.remove('hidden');
  hud.countLightEls.forEach((node, i) => {
    node.className = 'count-light';
    if (stage === 'go') node.classList.add('on-green');
    else if (typeof stage === 'number' && i < stage) node.classList.add('on-red');
  });
}

export function updateHud(hud, state) {
  hud.lapBig.textContent = 'LAP ' + Math.min(3, state.lap) + '/3';
  hud.timeLine.textContent = formatTime(state.raceTime);
  hud.bestLine.textContent = 'BEST ' + formatTime(state.bestLap);
  hud.posBig.textContent = 'P' + state.position + '/8';
  if (state.gap) hud.gapLine.textContent = '▲ ' + state.gap.seconds.toFixed(1) + 's · ' + state.gap.name;
  else hud.gapLine.textContent = 'LEADER';
  hud.speedBig.textContent = String(Math.round(Math.abs(state.speedKmh)));
  hud.boostFill.style.width = Math.round(state.boostMeter * 100) + '%';
  hud.driftLine.textContent = state.drifting ? 'DRIFTING…' : (state.driftScore > 0 ? 'DRIFT SCORE ' + Math.round(state.driftScore) : '');
  hud.slipTag.textContent = state.slipstream ? 'SLIPSTREAM!' : '';
  if (state.wrongWay) showPopup(hud, 'WRONG WAY!', 'Turn around', 0.4, 'popup-drift');
}

export function drawMinimap(hud, outline, cars, playerIndex) {
  const g = hud.minimapCtx;
  const W = hud.minimap.width;
  const H = hud.minimap.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(10,16,34,0.35)';
  g.fillRect(0, 0, W, H);
  g.beginPath();
  outline.points.forEach((p, i) => {
    const x = p.x * (W - 24) + 12;
    const y = p.y * (H - 24) + 12;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.closePath();
  g.strokeStyle = '#f5f7fa';
  g.lineWidth = 7;
  g.stroke();
  g.strokeStyle = '#39445e';
  g.lineWidth = 3;
  g.stroke();
  const start = outline.points[0];
  g.fillStyle = '#ffd75e';
  g.fillRect(start.x * (W - 24) + 8, start.y * (H - 24) + 8, 9, 9);
  cars.forEach((car, i) => {
    const p = outline.project(car.worldPos);
    const x = p.x * (W - 24) + 12;
    const y = p.y * (H - 24) + 12;
    g.beginPath();
    g.arc(x, y, i === playerIndex ? 8 : 5.5, 0, Math.PI * 2);
    g.fillStyle = i === playerIndex ? '#ffd75e' : (car.dotColor || '#9fe8ff');
    g.fill();
    g.strokeStyle = '#0b1020';
    g.lineWidth = 2;
    g.stroke();
  });
}

function statBar(parent, name, value) {
  const row = el('div', 'stat-row', parent);
  el('span', 'stat-name', row, name);
  const track = el('div', 'stat-track', row);
  const fill = el('div', 'stat-fill', track);
  fill.style.width = value + '%';
}

export function createTitleScreen(root, callbacks) {
  const layer = el('div', 'menu-layer', root);
  const title = el('div', 'game-title', layer);
  title.innerHTML = 'ULTIMATE <span class="accent">RACING</span> 3D';
  el('div', 'game-subtitle', layer, 'Sunspire Coast · Neon Canyon · 3 Laps · 8 Cars');

  el('div', 'small-label', layer, 'CHOOSE YOUR CAR').style.marginTop = '16px';
  const carRow = el('div', 'menu-row', layer);
  const carCards = {};
  for (const id of ['vex', 'koda', 'rune']) {
    const car = CAR_TYPES[id];
    const card = el('div', 'car-card', carRow);
    card.dataset.carId = id;
    const svgWrap = document.createElement('div');
    svgWrap.innerHTML = '<svg viewBox="0 0 232 60" class="silhouette"><path d="' + silhouettePath(id) + '" fill="#' + car.color.toString(16).padStart(6, '0') + '" stroke="#ffffff" stroke-width="2"/></svg>';
    card.appendChild(svgWrap.firstChild);
    el('h3', '', card, car.name);
    el('div', 'card-tag', card, car.tag);
    statBar(card, 'SPEED', car.bars.speed);
    statBar(card, 'ACCEL', car.bars.accel);
    statBar(card, 'GRIP', car.bars.grip);
    statBar(card, 'DRIFT', car.bars.drift);
    card.addEventListener('click', () => callbacks.onSelectCar(id));
    carCards[id] = card;
  }

  el('div', 'small-label', layer, 'CHOOSE YOUR CIRCUIT').style.marginTop = '14px';
  const trackRow = el('div', 'menu-row', layer);
  const trackCards = {};
  for (const id of ['sunspire', 'neon']) {
    const circuit = CIRCUITS[id];
    const card = el('div', 'track-card', trackRow);
    card.dataset.trackId = id;
    el('h3', '', card, circuit.name);
    el('div', 'card-tag', card, circuit.tag);
    el('div', 'track-desc', card, circuit.description);
    card.addEventListener('click', () => callbacks.onSelectTrack(id));
    trackCards[id] = card;
  }

  const buttons = el('div', 'menu-buttons', layer);
  const startBtn = el('button', 'btn btn-primary', buttons, '▶ START RACE');
  startBtn.addEventListener('click', () => callbacks.onStart());
  const howBtn = el('button', 'btn', buttons, 'HOW TO PLAY');
  const controls = el('div', 'controls-box', layer);
  controls.innerHTML = '<b>WASD / Arrows</b> drive &nbsp;·&nbsp; <b>Space</b> drift &nbsp;·&nbsp; <b>Shift</b> boost &nbsp;·&nbsp; <b>C</b> camera &nbsp;·&nbsp; <b>R</b> reset &nbsp;·&nbsp; <b>Enter</b> start<br>' +
    'Brake early at the <b>150 · 100 · 50</b> boards. Tail a rival to charge <b>SLIPSTREAM</b> boost. Drift for score, keep it off the walls and sand.<br>' +
    'Drag the mouse to orbit the car. Arrow keys + Enter work for every menu.';
  howBtn.addEventListener('click', () => controls.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  el('div', 'hint-line', layer, 'Tip: time your throttle on GO for a launch bonus. First to finish 3 laps wins.');

  return {
    layer, carCards, trackCards, startBtn, howBtn, controls,
    refresh(selectedCar, selectedTrack) {
      for (const id of Object.keys(carCards)) carCards[id].classList.toggle('selected', id === selectedCar);
      for (const id of Object.keys(trackCards)) trackCards[id].classList.toggle('selected', id === selectedTrack);
    },
    show() { layer.classList.remove('hidden'); },
    hide() { layer.classList.add('hidden'); },
  };
}

export function createResultsScreen(root, callbacks) {
  const layer = el('div', 'results-layer hidden', root);
  const card = el('div', 'results-card', layer);
  el('div', 'trophy', card, '🏆');
  el('div', 'results-title', card, 'RACE RESULTS');
  const grade = el('div', 'grade-big', card, 'S');
  const statsRow = el('div', 'results-stats', card);
  const mkStat = (k) => {
    const box = el('div', 'rstat', statsRow);
    const v = el('div', 'v', box, '—');
    el('div', 'k', box, k);
    return v;
  };
  const posV = mkStat('POSITION');
  const timeV = mkStat('TOTAL TIME');
  const bestV = mkStat('BEST LAP');
  const driftV = mkStat('DRIFT SCORE');
  const table = document.createElement('table');
  table.className = 'results-table';
  card.appendChild(table);
  const buttons = el('div', 'menu-buttons', card);
  const againBtn = el('button', 'btn btn-primary', buttons, 'RACE AGAIN');
  againBtn.addEventListener('click', () => callbacks.onRaceAgain());
  const changeBtn = el('button', 'btn', buttons, 'CHANGE CAR / TRACK');
  changeBtn.addEventListener('click', () => callbacks.onChangeSetup());

  return {
    layer, againBtn, changeBtn,
    show(results) {
      grade.textContent = results.grade;
      posV.textContent = 'P' + results.position + ' / 8';
      timeV.textContent = formatTime(results.totalTime);
      bestV.textContent = formatTime(results.bestLap);
      driftV.textContent = String(Math.round(results.driftScore));
      let html = '<tr><th>POS</th><th>DRIVER</th><th>CAR</th><th>TIME / GAP</th></tr>';
      results.rows.forEach((row) => {
        html += '<tr' + (row.isPlayer ? ' class="player-row"' : '') + '><td>' + row.position + '</td><td>' + row.name + '</td><td>' + row.carName + '</td><td>' + row.timeText + '</td></tr>';
      });
      table.innerHTML = html;
      layer.classList.remove('hidden');
    },
    hide() { layer.classList.add('hidden'); },
  };
}
