const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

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
  "Granada CF": "Granada", "Cádiz CF": "Cadiz", "UD Almería": "Almeria",
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.API_SPORTS_KEY) {
    return new Response(JSON.stringify({ error: 'API_SPORTS_KEY not configured' }), { status: 401, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const teamName = url.searchParams.get('teamName');
  if (!teamName) {
    return new Response(JSON.stringify({ error: 'Missing teamName parameter' }), { status: 400, headers: corsHeaders });
  }

  try {
    let cleanName = TEAM_NAME_MAPPINGS[teamName] ||
                    TEAM_NAME_MAPPINGS[teamName.replace(/\s*fc\b/gi, '').trim()] ||
                    teamName;
    if (cleanName === teamName) {
      cleanName = teamName.replace(/\b(fc|cf|afc|sd|cd|club)\b\s*/gi, '').trim();
    }
    if (cleanName.length < 3) cleanName = teamName;

    const teamRes = await fetch(
      `https://v3.football.api-sports.io/teams?search=${encodeURIComponent(cleanName)}`,
      { headers: { 'x-apisports-key': env.API_SPORTS_KEY } }
    );
    let teamData = await teamRes.json();

    if (teamData.errors && Object.keys(teamData.errors).length > 0) {
      return new Response(JSON.stringify({ squad: [], message: Object.values(teamData.errors)[0] }), { headers: corsHeaders });
    }

    if (!teamData.response || teamData.response.length === 0) {
      const fallbackRes = await fetch(
        `https://v3.football.api-sports.io/teams?search=${encodeURIComponent(teamName)}`,
        { headers: { 'x-apisports-key': env.API_SPORTS_KEY } }
      );
      const fallbackData = await fallbackRes.json();
      if (fallbackData.response && fallbackData.response.length > 0) {
        teamData.response = fallbackData.response;
      } else {
        return new Response(JSON.stringify({ squad: [], message: 'No team found on API-Sports.' }), { headers: corsHeaders });
      }
    }

    const teamId = teamData.response[0].team.id;
    const squadRes = await fetch(
      `https://v3.football.api-sports.io/players/squads?team=${teamId}`,
      { headers: { 'x-apisports-key': env.API_SPORTS_KEY } }
    );
    const squadData = await squadRes.json();

    if (squadData.errors && Object.keys(squadData.errors).length > 0) {
      return new Response(JSON.stringify({ squad: [], message: Object.values(squadData.errors)[0] }), { headers: corsHeaders });
    }
    if (!squadData.response || squadData.response.length === 0) {
      return new Response(JSON.stringify({ squad: [], message: 'No squad data found on API-Sports.' }), { headers: corsHeaders });
    }

    const players = squadData.response[0].players.map(p => ({ name: p.name, number: p.number }));
    return new Response(JSON.stringify({ squad: players }), { headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
}
