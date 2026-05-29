// FOOTZY - Premier League Live Tracker
// Backend proxy handles the API key — see server.js and .env
const API_BASE = '/api';
let CURRENT_LEAGUE_ID = 2021; // Default: Premier League

function getSeason(leagueId) {
  if (leagueId === 2000) return 2026; // FIFA World Cup 2026
  if (leagueId === 2018) return 2024; // UEFA Euros 2024
  return 2025; // Default standard leagues
}

// ── State ──────────────────────────────────────────────────────────────────
const state = {
  showAllFixtures: false,
  allFixtures: [],
  activeStat: 'scorers',
  standings: [],
  fixtures: [],
  scorers: [],
};

// ── Helpers ────────────────────────────────────────────────────────────────
function getDate(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().split('T')[0];
}

async function apiFetch(path) {
  try {
    const res = await fetch(`${API_BASE}${path}`);
    if (!res.ok) {
      let errorMsg = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        if (errJson && errJson.error) {
          errorMsg = errJson.error;
        }
      } catch (parseErr) {
        try {
          const errText = await res.text();
          if (errText) errorMsg = errText;
        } catch (textErr) {}
      }
      throw new Error(errorMsg);
    }
    return await res.json();
  } catch (e) {
    console.warn('API error:', e.message);
    return { error: e.message };
  }
}

function show(el) { el && el.classList.remove('hidden'); }
function hide(el) { el && el.classList.add('hidden'); }

function statusClass(s) {
  if (['IN_PLAY','PAUSED'].includes(s)) return 'status-live';
  if (s === 'FINISHED') return 'status-ft';
  if (s === 'HALFTIME') return 'status-ht';
  return 'status-scheduled';
}
function statusLabel(m) {
  if (['IN_PLAY','PAUSED'].includes(m.status)) return `LIVE ${m.minute ? m.minute+"'" : ''}`;
  if (m.status === 'HALFTIME') return 'HT';
  
  if (!m.utcDate) return '--:--';
  const d = new Date(m.utcDate);
  const dateStr = d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  
  if (m.status === 'FINISHED' || m.status === 'AWARDED') return `FT • ${dateStr}`;
  return `${dateStr}, ${timeStr}`;
}

function crest(url, name, cls='team-crest') {
  if (url) return `<img src="${url}" alt="${name}" class="${cls}" onerror="this.style.display='none'">`;
  return `<div class="crest-placeholder">${(name||'?').substring(0,3).toUpperCase()}</div>`;
}

