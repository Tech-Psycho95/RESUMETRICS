/** Bottom of the left rail: one bar split in half. Each half opens its tool: the cover letter, or the GitHub evidence check. */
export function RailDocks({ letter, evidence }) {
  const letterStatus = letter.included ? 'On your resume' : letter.started ? 'Draft saved' : 'Write one'
  return <div className="rail-docks" role="group" aria-label="Cover letter and GitHub evidence">
    <button type="button" className="rail-dock" onClick={letter.onOpen}>
      <svg className="rail-dock-icon is-line" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="5" width="14" height="10" rx="1.6" /><path d="m3.6 6 6.4 4.6L16.4 6" /></svg>
      <span><b>Cover letter</b><small>{letterStatus}</small></span>
    </button>
    <span className="rail-docks-divider" aria-hidden="true" />
    <button type="button" className="rail-dock" onClick={evidence.onOpen} disabled={!evidence.canOpen} title={evidence.canOpen ? undefined : 'Add something to your resume first'}>
      <svg className="rail-dock-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg>
      <span><b>GitHub evidence</b><small>{evidence.connected ? 'Connected' : 'Not connected'}</small></span>
    </button>
  </div>
}

/** Left container: NIMBUS, with the cover letter and GitHub evidence bar at the bottom. Job tailoring lives under Career tools in the sidebar. */
export default function AiRail({ nimbus, docks }) {
  return <div className="ai-rail">
    <div className="ai-rail-body">
      <div className="ai-rail-panel is-nimbus" role="region" aria-label="NIMBUS">{nimbus}</div>
    </div>
    {docks}
  </div>
}
