// Runs on the Jhunt dashboard itself, and only there. It does two things: it leaves a mark the dashboard can see, so
// the dashboard knows the extension is in this browser, and it collects the pass the dashboard gives it, so the
// server knows a request from this extension is yours. A browser gives an extension a different address on every
// computer (Firefox always, Chrome when it comes from the store), so the pass is how the server tells it apart.
document.documentElement.dataset.jhuntExtension = chrome.runtime.getManifest().version
fetch('/api/extension/pair').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.token) chrome.runtime.sendMessage({ type: 'pair', token: d.token }) }).catch(() => {})
