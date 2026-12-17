import { promptInstall, useInstall } from '../lib/install'

/** "Put Forkcast on your home screen", with the right steps for this phone. */
export function InstallCard() {
  const state = useInstall()
  if (state === 'installed') return null
  return (
    <div className="card install-card">
      <img src="/icons/icon-192.png" alt="" width={48} height={48} />
      <div>
        <strong>Install Forkcast on this phone</strong>
        {state === 'prompt' && <p className="fine">Opens like an app from your home screen and works in the shop without signal.</p>}
        {state === 'ios' && (
          <p className="fine">
            In Safari, tap <b>Share</b> <span aria-hidden>⬆️</span> then <b>Add to Home Screen</b>.
          </p>
        )}
        {state === 'manual' && <p className="fine">Use your browser's menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>}
        {state === 'prompt' && (
          <button className="btn btn-primary" onClick={promptInstall}>
            Install
          </button>
        )}
      </div>
    </div>
  )
}
