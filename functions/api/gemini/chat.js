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

  const { message, standings, currentLeague } = body;
  if (!message) {
    return new Response(JSON.stringify({ error: 'Missing message' }), { status: 400, headers: corsHeaders });
  }

  const standingsContext = standings && standings.length
    ? `\nCurrent ${currentLeague || 'league'} standings (top ${Math.min(standings.length, 8)}):\n` +
      standings.slice(0, 8).map(r => `${r.position}. ${r.team?.shortName || r.team?.name} — ${r.points}pts (${r.won}W ${r.draw}D ${r.lost}L)`).join('\n')
    : '';

  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const prompt = `You are FootyChat, an enthusiastic, witty, and knowledgeable football companion inside the FOOTZY app. You love football deeply and have encyclopedic knowledge of world football history, tactics, players, and clubs.
${standingsContext}

Today's date: ${today}

User message: "${message}"

Reply in 2-4 sentences maximum. Be engaging, opinionated, and use football language naturally. Never be robotic. Use emojis sparingly (max 1-2). If asked about current standings and you have the data above, reference it accurately.`;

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
    const text = data.candidates[0].content.parts[0].text.trim();
    return new Response(JSON.stringify({ reply: text }), { headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
}
