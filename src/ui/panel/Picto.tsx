import type { SliceKind } from '../../model/breakInfo'

/** The drum pictograms, defined once per page and referenced by <Picto>. */
export function PictoDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="p-k" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" fill="currentColor" />
        </symbol>
        <symbol id="p-s" viewBox="0 0 24 24">
          <g stroke="currentColor" strokeWidth="3.4" strokeLinecap="square">
            <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" />
          </g>
        </symbol>
        <symbol id="p-h" viewBox="0 0 24 24">
          <path d="M9.5 2h5v7.5H22v5h-7.5V22h-5v-7.5H2v-5h7.5z" fill="currentColor" />
        </symbol>
        <symbol id="p-g" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="3.4" />
          <path d="M5 19L19 5" stroke="currentColor" strokeWidth="3.4" />
        </symbol>
        <symbol id="p-c" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        </symbol>
      </defs>
    </svg>
  )
}

export function Picto({ kind, size = 14 }: { kind: SliceKind; size?: number }) {
  return (
    <svg width={size} height={size} aria-hidden="true">
      <use href={`#p-${kind}`} />
    </svg>
  )
}
