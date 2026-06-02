// FOOTZY - Premier League Live Tracker
// Backend proxy handles the API key — see server.js and .env
const API_BASE = '/api';
let CURRENT_LEAGUE_ID = 2021; // Default: Premier League

function getSeason(leagueId) {
  if (leagueId === 2000) return 2026; // FIFA World Cup 2026
  if (leagueId === 2018) return 2024; // UEFA Euros 2024
  return 2025; // Default standard leagues
}

// ── EUROPEAN QUALIFICATION ZONES PER LEAGUE ──────────────────────────────
// Each league maps position index (0-based) to a CSS class
// Zones: pos-cl (UCL/blue), pos-el (UEL/orange), pos-conf (UECL/green), pos-rel (relegation/red)
const LEAGUE_ZONES = {
  2021: { // Premier League: Top 5 UCL, 6 UEL, 7 UECL, bottom 3 rel (20 teams)
    cl: [0,1,2,3,4], el: [5], conf: [6], rel: [17,18,19]
  },
  2014: { // La Liga: Top 5 UCL, 6 UEL, 7 UECL, bottom 3 rel (20 teams)
    cl: [0,1,2,3,4], el: [5], conf: [6], rel: [17,18,19]
  },
  2019: { // Serie A: Top 4 UCL, 5-6 UEL, 7 UECL, bottom 3 rel (20 teams)
    cl: [0,1,2,3], el: [4,5], conf: [6], rel: [17,18,19]
  },
  2002: { // Bundesliga: Top 4 UCL, 5-6 UEL, 7 UECL, bottom 2 rel (18 teams)
    cl: [0,1,2,3], el: [4,5], conf: [6], rel: [16,17]
  },
  2015: { // Ligue 1: Top 4 UCL, 5 UEL, 6 UECL, bottom 3 rel (18 teams)
    cl: [0,1,2,3], el: [4], conf: [5], rel: [15,16,17]
  },
  2003: { // Eredivisie: Top 2 UCL, 3 UEL, 4 UECL, bottom 2 rel (18 teams)
    cl: [0,1], el: [2], conf: [3], rel: [16,17]
  },
  2017: { // Primeira Liga: Top 2 UCL, 3-4 UEL, 5 UECL, bottom 2 rel (18 teams)
    cl: [0,1], el: [2,3], conf: [4], rel: [16,17]
  },
  2016: { // Championship: Top 2 Promoted auto, 3-6 Playoffs, bottom 3 rel (24 teams)
    cl: [0,1], el: [2,3,4,5], conf: [], rel: [21,22,23]
  },
  2013: { // Campeonato Brasileiro: Top 4 UCL (Libertadores), 5-8 UEL (Sudamericana), bottom 4 rel (20)
    cl: [0,1,2,3], el: [4,5,6,7], conf: [], rel: [16,17,18,19]
  },
};

// Default zone config for leagues without specific mapping
const DEFAULT_ZONE = {
  cl: [0,1,2,3], el: [4], conf: [5], rel: []
};

function getPosClass(index, leagueId) {
  const zone = LEAGUE_ZONES[leagueId] || DEFAULT_ZONE;
  if (zone.cl.includes(index)) return 'pos-cl';
  if (zone.el.includes(index)) return 'pos-el';
  if (zone.conf.includes(index)) return 'pos-conf';
  if (zone.rel.includes(index)) return 'pos-rel';
  return 'pos-number';
}