// ── FIXTURES ───────────────────────────────────────────────────────────────
async function loadFixtures() {
  const loading = document.getElementById('fixtures-loading');
  const empty   = document.getElementById('fixtures-empty');
  const list    = document.getElementById('fixtures-list');
  
  if (!state.allFixtures.length) {
    show(loading); hide(empty); hide(list);
    list.innerHTML = '';
    const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/matches?season=${SEASON}`);
    if (data && data.error) {
      hide(loading);
      show(empty);
      let errMsg = 'Fixtures data could not be loaded.';
      if (data.error.includes('429')) {
        errMsg = 'Rate limit exceeded (10 req/min). Please wait a moment and refresh.';
      } else if (data.error.includes('403') || data.error.includes('restricted')) {
        errMsg = 'This competition or season is restricted or unavailable on the free tier.';
      }
      empty.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="var(--accent-red)" stroke-width="1.5" width="48" height="48">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <p style="color:var(--accent-red);font-weight:600;margin-top:8px">${errMsg}</p>
      `;
      return;
    }
    state.allFixtures = data?.matches ?? [];
  }

  hide(loading);
  
  let matches = [...state.allFixtures];
  const viewMoreBtn = document.getElementById('fixtures-view-more');

  // Sort ALL chronologically (past -> future)
  matches.sort((a,b) => new Date(a.utcDate) - new Date(b.utcDate));
  
  const live = matches.filter(m => ['IN_PLAY', 'PAUSED', 'HALFTIME'].includes(m.status));
  const finished = matches.filter(m => ['FINISHED', 'AWARDED'].includes(m.status));

  if (!state.showAllFixtures) {
     matches = [...finished.slice(-5), ...live];
     viewMoreBtn.textContent = 'View More Fixtures';
  } else {
     // matches remains the full list, sorted chronologically
     viewMoreBtn.textContent = 'View Less';
  }
  
  if (state.allFixtures.length > 5) {
      show(viewMoreBtn);
  } else {
      hide(viewMoreBtn);
  }

  state.fixtures = matches;

  if (!matches.length) { show(empty); hide(list); return; }

  hide(empty);
  show(list);
  list.innerHTML = matches.map((m, i) => {
    const home = m.homeTeam, away = m.awayTeam;
    const score = m.score?.fullTime ?? m.score?.halfTime;
    const isLive = ['IN_PLAY','PAUSED'].includes(m.status);
    const scoreStr = (score?.home != null && score?.away != null)
      ? `<span class="${isLive ? 'score-live' : ''}">${score.home} - ${score.away}</span>`
      : `<span class="score-dash">vs</span>`;
    return `
    <div class="fixture-card" id="fixture-${i}" data-idx="${i}">
      <div class="fixture-teams">
        <div class="team-side home">${crest(home.crest,home.shortName)}<span class="team-name">${home.shortName||home.name}</span></div>
        <div class="fixture-score">${scoreStr}</div>
        <div class="team-side away"><span class="team-name">${away.shortName||away.name}</span>${crest(away.crest,away.shortName)}</div>
      </div>
      <div class="fixture-meta">
        <div class="fixture-time">${statusLabel(m)}</div>
        <span class="fixture-status ${statusClass(m.status)}">${m.status === 'FINISHED' ? 'FT' : m.status === 'HALFTIME' ? 'HT' : isLive ? '● LIVE' : 'Scheduled'}</span>
      </div>
    </div>`;
  }).join('');

  list.querySelectorAll('.fixture-card').forEach(card => {
    card.addEventListener('click', () => openMatchModal(state.fixtures[+card.dataset.idx]));
  });

  // Handle scrolling when expanded
  if (state.showAllFixtures) {
    setTimeout(() => {
      // Find first upcoming or live
      const targetIdx = matches.findIndex(m => ['SCHEDULED', 'TIMED', 'IN_PLAY', 'PAUSED', 'HALFTIME'].includes(m.status));
      // Scroll to the most recently finished match so upcoming is below it
      let scrollTargetId = targetIdx !== -1 ? `fixture-${targetIdx}` : `fixture-${matches.length - 1}`;
      if (targetIdx > 0) scrollTargetId = `fixture-${targetIdx - 1}`;
      
      const el = document.getElementById(scrollTargetId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  } else {
    // Scroll back to top of fixtures section when collapsed
    document.getElementById('fixtures').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ── MATCH MODAL ────────────────────────────────────────────────────────────
async function openMatchModal(m) {
  const overlay = document.getElementById('match-modal-overlay');
  const content = document.getElementById('modal-content');
  show(overlay);
  const home = m.homeTeam, away = m.awayTeam;
  const score = m.score?.fullTime ?? m.score?.halfTime;
  const scoreStr = (score?.home != null) ? `${score.home} - ${score.away}` : 'vs';
  const isLive = ['IN_PLAY','PAUSED'].includes(m.status);

  // Fetch match detail
  const detail = await apiFetch(`/matches/${m.id}`);
  const matchData = detail?.match || m;
  let goals = matchData.goals ?? [];
  const referees = matchData.referees ?? [];
  const refName = referees.length > 0 ? referees[0].name : 'Unknown';
  const venue = matchData.venue || 'TBA';
  const matchday = matchData.matchday || '?';

  let goalsMessage = 'This detailed data is not provided by the free tier of the football API.';

  // HYBRID FETCH: If football-data.org doesn't give goals, fallback to API-Sports
  if (!goals.length && m.utcDate) {
    try {
      const date = m.utcDate.split('T')[0];
      const teamName = encodeURIComponent(home.name);
      
      const response = await fetch(`/api-sports/events?date=${date}&teamName=${teamName}`);
      if (response.ok) {
        const sportsData = await response.json();
        if (sportsData.events && sportsData.events.length > 0) {
          goals = sportsData.events;
        } else if (sportsData.message) {
          goalsMessage = sportsData.message;
        }
      }
    } catch (e) {
      console.warn('API-Sports fetch failed', e);
    }
  }

  const eventsHtml = goals.length ? goals.map(g => `
    <div class="event-item">
      <span class="event-minute">${g.minute}'</span>
      <span class="event-icon">⚽</span>
      <span class="event-player">${g.scorer?.name ?? 'Unknown'}</span>
      <span class="event-team">${g.team?.name ?? ''}</span>
    </div>`).join('') : `
    <div style="padding: 16px; background: rgba(124,58,237,0.05); border-radius: 8px; border: 1px dashed var(--border); text-align: center;">
      <p style="color:var(--text-secondary);font-size:.85rem;margin-bottom:6px">Goalscorer events are unavailable</p>
      <p style="color:var(--text-muted);font-size:.75rem">${goalsMessage}</p>
    </div>`;

  const dateDisplay = m.utcDate ? new Date(m.utcDate).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'}) : 'Date TBA';

  content.innerHTML = `
    <div class="modal-score-header">
      <div class="modal-teams">
        <div class="modal-team">${crest(home.crest,home.name,'')}<div class="modal-team-name">${home.shortName||home.name}</div></div>
        <div class="modal-score-display ${isLive?'score-live':''}">${scoreStr}</div>
        <div class="modal-team">${crest(away.crest,away.name,'')}<div class="modal-team-name">${away.shortName||away.name}</div></div>
      </div>
      <div class="modal-status-bar"><span class="live-dot" style="${isLive?'':'background:var(--text-muted);animation:none'}"></span>${statusLabel(m)}</div>
      <div style="margin-top: 12px; font-size: 0.8rem; color: var(--text-muted);">${dateDisplay}</div>
    </div>
    
    <div style="display: flex; justify-content: space-between; background: var(--bg-card); padding: 12px; border-radius: 8px; margin-bottom: 20px; border: 1px solid var(--border); font-size: 0.8rem;">
      <div><strong style="color:var(--text-secondary)">Matchday:</strong> ${matchday}</div>
      <div><strong style="color:var(--text-secondary)">Venue:</strong> ${venue}</div>
      <div><strong style="color:var(--text-secondary)">Ref:</strong> ${refName}</div>
    </div>

    <div class="modal-events"><h4>⚽ Match Events</h4>${eventsHtml}</div>

    <div class="modal-ai-section" id="modal-ai-section">
      <button class="ai-preview-btn" id="ai-preview-btn" onclick="loadMatchPreview()">
        <span class="ai-btn-icon">🤖</span> AI Tactical Analysis
        <span class="ai-btn-sub">Powered by Gemini</span>
      </button>
      <div class="ai-preview-result hidden" id="ai-preview-result"></div>
    </div>`;

  // Store match data on window for AI functions
  window._currentMatch = { home, away, m };
}

// ── STANDINGS ──────────────────────────────────────────────────────────────
async function loadStandings() {
  const loading = document.getElementById('table-loading');
  const table   = document.getElementById('league-table');
  const tbody   = document.getElementById('table-body');
  const legend  = document.querySelector('.table-legend');
  
  let groupsContainer = document.getElementById('world-cup-groups');
  if (!groupsContainer) {
    groupsContainer = document.createElement('div');
    groupsContainer.id = 'world-cup-groups';
    groupsContainer.className = 'world-cup-groups-grid hidden';
    const wrapper = document.getElementById('table-wrapper');
    if (wrapper) wrapper.appendChild(groupsContainer);
  }

  show(loading);
  hide(table);
  if (legend) hide(legend);
  hide(groupsContainer);

  const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/standings?season=${getSeason(CURRENT_LEAGUE_ID)}`);
  hide(loading);

  if (!data || data.error || !data.standings || data.standings.length === 0) {
    let errMsg = 'No standings data available.';
    if (data?.error) {
      if (data.error.includes('429')) {
        errMsg = 'Rate limit exceeded (10 requests/min). Please wait 60 seconds and try again.';
      } else if (data.error.includes('403') || data.error.includes('restricted')) {
        errMsg = 'This competition or season is restricted or unavailable on the free tier.';
      } else {
        errMsg = `API Error: ${data.error}`;
      }
    }
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--accent-red);padding:20px;font-weight:600">${errMsg}</td></tr>`;
    show(table);
    if (legend) show(legend);
    return;
  }

  // --- SPECIAL CASE: FIFA WORLD CUP (ID 2000) OR EUROPEAN CHAMPIONSHIP (ID 2018) ---
  if (CURRENT_LEAGUE_ID === 2000 || CURRENT_LEAGUE_ID === 2018) {
    show(groupsContainer);
    
    groupsContainer.innerHTML = data.standings.map(groupStage => {
      const groupName = groupStage.group ? groupStage.group.replace('_', ' ') : 'Group Stage';
      const rows = groupStage.table;

      return `
        <div class="wc-group-card">
          <div class="wc-group-header">${groupName}</div>
          <table class="wc-group-table">
            <thead>
              <tr>
                <th>Pos</th>
                <th>Team</th>
                <th>P</th>
                <th>W</th>
                <th>D</th>
                <th>L</th>
                <th>GD</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(r => `
                <tr class="wc-team-row-clickable" data-team-id="${r.team.id}" data-team-name="${r.team.name}" data-team-crest="${r.team.crest || ''}">
                  <td><span class="wc-pos-num">${r.position}</span></td>
                  <td class="wc-team-cell">
                    ${r.team.crest ? `<img class="wc-crest" src="${r.team.crest}" alt="${r.team.shortName || r.team.name}">` : ''}
                    <span class="wc-team-name">${r.team.shortName || r.team.name}</span>
                  </td>
                  <td>${r.playedGames}</td>
                  <td>${r.won}</td>
                  <td>${r.draw}</td>
                  <td>${r.lost}</td>
                  <td>${r.goalDifference > 0 ? '+' : ''}${r.goalDifference}</td>
                  <td><strong class="wc-pts">${r.points}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }).join('');

    // Attach click events to World Cup teams to instantly open their squad in the "Squads" tab!
    groupsContainer.querySelectorAll('.wc-team-row-clickable').forEach(row => {
      row.addEventListener('click', () => {
        const teamId = row.dataset.teamId;
        const teamName = row.dataset.teamName;
        const teamCrest = row.dataset.teamCrest;

        // 1. Switch Active Nav Link to Squads
        document.querySelectorAll('.nav-link').forEach(link => {
          link.classList.remove('active');
          if (link.dataset.section === 'squads') {
            link.classList.add('active');
          }
        });

        // 2. Hide all main content sections, show Squads section
        document.querySelectorAll('.content-section').forEach(sec => hide(sec));
        show(document.getElementById('squads'));

        // 3. Load the squad!
        loadSquad(teamId, teamName, teamCrest);

        // 4. Smooth scroll to the Squads section!
        document.getElementById('squads').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

  } else {
    // Standard Single League Table
    show(table);
    if (legend) show(legend);

    const rows = data.standings[0].table;
    state.standings = rows;

    tbody.innerHTML = rows.map((r, i) => {
      const posClass = i < 4 ? 'pos-cl' : i < 6 ? 'pos-el' : i >= 17 ? 'pos-rel' : 'pos-number';
      const form = (r.form || '').split(',').slice(-5).map(f => {
        if (!f) return '';
        const cls = f==='W'?'form-w':f==='D'?'form-d':'form-l';
        return `<span class="form-badge ${cls}">${f}</span>`;
      }).join('');
      return `<tr>
        <td><span class="${posClass}">${r.position}</span></td>
        <td><div class="team-row">${r.team.crest?`<img src="${r.team.crest}" alt="${r.team.shortName}" onerror="this.style.display='none'">`:''}${r.team.shortName||r.team.name}</div></td>
        <td>${r.playedGames}</td><td>${r.won}</td><td>${r.draw}</td><td>${r.lost}</td>
        <td>${r.goalDifference>0?'+':''}${r.goalDifference}</td>
        <td><strong class="pts-bold">${r.points}</strong></td>
        <td><div class="form-badges">${form}</div></td>
      </tr>`;
    }).join('');
  }
}

// ── PLAYER STATS ───────────────────────────────────────────────────────────
async function loadStats(type = 'scorers') {
  const loading = document.getElementById('stats-loading');
  const list    = document.getElementById('players-list');
  show(loading); hide(list); list.innerHTML = '';
  state.activeStat = type;

  const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/scorers?limit=20&season=${getSeason(CURRENT_LEAGUE_ID)}`);
  hide(loading);
  if (!data || data.error || !data.scorers) {
    let errMsg = 'No player statistics available.';
    if (data?.error) {
      if (data.error.includes('429')) {
        errMsg = 'Rate limit exceeded (10 requests/min). Please wait a moment.';
      } else if (data.error.includes('403') || data.error.includes('restricted')) {
        errMsg = 'Statistics are restricted or unavailable for this league/season on the free tier.';
      } else {
        errMsg = `API Error: ${data.error}`;
      }
    }
    list.innerHTML = `<p style="color:var(--accent-red);padding:20px;text-align:center;font-weight:600">${errMsg}</p>`;
    show(list);
    return;
  }
  const players = data.scorers;
  show(list);

  const getVal = (p) => {
    if (type === 'scorers') return { val: p.goals ?? 0, label: 'Goals' };
    if (type === 'assists') return { val: p.assists ?? 0, label: 'Assists' };
    if (type === 'yellows') return { val: p.yellowCards ?? 0, label: 'YC' };
    return { val: p.redCards ?? 0, label: 'RC' };
  };

  const sorted = [...players].sort((a,b) => getVal(b).val - getVal(a).val).slice(0,10);

  list.innerHTML = sorted.map((p, i) => {
    const {val, label} = getVal(p);
    return `<div class="player-row">
      <span class="player-rank ${i<3?'top3':''}">${i+1}</span>
      <div class="player-info">
        <div class="player-name">${p.player?.name ?? 'Unknown'}</div>
        <div class="player-team">${p.team?.shortName ?? ''}</div>
      </div>
      <span class="player-stat">${val} <small style="font-size:.65rem;opacity:.6">${label}</small></span>
    </div>`;
  }).join('');
}

// ── TEAM SQUADS ────────────────────────────────────────────────────────────
async function loadTeams() {
  const loading = document.getElementById('teams-loading');
  const grid    = document.getElementById('teams-grid');
  show(loading); hide(grid);

  const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/teams?season=${getSeason(CURRENT_LEAGUE_ID)}`);
  hide(loading);
  if (!data || data.error || !data.teams?.length) {
    let errMsg = 'No squad data available.';
    if (data?.error) {
      if (data.error.includes('429')) {
        errMsg = 'Rate limit exceeded (10 requests/min). Please wait a moment.';
      } else if (data.error.includes('403') || data.error.includes('restricted')) {
        errMsg = 'Squad data is restricted or unavailable on the free tier.';
      } else {
        errMsg = `API Error: ${data.error}`;
      }
    }
    grid.innerHTML = `<p style="color:var(--accent-red);padding:20px;text-align:center;font-weight:600">${errMsg}</p>`;
    show(grid);
    return;
  }
  const teams = data.teams;

  show(grid);
  grid.innerHTML = teams.map(t => `
    <div class="team-card" data-team-id="${t.id}" data-team-name="${t.name}" data-team-crest="${t.crest||''}">
      ${t.crest ? `<img src="${t.crest}" alt="${t.name}" onerror="this.style.display='none'">` : `<div class="team-crest-placeholder">${t.tla||'?'}</div>`}
      <div class="team-card-name">${t.shortName||t.name}</div>
    </div>`).join('');

  grid.querySelectorAll('.team-card').forEach(card => {
    card.addEventListener('click', () => loadSquad(card.dataset.teamId, card.dataset.teamName, card.dataset.teamCrest));
  });
}

// Helper to fuzzy match jersey numbers between APIs
function findJerseyNumber(playerName, apiSportsSquad) {
  if (!apiSportsSquad || !apiSportsSquad.length) return null;
  
  const normName = (name) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, '');
  const target = normName(playerName);
  
  // 1. Exact or normalized exact match
  let found = apiSportsSquad.find(p => normName(p.name) === target);
  if (found) return found.number;
  
  // 2. Includes match (e.g. "Kepa Arrizabalaga" includes "Kepa")
  found = apiSportsSquad.find(p => {
    const pNorm = normName(p.name);
    return pNorm.includes(target) || target.includes(pNorm);
  });
  if (found) return found.number;
  
  // 3. Last name match
  const getLastName = (name) => {
    const parts = name.trim().split(/\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : parts[0];
  };
  const targetLastName = normName(getLastName(playerName));
  if (targetLastName.length >= 3) {
    found = apiSportsSquad.find(p => normName(getLastName(p.name)) === targetLastName);
    if (found) return found.number;
  }
  
  return null;
}

async function loadSquad(teamId, teamName, teamCrest) {
  const teamsGrid   = document.getElementById('teams-grid');
  const squadDisplay = document.getElementById('squad-display');
  const squadGrid   = document.getElementById('squad-grid');
  const teamInfo    = document.getElementById('squad-team-info');
  hide(teamsGrid); show(squadDisplay);
  squadGrid.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading squad...</p></div>';
  teamInfo.innerHTML = `${teamCrest?`<img src="${teamCrest}" alt="${teamName}">`:''}  <h3>${teamName}</h3>
    <span class="squad-ai-hint">Click any player for AI Scout Report</span>`;

  const detail = await apiFetch(`/teams/${teamId}`);
  const squad = detail?.squad ?? [];

  if (!squad.length) {
    squadGrid.innerHTML = '<p style="color:var(--text-muted);padding:20px">Squad data unavailable</p>';
    return;
  }

  const byPos = { Goalkeeper:[], Defender:[], Midfielder:[], Forward:[] };
  squad.forEach(p => { (byPos[p.position] || byPos['Midfielder']).push(p); });

  squadGrid.innerHTML = Object.entries(byPos).flatMap(([pos, players]) =>
    players.map(p => `
      <div class="squad-player" data-player="${p.name}" data-team="${teamName}" data-pos="${pos}" onclick="scoutPlayer('${p.name.replace(/'/g,"\\'")  }','${teamName.replace(/'/g,"\\'")  }','${pos}')">
        <span class="squad-player-num" data-player="${p.name}">${p.shirtNumber ?? '#'}</span>
        <div class="squad-player-info">
          <div class="player-name">${p.name}</div>
          <div class="player-pos">${pos}</div>
        </div>
        <span class="squad-scout-icon">🔍</span>
      </div>`)
  ).join('');

  // Load jersey numbers from API-Sports in the background
  try {
    const res = await fetch(`/api-sports/squad?teamName=${encodeURIComponent(teamName)}`);
    if (res.ok) {
      const data = await res.json();
      const apiSquad = data?.squad;
      if (apiSquad && apiSquad.length > 0) {
        squadGrid.querySelectorAll('.squad-player-num').forEach(el => {
          const name = el.dataset.player;
          const num = findJerseyNumber(name, apiSquad);
          if (num !== null && num !== undefined) {
            el.textContent = num;
            el.classList.add('jersey-updated');
          }
        });
      }
    }
  } catch (e) {
    console.warn('API-Sports squad jersey load failed:', e);
  }
}

// ── INIT & EVENTS ──────────────────────────────────────────────────────────
// ── AI FEATURE 1: MATCH PREVIEW ───────────────────────────────────────────
async function loadMatchPreview() {
  const btn = document.getElementById('ai-preview-btn');
  const result = document.getElementById('ai-preview-result');
  if (!btn || !result) return;

  btn.innerHTML = '<span class="ai-btn-icon">⏳</span> Analysing... <span class="ai-btn-sub">Gemini is thinking</span>';
  btn.disabled = true;

  const { home, away, m } = window._currentMatch || {};
  if (!home || !away) return;

  // Get standings form data if available
  const homeStanding = state.standings.find(r => r.team.name === home.name || r.team.shortName === home.shortName);
  const awayStanding = state.standings.find(r => r.team.name === away.name || r.team.shortName === away.shortName);
  const score = m.score?.fullTime ?? m.score?.halfTime;

  try {
    const res = await fetch('/api/gemini/match-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homeTeam: home.name,
        awayTeam: away.name,
        homeForm: homeStanding?.form,
        awayForm: awayStanding?.form,
        homePos: homeStanding?.position,
        awayPos: awayStanding?.position,
        competition: document.getElementById('league-selector')?.selectedOptions[0]?.text,
        score: score,
        status: m.status
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);

    result.innerHTML = `
      <div class="ai-preview-card">
        <div class="ai-preview-header">
          <span class="ai-gemini-badge">✨ Gemini AI</span>
          <span class="ai-style-tag">${data.style || ''}</span>
        </div>
        <p class="ai-preview-text">${data.preview}</p>
        <div class="ai-key-battle">
          <span class="ai-battle-label">⚔️ Key Battle</span>
          <span>${data.keyBattle}</span>
        </div>
        <div class="ai-odds">
          <div class="ai-odds-bar">
            <div class="ai-odds-home" style="width:${data.homeWinPct}%">${home.shortName || home.name} ${data.homeWinPct}%</div>
            <div class="ai-odds-draw" style="width:${data.drawPct}%">Draw ${data.drawPct}%</div>
            <div class="ai-odds-away" style="width:${data.awayWinPct}%">${data.awayWinPct}% ${away.shortName || away.name}</div>
          </div>
        </div>
        <div class="ai-prediction">
          <span class="ai-pred-icon">🔮</span>
          <span>${data.prediction}</span>
        </div>
      </div>`;
    btn.style.display = 'none';
    result.classList.remove('hidden');
  } catch (err) {
    btn.innerHTML = '<span class="ai-btn-icon">❌</span> Analysis failed — check GEMINI_API_KEY <span class="ai-btn-sub">' + err.message + '</span>';
    btn.disabled = false;
  }
}

// ── AI FEATURE 2: PLAYER SCOUT CARD ───────────────────────────────────────
async function scoutPlayer(playerName, teamName, position) {
  const overlay = document.getElementById('scout-overlay');
  const card    = document.getElementById('scout-card');
  if (!overlay || !card) return;

  overlay.classList.remove('hidden');
  card.innerHTML = `
    <div class="scout-loading">
      <div class="scout-spinner"></div>
      <p>Scouting <strong>${playerName}</strong>…</p>
      <small>Gemini AI is generating report</small>
    </div>`;

  try {
    const res = await fetch('/api/gemini/scout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerName, teamName, position })
    });
    const d = await res.json();
    if (d.error) throw new Error(d.error);

    const statBar = (label, val) =>
      `<div class="scout-stat-row"><span class="scout-stat-label">${label}</span><div class="scout-stat-bar"><div class="scout-stat-fill" style="width:${val}%"></div></div><span class="scout-stat-val">${val}</span></div>`;

    card.innerHTML = `
      <button class="scout-close" onclick="document.getElementById('scout-overlay').classList.add('hidden')">✕</button>
      <div class="scout-top">
        <div class="scout-avatar">${playerName.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()}</div>
        <div class="scout-bio">
          <h3 class="scout-name">${playerName}</h3>
          <div class="scout-meta">${teamName} · ${position}</div>
          <div class="scout-archetype">${d.archetype}</div>
        </div>
        <div class="scout-rating">${d.rating}<small>OVR</small></div>
      </div>
      <p class="scout-summary">${d.summary}</p>
      <div class="scout-lists">
        <div class="scout-strengths">
          <div class="scout-list-title">✅ Strengths</div>
          ${d.strengths.map(s=>`<div class="scout-tag strength-tag">${s}</div>`).join('')}
        </div>
        <div class="scout-weaknesses">
          <div class="scout-list-title">⚠️ Weaknesses</div>
          ${d.weaknesses.map(w=>`<div class="scout-tag weakness-tag">${w}</div>`).join('')}
        </div>
      </div>
      <div class="scout-stats">
        ${statBar('PAC',d.pace)}${statBar('SHO',d.shooting)}${statBar('PAS',d.passing)}
        ${statBar('DRI',d.dribbling)}${statBar('DEF',d.defending)}${statBar('PHY',d.physical)}
      </div>
      <div class="scout-legend">
        <span class="scout-legend-icon">⭐</span>
        <span>Compared to <strong>${d.legend}</strong> — ${d.legendReason}</span>
      </div>
      <div class="scout-potential">Potential: <span class="scout-pot-val">${d.potential}</span></div>`;
  } catch (err) {
    card.innerHTML = `<button class="scout-close" onclick="document.getElementById('scout-overlay').classList.add('hidden')">✕</button><p style="color:var(--accent-red);padding:24px;text-align:center">Scout report failed: ${err.message}</p>`;
  }
}

// ── AI FEATURE 3: FOOTYCHAT ────────────────────────────────────────────────
function initFootyChat() {
  const bubble   = document.getElementById('footychat-bubble');
  const panel    = document.getElementById('footychat-panel');
  const closeBtn = document.getElementById('footychat-close');
  const input    = document.getElementById('footychat-input');
  const sendBtn  = document.getElementById('footychat-send');
  const messages = document.getElementById('footychat-messages');
  if (!bubble) return;

  bubble.addEventListener('click', () => {
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) input.focus();
  });
  closeBtn.addEventListener('click', () => panel.classList.add('hidden'));

  async function sendMessage() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    sendBtn.disabled = true;

    messages.innerHTML += `<div class="chat-msg user-msg"><span>${text}</span></div>`;
    messages.innerHTML += `<div class="chat-msg bot-msg thinking" id="chat-thinking"><span class="chat-dots"><span></span><span></span><span></span></span></div>`;
    messages.scrollTop = messages.scrollHeight;

    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, standings: state.standings, currentLeague: document.getElementById('league-selector')?.selectedOptions[0]?.text })
      });
      const data = await res.json();
      document.getElementById('chat-thinking')?.remove();
      messages.innerHTML += `<div class="chat-msg bot-msg"><span>🤖 ${data.reply || data.error}</span></div>`;
    } catch (e) {
      document.getElementById('chat-thinking')?.remove();
      messages.innerHTML += `<div class="chat-msg bot-msg"><span>⚠️ Could not connect to Gemini.</span></div>`;
    }
    sendBtn.disabled = false;
    messages.scrollTop = messages.scrollHeight;
  }

  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') sendMessage(); });
}

