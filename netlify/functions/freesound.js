exports.handler = async function (event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  const key = process.env.FREESOUND_API_KEY;
  if (!key) {
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({ error: 'FREESOUND_API_KEY not configured' })
    };
  }

  const q = ((event.queryStringParameters && event.queryStringParameters.q) || '').trim();
  if (!q || q.length > 100) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid query' }) };
  }

  try {
    const url =
      'https://freesound.org/apiv2/search/text/?query=' +
      encodeURIComponent(q) +
      '&fields=id,name,duration,tags,previews,license,username&page_size=20&token=' +
      encodeURIComponent(key);

    const res = await fetch(url);
    if (!res.ok) {
      return { statusCode: res.status, headers, body: JSON.stringify({ error: 'Freesound error ' + res.status }) };
    }
    const data = await res.json();
    return { statusCode: 200, headers, body: JSON.stringify(data) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Proxy fetch failed' }) };
  }
};
