const express = require('express');
const path = require('path');
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const PORT = process.env.PORT || 3001;
const API_KEY = process.env.FOOTBALL_API_KEY || '';
const API_BASE = 'https://api.football-data.org/v4';

app.use(express.json());
app.use(express.static(path.join(__dirname)));

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  next();
});

// ── GEMINI AI ROUTES ────────────────────────────────────────────────────────

function getGeminiModel() {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
  return genAI.getGenerativeModel({ model: 'gemini-flash-latest' });
}

// 1. AI Tactical Match Preview & Prediction
app.post('/api/gemini/match-preview', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) return res.status(401).json({ error: 'GEMINI_API_KEY not configured' });

  const { homeTeam, awayTeam, homeForm, awayForm, homePos, awayPos, competition, score, status } = req.body;
  if (!homeTeam || !awayTeam) return res.status(400).json({ error: 'Missing team data' });

  const isLive  = ['IN_PLAY','PAUSED','HALFTIME'].includes(status);
  const isDone  = status === 'FINISHED';
  const scoreStr = score ? `${score.home} - ${score.away}` : null;

  const prompt = `You are a world-class football analyst and tactical expert. Provide a concise tactical analysis for this ${competition || 'football'} match.

Match: ${homeTeam} vs ${awayTeam}
${homePos ? `${homeTeam} league position: ${homePos}` : ''}
${awayPos ? `${awayTeam} league position: ${awayPos}` : ''}
${homeForm ? `${homeTeam} recent form (last 5): ${homeForm}` : ''}
${awayForm ? `${awayTeam} recent form (last 5): ${awayForm}` : ''}
${isLive && scoreStr ? `Current score: ${scoreStr} (LIVE)` : ''}
${isDone && scoreStr ? `Final score: ${scoreStr}` : ''}

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{
  "preview": "2-3 sentence tactical preview or match analysis",
  "keyBattle": "One sentence describing the key player or positional battle",
  "prediction": "${isDone ? '"This was a [result] for [winner/both teams]. [Brief final analysis]"' : '"Predicted score X-X. [Brief reasoning in 1 sentence]"'}",
  "homeWinPct": ${isDone ? (score && score.home > score.away ? '65' : score && score.home < score.away ? '20' : '40') : '45'},
  "drawPct": ${isDone ? (score && score.home === score.away ? '100' : '15') : '25'},
  "awayWinPct": ${isDone ? (score && score.away > score.home ? '65' : score && score.away < score.home ? '20' : '40') : '30'},
  "style": "One tactical descriptor for each team, e.g. 'High Press vs Deep Block'"
}`;

  try {
    const model = getGeminiModel();
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim().replace(/```json|```/g, '').trim();
    const json = JSON.parse(text);
    res.json(json);
  } catch (err) {
    console.error('Gemini match-preview error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 2. AI Player Scouting Report
app.post('/api/gemini/scout', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) return res.status(401).json({ error: 'GEMINI_API_KEY not configured' });

  const { playerName, teamName, position } = req.body;
  if (!playerName) return res.status(400).json({ error: 'Missing playerName' });

  const prompt = `You are an elite football scout with 20 years experience. Create a concise, insightful scouting report for this player.

Player: ${playerName}
Team: ${teamName || 'Unknown'}
Position: ${position || 'Unknown'}

Respond ONLY with valid JSON in this exact format (no markdown, no extra text):
{
  "archetype": "2-3 word playstyle label e.g. 'Box-to-Box Dynamo' or 'Clinical Poacher'",
  "summary": "2 sentences about their career and impact at ${teamName || 'their club'}",
  "strengths": ["strength 1 (max 4 words)", "strength 2 (max 4 words)", "strength 3 (max 4 words)"],
  "weaknesses": ["weakness 1 (max 4 words)", "weakness 2 (max 4 words)"],
  "marketValue": "Estimated Transfermarkt value (e.g. '€45.00m' or '£38m')",
  "transferHistory": "Recent notable transfer (e.g. 'Joined from Ajax in 2022 for €57m' or 'Academy graduate')",
  "legend": "Name of a legendary player they are compared to",
  "legendReason": "One sentence explaining why",
  "rating": 82,
  "pace": 78,
  "shooting": 80,
  "passing": 75,
  "dribbling": 77,
  "defending": 65,
  "physical": 72,
  "potential": 88
}

Note: All numeric values should be between 50-99 and realistic for this player's actual ability level.`;

  try {
    const model = getGeminiModel();
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim().replace(/```json|```/g, '').trim();
    const json = JSON.parse(text);
    res.json(json);
  } catch (err) {
    console.error('Gemini scout error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// 3. FootyChat — Conversational Football AI
app.post('/api/gemini/chat', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) return res.status(401).json({ error: 'GEMINI_API_KEY not configured' });

  const { message, standings, currentLeague } = req.body;
  if (!message) return res.status(400).json({ error: 'Missing message' });

  const standingsContext = standings && standings.length
    ? `\nCurrent ${currentLeague || 'league'} standings (top ${Math.min(standings.length, 8)}):\n` +
      standings.slice(0, 8).map(r => `${r.position}. ${r.team?.shortName || r.team?.name} — ${r.points}pts (${r.won}W ${r.draw}D ${r.lost}L)`).join('\n')
    : '';

  const prompt = `You are FootyChat, an enthusiastic, witty, and knowledgeable football companion inside the FOOTZY app. You love football deeply and have encyclopedic knowledge of world football history, tactics, players, and clubs.
${standingsContext}

Today's date: ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}

User message: "${message}"

Reply in 2-4 sentences maximum. Be engaging, opinionated, and use football language naturally. Never be robotic. Use emojis sparingly (max 1-2). If asked about current standings and you have the data above, reference it accurately.`;

  try {
    const model = getGeminiModel();
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    res.json({ reply: text });
  } catch (err) {
    console.error('Gemini chat error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── API-SPORTS ROUTES ────────────────────────────────────────────────────────

app.get('/api-sports/events', async (req, res) => {
  const API_SPORTS_KEY = process.env.API_SPORTS_KEY;
  if (!API_SPORTS_KEY) return res.status(401).json({ error: 'API_SPORTS_KEY not configured' });

  const { date, teamName } = req.query;
  if (!date || !teamName) return res.status(400).json({ error: 'Missing parameters' });

  try {
    const response = await fetch(`https://v3.football.api-sports.io/fixtures?date=${date}`, {
      headers: { 'x-apisports-key': API_SPORTS_KEY }
    });
    const data = await response.json();
    if (data.errors && Object.keys(data.errors).length > 0) {
      return res.json({ events: [], message: Object.values(data.errors)[0] });
    }
    if (!data.response || data.response.length === 0) return res.json({ events: [], message: 'No match found for this date.' });

    const searchName = teamName.toLowerCase().replace(/fc|cf|utd|united|city/g, '').trim();
    const match = data.response.find(f => {
      const home = f.teams.home.name.toLowerCase();
      const away = f.teams.away.name.toLowerCase();
      if (searchName.length < 3) return home === searchName || away === searchName;
      return home.includes(searchName) || away.includes(searchName) || searchName.includes(home) || searchName.includes(away);
    });

    if (!match || !match.events) return res.json({ events: [] });

    const goals = match.events
      .filter(e => e.type === 'Goal' && e.detail !== 'Missed Penalty')
      .map(g => ({
        minute: g.time.elapsed + (g.time.extra ? `+${g.time.extra}` : ''),
        scorer: { name: g.player.name },
        team: { name: g.team.name }
      }));

    res.json({ events: goals });
  } catch (err) {
    console.error('API-Sports Proxy error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api-sports/squad', async (req, res) => {
  const API_SPORTS_KEY = process.env.API_SPORTS_KEY;
  if (!API_SPORTS_KEY) return res.status(401).json({ error: 'API_SPORTS_KEY not configured' });

  const { teamName } = req.query;
  if (!teamName) return res.status(400).json({ error: 'Missing teamName parameter' });

  const TEAM_NAME_MAPPINGS = {
    "Brighton & Hove Albion FC": "Brighton", "Brighton & Hove Albion": "Brighton",
    "Wolverhampton Wanderers FC": "Wolves", "Wolverhampton Wanderers": "Wolves",
    "Tottenham Hotspur FC": "Tottenham", "West Ham United FC": "West Ham",
    "Leicester City FC": "Leicester", "Leeds United FC": "Leeds",
    "Crystal Palace FC": "Crystal Palace", "Nottingham Forest FC": "Nottingham Forest",
    "Bournemouth AFC": "Bournemouth", "AFC Bournemouth": "Bournemouth",
    "Chelsea FC": "Chelsea", "Arsenal FC": "Arsenal",
    "Manchester United FC": "Manchester United", "Manchester City FC": "Manchester City",
    "Liverpool FC": "Liverpool", "Aston Villa FC": "Aston Villa",
    "Everton FC": "Everton", "Fulham FC": "Fulham",
    "Newcastle United FC": "Newcastle", "Brentford FC": "Brentford",
    "Club Atlético de Madrid": "Atletico Madrid", "Atlético Madrid": "Atletico Madrid",
    "Real Sociedad de Fútbol": "Real Sociedad", "Athletic Club": "Athletic Club",
    "Real Club Celta de Vigo": "Celta Vigo", "Celta de Vigo": "Celta Vigo",
    "Real Club Deportivo Mallorca": "Mallorca", "RCD Mallorca": "Mallorca",
    "Rayo Vallecano de Madrid": "Rayo Vallecano", "Girona FC": "Girona",
    "Sevilla FC": "Sevilla", "Villarreal CF": "Villarreal",
    "Real Betis Balompié": "Real Betis", "Real Betis": "Real Betis",
    "Valencia CF": "Valencia", "Getafe CF": "Getafe", "CA Osasuna": "Osasuna",
    "Deportivo Alavés": "Alaves", "UD Las Palmas": "Las Palmas",
    "Granada CF": "Granada", "Cádiz CF": "Cadiz", "UD Almería": "Almeria"
  };

  try {
    let cleanName = TEAM_NAME_MAPPINGS[teamName] ||
                    TEAM_NAME_MAPPINGS[teamName.replace(/\s*fc\b/gi, '').trim()] ||
                    teamName;
    if (cleanName === teamName) {
      const regex = /\b(fc|cf|afc|sd|cd|club)\b\s*/gi;
      cleanName = teamName.replace(regex, '').trim();
    }
    if (cleanName.length < 3) cleanName = teamName;

    const searchUrl = `https://v3.football.api-sports.io/teams?search=${encodeURIComponent(cleanName)}`;
    const teamRes = await fetch(searchUrl, { headers: { 'x-apisports-key': API_SPORTS_KEY } });
    const teamData = await teamRes.json();

    if (teamData.errors && Object.keys(teamData.errors).length > 0) {
      return res.json({ squad: [], message: Object.values(teamData.errors)[0] });
    }
    if (!teamData.response || teamData.response.length === 0) {
      const fallbackRes = await fetch(`https://v3.football.api-sports.io/teams?search=${encodeURIComponent(teamName)}`, {
        headers: { 'x-apisports-key': API_SPORTS_KEY }
      });
      const fallbackData = await fallbackRes.json();
      if (fallbackData.response && fallbackData.response.length > 0) {
        teamData.response = fallbackData.response;
      } else {
        return res.json({ squad: [], message: 'No team found on API-Sports.' });
      }
    }

    const teamId = teamData.response[0].team.id;
    const squadRes = await fetch(`https://v3.football.api-sports.io/players/squads?team=${teamId}`, {
      headers: { 'x-apisports-key': API_SPORTS_KEY }
    });
    const squadData = await squadRes.json();

    if (squadData.errors && Object.keys(squadData.errors).length > 0) {
      return res.json({ squad: [], message: Object.values(squadData.errors)[0] });
    }
    if (!squadData.response || squadData.response.length === 0) {
      return res.json({ squad: [], message: 'No squad data found on API-Sports.' });
    }

    const players = squadData.response[0].players.map(p => ({ name: p.name, number: p.number }));
    res.json({ squad: players });
  } catch (err) {
    console.error('API-Sports Squad Proxy error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── FOOTBALL-DATA.ORG PROXY ──────────────────────────────────────────────────

app.get('/api/*', async (req, res) => {
  const apiPath = req.path.replace('/api', '');
  const query   = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const url     = `${API_BASE}${apiPath}${query}`;

  try {
    const response = await fetch(url, { headers: { 'X-Auth-Token': API_KEY } });
    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: text });
    }
    const data = await response.json();

    // --- MANUAL SQUAD OVERRIDES ---
    // Inject Ricardo Velho (Portugal ID: 765) if missing from API
    const velho = { id: 999991, name: "Ricardo Velho", position: "Goalkeeper", dateOfBirth: "1998-09-02", nationality: "Portugal" };
    
    if (apiPath === '/teams/765' && data.squad) {
      if (!data.squad.some(p => p.name.includes('Velho'))) data.squad.push(velho);
    } else if (apiPath.includes('/teams') && data.teams) {
      const portugal = data.teams.find(t => t.id === 765);
      if (portugal && portugal.squad && !portugal.squad.some(p => p.name.includes('Velho'))) {
        portugal.squad.push(velho);
      }
    }

    res.json(data);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n⚽ FOOTZY server running at http://localhost:${PORT}`);
  if (!API_KEY) {
    console.log('\n⚠️  No API key found! Add FOOTBALL_API_KEY to .env');
  } else {
    console.log('✅ Football API key loaded.');
  }
  if (!process.env.GEMINI_API_KEY) {
    console.log('⚠️  No GEMINI_API_KEY found! Add it to .env to enable AI features.');
  } else {
    console.log('🤖 Gemini AI features enabled!\n');
  }
});
