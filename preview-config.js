// Isolated preview, no production URL, no credentials. API must confirm test mode.
// An isolated reverse proxy may serve /api/v1/public on the same origin.
window.AFFLUENT_PREVIEW = Object.freeze({apiBase:'/api/v1/public', mode:'isolated-preview'});
