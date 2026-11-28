import { useState } from 'react'

/**
 * Top of the format panel: remove the selected element (or its whole entry or section) and add the parts it is
 * missing. With nothing selected it offers sections to put on the page. Options come from src/editor/resumeStructure.js.
 */
export default function StructurePanel({ structure, addable = [], notice, onAction, onUndo, onAddLink }) {
  const [confirming, setConfirming] = useState(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')
  const additions = structure?.additions ?? []
  const removals = structure?.removals ?? []
  const showAddable = !structure && addable.length > 0
  if (!notice && !structure && !showAddable) return null

  const run = action => { setConfirming(null); setLinkOpen(false); onAction(action) }
  const submitLink = event => {
    event.preventDefault()
    if (!link.trim()) return
    onAddLink(structure.linkTarget, link.trim())
    setLink('')
    setLinkOpen(false)
  }

  return <section className="fp-group fp-structure" aria-label="Add or remove">
    {notice && <p className="fp-notice" role="status"><span>{notice.text}</span><button type="button" className="btn btn-link" onClick={onUndo}>Undo</button></p>}

    {structure && <>
      <p className="fp-crumb" title={structure.crumb}>{structure.crumb}</p>
      {(additions.length > 0 || structure.linkTarget) && <div className="fp-add">
        {structure.additionsLabel && <h3>{structure.additionsLabel}</h3>}
        <div className="fp-chip-row">
          {additions.map(item => <button key={item.id} type="button" className="fp-chip" onClick={() => run(item.action)}><span aria-hidden="true">+</span>{item.label}</button>)}
          {structure.linkTarget && !linkOpen && <button type="button" className="fp-chip" onClick={() => setLinkOpen(true)}><span aria-hidden="true">+</span>Link</button>}
        </div>
        {linkOpen && <form className="fp-link-form" onSubmit={submitLink}>
          <input className="fp-input" type="text" inputMode="url" autoComplete="url" spellCheck={false} value={link} onChange={event => setLink(event.target.value)} placeholder="github.com/you/project" aria-label="Link address" autoFocus />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!link.trim()}>Add</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setLinkOpen(false); setLink('') }}>Cancel</button>
        </form>}
      </div>}
      {removals.length > 0 && <div className="fp-remove-list">
        {removals.map(item => confirming === item.id
          ? <div key={item.id} className="fp-confirm" role="alertdialog" aria-label={item.label}>
            <p>{item.confirm}</p>
            <div className="fp-row">
              <button type="button" className="btn btn-danger btn-sm" onClick={() => run(item.action)} autoFocus>Remove</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(null)}>Cancel</button>
            </div>
          </div>
          : <button key={item.id} type="button" className="fp-remove" onClick={() => item.confirm ? setConfirming(item.id) : run(item.action)}><span aria-hidden="true">×</span>{item.label}</button>)}
      </div>}
    </>}

    {showAddable && <div className="fp-add">
      <h3>Add a section</h3>
      <div className="fp-chip-row">{addable.map(item => <button key={item.id} type="button" className="fp-chip" onClick={() => run(item.action)}><span aria-hidden="true">+</span>{item.label}</button>)}</div>
    </div>}
  </section>
}