document.addEventListener('DOMContentLoaded', () => {
  // Load all sections
  loadFixtures();
  loadStandings();
  loadStats('scorers');
  loadTeams();
  initFootyChat();

  // League selector
  const leagueSelector = document.getElementById('league-selector');
  if (leagueSelector) {
    leagueSelector.addEventListener('change', (e) => {
      CURRENT_LEAGUE_ID = parseInt(e.target.value, 10);
      state.allFixtures = []; // Clear fixtures cache for new league
      state.showAllFixtures = false; // Reset view
      
      
      // Update Title to match league
      const titleEl = document.querySelector('.table-section h2');
      if (titleEl) {
        titleEl.textContent = e.target.options[e.target.selectedIndex].text + ' Table';
      }

      // Re-load all data
      loadFixtures();
      loadStandings();
      loadStats('scorers');
      loadTeams();
      
      // Hide squad if visible
      hide(document.getElementById('squad-display'));
      show(document.getElementById('teams-grid'));
    });
  }

  // View More Fixtures
  const viewMoreBtn = document.getElementById('fixtures-view-more');
  if (viewMoreBtn) {
    viewMoreBtn.addEventListener('click', () => {
      state.showAllFixtures = !state.showAllFixtures;
      loadFixtures();
    });
  }

  // Stats tabs
  document.getElementById('stats-tabs').addEventListener('click', e => {
    const tab = e.target.closest('.stats-tab');
    if (!tab) return;
    document.querySelectorAll('.stats-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    loadStats(tab.dataset.stat);
  });

  // Modal close
  document.getElementById('modal-close').addEventListener('click', () => {
    hide(document.getElementById('match-modal-overlay'));
  });
  document.getElementById('match-modal-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) hide(e.currentTarget);
  });

  // Back to teams
  document.getElementById('back-to-teams').addEventListener('click', () => {
    hide(document.getElementById('squad-display'));
    show(document.getElementById('teams-grid'));
  });

  // Nav smooth scroll
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      const target = document.getElementById(link.dataset.section);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Help button
  document.getElementById('help-btn').addEventListener('click', () => {
    alert('FOOTZY - Premier League Live Tracker\n\nTo enable live data:\n1. Visit football-data.org\n2. Sign up for a free API key\n3. Replace YOUR_API_KEY at the top of app.js\n\nFree tier includes: Fixtures, Standings, Top Scorers & Team Squads.');
  });

  // Auto-refresh live data every 60 seconds
  setInterval(async () => {
    const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/matches?season=${SEASON}`);
    if (data?.matches) {
      state.allFixtures = data.matches;
      loadFixtures();
    }
  }, 60000);
});
