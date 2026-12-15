if (location.origin === 'http://127.0.0.1:4174' && window === top) {
  window.addEventListener('message', async (e) => {
    if (
      e.source !== window ||
      e.origin !== location.origin ||
      e.data?.app !== 'ipsa-request' ||
      !['status', 'enable', 'pause', 'sync'].includes(e.data.cmd)
    )
      return
    try {
      const result = await chrome.runtime.sendMessage({ cmd: e.data.cmd, since: e.data.since })
      if (result) window.postMessage({ app: 'ipsa-result', ...result }, location.origin)
    } catch {}
  })
}