// Legend labels per league type
function getLegendItems(leagueId) {
  if (leagueId === 2016) {
    return [
      { cls: 'champions', label: 'Automatic Promotion' },
      { cls: 'europa', label: 'Playoff' },
      { cls: 'relegation', label: 'Relegation' },
    ];
  }
  if (leagueId === 2013) {
    return [
      { cls: 'champions', label: 'Copa Libertadores' },
      { cls: 'europa', label: 'Copa Sudamericana' },
      { cls: 'relegation', label: 'Relegation' },
    ];
  }
  const zone = LEAGUE_ZONES[leagueId] || DEFAULT_ZONE;
  const items = [];
  if (zone.cl.length) items.push({ cls: 'champions', label: 'Champions League' });
  if (zone.el.length) items.push({ cls: 'europa', label: 'Europa League' });
  if (zone.conf.length) items.push({ cls: 'conference', label: 'Conference League' });
  if (zone.rel.length) items.push({ cls: 'relegation', label: 'Relegation' });
  return items;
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
    const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/matches?season=${getSeason(CURRENT_LEAGUE_ID)}`);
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
        <span class="ai-btn-sub">Powered by Footzy AI</span>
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
    const isTournament = CURRENT_LEAGUE_ID === 2000;
    const tournamentName = isTournament ? '🌍 FIFA World Cup 2026' : '🏆 UEFA Euro 2024';

    const bannerImg = isTournament ? 'wc_banner.png' : null;
    groupsContainer.innerHTML = `
      <div class="wc-banner">
        ${bannerImg
          ? `<img class="wc-banner-img" src="${bannerImg}" alt="${tournamentName}">`
          : '<div class="wc-banner-bg"></div>'}
        <div class="wc-banner-content ${bannerImg ? 'wc-banner-over-img' : ''}">
          <div class="wc-banner-title">${tournamentName}</div>
          <div class="wc-banner-sub">Group Stage Standings · Click any team to view squad</div>
        </div>
      </div>
      <div class="wc-legend">
        <span class="wc-legend-item advance"><span class="wc-legend-dot advance"></span>Advance to Round of 16</span>
        <span class="wc-legend-item third"><span class="wc-legend-dot third"></span>Best 3rd Place</span>
      </div>
      <div class="wc-groups-inner" id="wc-groups-inner">
        <div class="loading-state"><div class="ball-loader ball-loader--lg"><div class="bl-spin"><svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="45" fill="#fff" stroke="#111" stroke-width="3"/><polygon points="50,30 33,42 40,63 60,63 67,42" fill="#111"/><line x1="50" y1="30" x2="50" y2="5" stroke="#111" stroke-width="2"/><line x1="33" y1="42" x2="10" y2="35" stroke="#111" stroke-width="2"/><line x1="40" y1="63" x2="25" y2="85" stroke="#111" stroke-width="2"/><line x1="60" y1="63" x2="75" y2="85" stroke="#111" stroke-width="2"/><line x1="67" y1="42" x2="90" y2="35" stroke="#111" stroke-width="2"/></svg></div><div class="bl-shadow"></div></div><p>Building group tables from live match data…</p></div>
      </div>
    `;

    const innerGrid = groupsContainer.querySelector('#wc-groups-inner');

    // ── Fetch GROUP_STAGE matches — these carry the `group` field ──────────
    const season = getSeason(CURRENT_LEAGUE_ID);
    const matchData = await apiFetch(
      `/competitions/${CURRENT_LEAGUE_ID}/matches?season=${season}&stage=GROUP_STAGE`
    );

    if (!matchData || matchData.error || !matchData.matches?.length) {
      innerGrid.innerHTML = `<p style="color:var(--accent-red);padding:20px;text-align:center;font-weight:600">
        Could not load match data: ${matchData?.error || 'No matches found.'}</p>`;
      return;
    }

    // ── Build group tables dynamically from match results ─────────────────
    const groups = {}; // { 'GROUP_A': { teams: {id: {...stats}}, order: [id,...] } }

    for (const match of matchData.matches) {
      const grp = match.group; // e.g. "GROUP_A"
      if (!grp) continue;

      if (!groups[grp]) groups[grp] = { teams: {} };

      const ensureTeam = (t) => {
        if (!groups[grp].teams[t.id]) {
          groups[grp].teams[t.id] = {
            id: t.id, name: t.name, shortName: t.shortName,
            crest: t.crest, tla: t.tla,
            played: 0, won: 0, draw: 0, lost: 0,
            gf: 0, ga: 0, pts: 0
          };
        }
        return groups[grp].teams[t.id];
      };

      const home = ensureTeam(match.homeTeam);
      const away = ensureTeam(match.awayTeam);

      const ft = match.score?.fullTime;
      if (ft?.home != null && ft?.away != null &&
          ['FINISHED', 'AWARDED'].includes(match.status)) {
        const hg = ft.home, ag = ft.away;
        home.played++; away.played++;
        home.gf += hg; home.ga += ag;
        away.gf += ag; away.ga += hg;
        if (hg > ag)      { home.won++; home.pts += 3; away.lost++; }
        else if (hg < ag) { away.won++; away.pts += 3; home.lost++; }
        else              { home.draw++; home.pts++; away.draw++; away.pts++; }
      }
    }

    // ── Sort groups alphabetically & teams by Pts → GD → GF ──────────────
    const sortedGroupKeys = Object.keys(groups).sort();

    innerGrid.innerHTML = sortedGroupKeys.map((grpKey, gIdx) => {
      const groupName = grpKey.replace(/_/g, ' '); // "GROUP A"
      const groupLetter = groupName.split(' ').pop(); // "A"

      const rows = Object.values(groups[grpKey].teams).sort((a, b) => {
        const ptsDiff = b.pts - a.pts;
        if (ptsDiff !== 0) return ptsDiff;
        const gdA = a.gf - a.ga, gdB = b.gf - b.ga;
        if (gdB !== gdA) return gdB - gdA;
        return b.gf - a.gf;
      });

      return `
        <div class="wc-group-card" style="--g-delay: ${gIdx * 60}ms">
          <div class="wc-group-header">
            <div class="wc-group-badge">${groupLetter}</div>
            <span>${groupName}</span>
            <div class="wc-group-trophy">🏅</div>
          </div>
          <table class="wc-group-table">
            <thead>
              <tr>
                <th>#</th><th>Team</th><th>P</th><th>W</th>
                <th>D</th><th>L</th><th>GD</th><th>Pts</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r, rowIdx) => {
                const rowCls = rowIdx < 2 ? 'wc-row-advance' : rowIdx === 2 ? 'wc-row-third' : 'wc-row-out';
                const posBadgeCls = rowIdx === 0 ? 'wc-pos-1' : rowIdx === 1 ? 'wc-pos-2' : rowIdx === 2 ? 'wc-pos-3' : 'wc-pos-other';
                const gd = (r.gf - r.ga);
                const gdStr = gd > 0 ? `+${gd}` : `${gd}`;
                return `
                <tr class="wc-team-row-clickable ${rowCls}"
                    data-team-id="${r.id}" data-team-name="${r.name}" data-team-crest="${r.crest || ''}"
                    style="--r-delay: ${rowIdx * 40 + gIdx * 60}ms">
                  <td><span class="wc-pos-badge ${posBadgeCls}">${rowIdx + 1}</span></td>
                  <td class="wc-team-cell">
                    ${r.crest
                      ? `<img class="wc-crest" src="${r.crest}" alt="${r.shortName || r.name}" onerror="this.style.display='none'">`
                      : `<div class="wc-crest-fallback">${(r.tla || r.shortName || r.name).substring(0,3)}</div>`}
                    <span class="wc-team-name">${r.shortName || r.name}</span>
                  </td>
                  <td class="wc-num">${r.played}</td>
                  <td class="wc-num">${r.won}</td>
                  <td class="wc-num">${r.draw}</td>
                  <td class="wc-num">${r.lost}</td>
                  <td class="wc-num wc-gd">${gdStr}</td>
                  <td><strong class="wc-pts">${r.pts}</strong></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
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
      const posClass = getPosClass(i, CURRENT_LEAGUE_ID);
      const form = (r.form || '').split(',').slice(-5).map(f => {
        if (!f) return '';
        const cls = f==='W'?'form-w':f==='D'?'form-d':'form-l';
        return `<span class="form-badge ${cls}">${f}</span>`;
      }).join('');

      // Add a zone separator line above each new zone
      const prevClass = i > 0 ? getPosClass(i - 1, CURRENT_LEAGUE_ID) : null;
      const zoneChanged = prevClass && prevClass !== posClass && posClass !== 'pos-number' && prevClass !== 'pos-number';
      const rowClass = zoneChanged ? 'zone-separator' : '';

      return `<tr class="${rowClass}">
        <td><span class="${posClass}">${r.position}</span></td>
        <td><div class="team-row">${r.team.crest?`<img src="${r.team.crest}" alt="${r.team.shortName}" onerror="this.style.display='none'">`:''}${r.team.shortName||r.team.name}</div></td>
        <td>${r.playedGames}</td><td>${r.won}</td><td>${r.draw}</td><td>${r.lost}</td>
        <td>${r.goalDifference>0?'+':''}${r.goalDifference}</td>
        <td><strong class="pts-bold">${r.points}</strong></td>
        <td><div class="form-badges">${form}</div></td>
      </tr>`;
    }).join('');

    // Update the legend dynamically
    if (legend) {
      const legendItems = getLegendItems(CURRENT_LEAGUE_ID);
      legend.innerHTML = legendItems.map(item =>
        `<span class="legend-item"><span class="legend-dot ${item.cls}"></span>${item.label}</span>`
      ).join('');
    }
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

// ── POSITION NORMALIZER ────────────────────────────────────────────────────
// football-data.org returns granular positions — map them to our 4 buckets
function normalizePosition(apiPos) {
  if (!apiPos) return 'Midfielder';
  const p = apiPos.toLowerCase();
  if (p === 'goalkeeper') return 'Goalkeeper';
  if (
    p.includes('back') || p.includes('centre-back') || p.includes('center-back') ||
    p === 'defence' || p === 'defender' || p === 'sweeper' ||
    p.includes('libero') || p === 'cb' || p === 'lb' || p === 'rb'
  ) return 'Defender';
  if (
    p.includes('forward') || p.includes('winger') || p.includes('striker') ||
    p === 'offence' || p === 'attack' || p === 'centre-forward' ||
    p === 'center-forward' || p === 'second striker' || p === 'cf' ||
    p === 'lw' || p === 'rw' || p === 'st' || p === 'ss' ||
    p.includes('attacking') && p.includes('wing')
  ) return 'Forward';
  // Everything else (central mid, defensive mid, attacking mid, etc.) → Midfielder
  return 'Midfielder';
}

async function loadSquad(teamId, teamName, teamCrest) {
  const teamsGrid   = document.getElementById('teams-grid');
  const squadDisplay = document.getElementById('squad-display');
  const squadGrid   = document.getElementById('squad-grid');
  const teamInfo    = document.getElementById('squad-team-info');
  hide(teamsGrid); show(squadDisplay);
  squadGrid.innerHTML = '<div class="loading-state"><div class="ball-loader ball-loader--lg"><div class="bl-spin"><svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="45" fill="#fff" stroke="#111" stroke-width="3"/><polygon points="50,30 33,42 40,63 60,63 67,42" fill="#111"/><line x1="50" y1="30" x2="50" y2="5" stroke="#111" stroke-width="2"/><line x1="33" y1="42" x2="10" y2="35" stroke="#111" stroke-width="2"/><line x1="40" y1="63" x2="25" y2="85" stroke="#111" stroke-width="2"/><line x1="60" y1="63" x2="75" y2="85" stroke="#111" stroke-width="2"/><line x1="67" y1="42" x2="90" y2="35" stroke="#111" stroke-width="2"/></svg></div><div class="bl-shadow"></div></div><p>Loading squad...</p></div>';
  teamInfo.innerHTML = `${teamCrest?`<img src="${teamCrest}" alt="${teamName}">`:''}  <h3>${teamName}</h3>
    <span class="squad-ai-hint">Click any player for AI Scout Report</span>`;

  const detail = await apiFetch(`/teams/${teamId}`);
  const squad = detail?.squad ?? [];

  if (!squad.length) {
    squadGrid.innerHTML = '<p style="color:var(--text-muted);padding:20px">Squad data unavailable</p>';
    return;
  }

  const byPos = { Goalkeeper:[], Defender:[], Midfielder:[], Forward:[] };
  squad.forEach(p => {
    const bucket = normalizePosition(p.position);
    let display = p.position || bucket;
    if (display.toLowerCase() === 'offence') display = 'Attack';
    byPos[bucket].push({ ...p, displayPos: display });
  });

  squadGrid.innerHTML = Object.entries(byPos).flatMap(([pos, players]) =>
    players.map(p => `
      <div class="squad-player" data-player="${p.name}" data-team="${teamName}" data-pos="${pos}" onclick="scoutPlayer('${p.name.replace(/'/g,"\\'")  }','${teamName.replace(/'/g,"\\'")  }','${pos}')">
        <span class="squad-player-num" data-player="${p.name}">${p.shirtNumber ?? '#'}</span>
        <div class="squad-player-info">
          <div class="player-name">${p.name}</div>
          <div class="player-pos">${p.displayPos || pos}</div>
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

  btn.innerHTML = '<span class="ai-btn-icon">⏳</span> Analysing... <span class="ai-btn-sub">AI is compiling report</span>';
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
          <span class="ai-gemini-badge">✨ AI Analyst</span>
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
      <div class="ball-loader ball-loader--lg">
        <div class="bl-spin">
          <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="45" fill="#fff" stroke="#111" stroke-width="3"/>
            <polygon points="50,30 33,42 40,63 60,63 67,42" fill="#111"/>
            <line x1="50" y1="30" x2="50" y2="5" stroke="#111" stroke-width="2"/>
            <line x1="33" y1="42" x2="10" y2="35" stroke="#111" stroke-width="2"/>
            <line x1="40" y1="63" x2="25" y2="85" stroke="#111" stroke-width="2"/>
            <line x1="60" y1="63" x2="75" y2="85" stroke="#111" stroke-width="2"/>
            <line x1="67" y1="42" x2="90" y2="35" stroke="#111" stroke-width="2"/>
          </svg>
        </div>
        <div class="bl-shadow"></div>
      </div>
      <p>Scouting <strong>${playerName}</strong>…</p>
      <small>Footzy AI is generating report</small>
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
      
      <div class="scout-market">
        <div class="scout-market-row">
          <span class="scout-market-label">Transfermarkt Value:</span>
          <span class="scout-market-val value">${d.marketValue || 'N/A'}</span>
        </div>
        <div class="scout-market-row">
          <span class="scout-market-label">Recent Transfer:</span>
          <span class="scout-market-val">${d.transferHistory || 'Unknown'}</span>
        </div>
      </div>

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
      messages.innerHTML += `<div class="chat-msg bot-msg"><span>⚠️ Could not connect to AI service.</span></div>`;
    }
    sendBtn.disabled = false;
    messages.scrollTop = messages.scrollHeight;
  }

  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') sendMessage(); });
}

