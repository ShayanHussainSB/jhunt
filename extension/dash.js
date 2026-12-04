// Runs on the Jhunt dashboard itself, and only there. It does two things: it leaves a mark the dashboard can see, so
// the dashboard knows the extension is in this browser, and it collects the pass the dashboard gives it, so the
// server knows a request from this extension is yours. A browser gives an extension a different address on every
// computer (Firefox always, Chrome when it comes from the store), so the pass is how the server tells it apart.
document.documentElement.dataset.jhuntExtension = chrome.runtime.getManifest().version
fetch('/api/extension/pair').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.token) chrome.runtime.sendMessage({ type: 'pair', token: d.token }) }).catch(() => {})

// Is a newer extension on this computer than the one running? The dashboard is told with a mark, and shows a bar; its
// button asks for the reload here. The extension reloads from its own folder, and this page reloads after it.
function fresh() {
  chrome.runtime.sendMessage({ type: 'fresh' }, (r) => {
    if (chrome.runtime.lastError || !r) return
    document.documentElement.dataset.jhuntExtensionStale = r.manual ? 'manual' : r.stale ? 'yes' : ''
    window.dispatchEvent(new Event('jhunt-extension-state'))
  })
}
if (!window.__jhuntDash) {
  window.__jhuntDash = true
  window.addEventListener('jhunt-extension-update', () => chrome.runtime.sendMessage({ type: 'reload' }, () => setTimeout(() => location.reload(), 900)))
  setInterval(fresh, 30000)
}
setTimeout(fresh, 1500)
