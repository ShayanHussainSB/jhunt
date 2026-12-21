// Runs on the Jhunt dashboard itself, and only there. It does two things: it leaves a mark the dashboard can see, so
// the dashboard knows the extension is in this browser, and it collects the pass the dashboard gives it, so the
// server knows a request from this extension is yours. A browser gives an extension a different address on every
// computer (Firefox always, Chrome when it comes from the store), so the pass is how the server tells it apart.
(() => {
  // A reloaded extension leaves this script's old copy on the page, cut off. The old copy is let go here, so this one
  // answers the Reload button and keeps checking; otherwise the button would do nothing until the page is reloaded.
  const prev = window.__jhuntDash
  if (prev && typeof prev.alive === 'function' && prev.alive()) return
  try { prev?.stop?.() } catch {}
  const rt = chrome.runtime
  const alive = () => { try { return !!rt.id } catch { return false } }
  const send = (m, cb) => { if (!alive()) return stop(); try { rt.sendMessage(m, (r) => { if (rt.lastError) return; cb?.(r) }) } catch { stop() } }

  document.documentElement.dataset.jhuntExtension = rt.getManifest().version
  fetch('/api/extension/pair').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.token) send({ type: 'pair', token: d.token }) }).catch(() => {})

  // Is a newer extension on this computer than the one running? The dashboard is told with a mark, and shows a bar; its
  // button asks for the reload here. The extension reloads from its own folder, and this page reloads after it.
  function fresh() {
    send({ type: 'fresh' }, (r) => {
      if (!r) return
      document.documentElement.dataset.jhuntExtensionStale = r.manual ? 'manual' : r.stale ? 'yes' : ''
      window.dispatchEvent(new Event('jhunt-extension-state'))
    })
  }
  const onUpdate = () => send({ type: 'reload' }, () => setTimeout(() => location.reload(), 900))
  const timer = setInterval(() => (alive() ? fresh() : stop()), 30000)
  function stop() { clearInterval(timer); window.removeEventListener('jhunt-extension-update', onUpdate); if (window.__jhuntDash === me) delete window.__jhuntDash }
  const me = { alive, stop }
  window.__jhuntDash = me
  window.addEventListener('jhunt-extension-update', onUpdate)
  setTimeout(fresh, 1500)
})()
