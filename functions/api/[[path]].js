const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const API_BASE = 'https://api.football-data.org/v4';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function onRequestGet(context) {
  const { request, env, params } = context;

  const apiPath = '/' + (params.path ? (Array.isArray(params.path) ? params.path.join('/') : params.path) : '');
  const url = new URL(request.url);
  const query = url.search;
  const targetUrl = `${API_BASE}${apiPath}${query}`;

  try {
    const response = await fetch(targetUrl, {
      headers: { 'X-Auth-Token': env.FOOTBALL_API_KEY || '' },
    });

    if (!response.ok) {
      const text = await response.text();
      return new Response(JSON.stringify({ error: text }), {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const data = await response.json();

    // ── MANUAL SQUAD OVERRIDES ──────────────────────────────────────────────
    const velho = {
      id: 999991, name: 'Ricardo Velho', position: 'Goalkeeper',
      dateOfBirth: '1998-09-02', nationality: 'Portugal',
    };

    if (apiPath === '/teams/765' && data.squad) {
      if (!data.squad.some(p => p.name.includes('Velho'))) data.squad.push(velho);
    } else if (apiPath.includes('/teams') && data.teams) {
      const portugal = data.teams.find(t => t.id === 765);
      if (portugal && portugal.squad && !portugal.squad.some(p => p.name.includes('Velho'))) {
        portugal.squad.push(velho);
      }
    }

    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}
