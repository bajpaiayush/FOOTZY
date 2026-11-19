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

  const { playerName, teamName, position } = body;
  if (!playerName) {
    return new Response(JSON.stringify({ error: 'Missing playerName' }), { status: 400, headers: corsHeaders });
  }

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
