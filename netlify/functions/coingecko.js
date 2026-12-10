// Netlify serverless proxy for CoinGecko.
// The API key lives ONLY in the Netlify environment (COINGECKO_API_KEY) and is
// never sent to the browser. When the key is not set, this returns 503 and the
// frontend falls back to the public CoinGecko API.
exports.handler = async function (event) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return { statusCode: 503, body: JSON.stringify({ error: 'No API key configured on the server.' }) };
  }

  const path = event.queryStringParameters && event.queryStringParameters.path;
  if (!path || !path.startsWith('/')) {
    return { statusCode: 400, body: JSON.stringify({ error: 'Missing or invalid path.' }) };
  }

  const url = 'https://pro-api.coingecko.com/api/v3' + path;
  const res = await fetch(url, { headers: { 'x-cg-pro-api-key': key, Accept: 'application/json' } });
  const body = await res.text();
  return {
    statusCode: res.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body
  };
};
