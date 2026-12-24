import app from '../../server/app.js';

// The server code reads the request itself: webhooks and photo uploads need the untouched body
export const config = { api: { bodyParser: false, externalResolver: true } };

export default function handler(req, res) {
  return new Promise((resolve) => {
    res.once('close', resolve);
    app(req, res);
  });
}