function initIntro() {
  const overlay = document.getElementById('intro-overlay');
  const skipBtn = document.getElementById('intro-skip');
  const scene = document.querySelector('.intro-scene');
  const flash = document.querySelector('.intro-flash');
  
  if (!overlay) return;

  let introTimeout1, introTimeout2, introTimeout3, introTimeout4;

  const endIntro = () => {
    // Clear any pending timeouts in case user skips
    clearTimeout(introTimeout1);
    clearTimeout(introTimeout2);
    clearTimeout(introTimeout3);
    clearTimeout(introTimeout4);
    
    overlay.classList.add('fade-out');
    setTimeout(() => {
      overlay.style.display = 'none';
    }, 800);
  };

  // Skip button click handler
  skipBtn.addEventListener('click', endIntro);

  // Timeline:
  // 1. Zoom and kick strike at 1.5s
  introTimeout1 = setTimeout(() => {
    scene.classList.add('zoom-in');
  }, 1500);

  // 2. White flash impact at 2.4s
  introTimeout2 = setTimeout(() => {
    flash.classList.add('trigger');
  }, 2400);

  // 3. Start overlay fadeout at 2.55s
  introTimeout3 = setTimeout(() => {
    overlay.classList.add('fade-out');
  }, 2550);

  // 4. Fully hide overlay at 3.35s
  introTimeout4 = setTimeout(() => {
    overlay.style.display = 'none';
  }, 3350);
}

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Blue Lock Intro Overlay
  initIntro();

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

  // Auto-refresh live data every 60 seconds
  setInterval(async () => {
    const data = await apiFetch(`/competitions/${CURRENT_LEAGUE_ID}/matches?season=${getSeason(CURRENT_LEAGUE_ID)}`);
    if (data?.matches) {
      state.allFixtures = data.matches;
      loadFixtures();
    }
  }, 60000);
});
