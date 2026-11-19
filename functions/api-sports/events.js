const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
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
  const date = url.searchParams.get('date');
  const teamName = url.searchParams.get('teamName');

  if (!date || !teamName) {
    return new Response(JSON.stringify({ error: 'Missing parameters' }), { status: 400, headers: corsHeaders });
  }

  try {
    const response = await fetch(`https://v3.football.api-sports.io/fixtures?date=${date}`, {
      headers: { 'x-apisports-key': env.API_SPORTS_KEY },
    });
    const data = await response.json();

    if (data.errors && Object.keys(data.errors).length > 0) {
      return new Response(JSON.stringify({ events: [], message: Object.values(data.errors)[0] }), { headers: corsHeaders });
    }
    if (!data.response || data.response.length === 0) {
      return new Response(JSON.stringify({ events: [], message: 'No match found for this date.' }), { headers: corsHeaders });
    }

    const searchName = teamName.toLowerCase().replace(/fc|cf|utd|united|city/g, '').trim();
    const match = data.response.find(f => {
      const home = f.teams.home.name.toLowerCase();
      const away = f.teams.away.name.toLowerCase();
      if (searchName.length < 3) return home === searchName || away === searchName;
      return home.includes(searchName) || away.includes(searchName) || searchName.includes(home) || searchName.includes(away);
    });

    if (!match || !match.events) {
      return new Response(JSON.stringify({ events: [] }), { headers: corsHeaders });
    }

    const goals = match.events
      .filter(e => e.type === 'Goal' && e.detail !== 'Missed Penalty')
      .map(g => ({
        minute: g.time.elapsed + (g.time.extra ? `+${g.time.extra}` : ''),
        scorer: { name: g.player.name },
        team: { name: g.team.name },
      }));

    return new Response(JSON.stringify({ events: goals }), { headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
}
