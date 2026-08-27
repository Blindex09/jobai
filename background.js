chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'RESOLVE_LINKEDIN_REDIRECT') {
    if (!request.url) {
      sendResponse({ error: 'URL obrigatório para resolver redirecionamento.' });
      return true;
    }

    fetch(request.url, {
      method: 'HEAD',
      redirect: 'follow'
    })
      .then((response) => {
        sendResponse({ finalUrl: response.url, status: response.status, ok: response.ok });
      })
      .catch((error) => {
        console.error('Background redirect resolve error:', error);
        sendResponse({ error: error.message || 'Falha ao resolver redirecionamento.' });
      });

    return true;
  }

  return false;
});
