const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env.GEMINI_API_KEY) {
    return new Response(JSON.stringify({ error: 'GEMINI_API_KEY not configured' }), { status: 401, headers: corsHeaders });
  }

  let body;
  try { body = await request.json(); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: corsHeaders });
  }

  const { homeTeam, awayTeam, homeForm, awayForm, homePos, awayPos, competition, score, status } = body;
  if (!homeTeam || !awayTeam) {
    return new Response(JSON.stringify({ error: 'Missing team data' }), { status: 400, headers: corsHeaders });
  }

  const isLive = ['IN_PLAY', 'PAUSED', 'HALFTIME'].includes(status);
  const isDone = status === 'FINISHED';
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
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    const data = await geminiRes.json();
    const text = data.candidates[0].content.parts[0].text.trim().replace(/```json|```/g, '').trim();
    const json = JSON.parse(text);
    return new Response(JSON.stringify(json), { headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
}
