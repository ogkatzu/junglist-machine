import type { ReactNode } from 'react'

/** The machine's casing: gradient panel with a screw in each corner. */
export function Chassis({ children }: { children: ReactNode }) {
  return (
    <div className="chassis">
      <i className="screw" style={{ left: 6, top: 6 }} aria-hidden="true" />
      <i className="screw" style={{ right: 6, top: 6, ['--r' as string]: '-50deg' }} aria-hidden="true" />
      <i className="screw" style={{ left: 6, bottom: 6, ['--r' as string]: '80deg' }} aria-hidden="true" />
      <i className="screw" style={{ right: 6, bottom: 6, ['--r' as string]: '10deg' }} aria-hidden="true" />
      {children}
    </div>
  )
}
