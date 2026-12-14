import type { ReactNode } from 'react'

/** The machine's casing: gradient panel with a screw in each corner. */
export function Chassis({ children }: { children: ReactNode }) {
  return (
    <div className="chassis">
      <i className="screw" style={{ left: 8, top: 8 }} aria-hidden="true" />
      <i className="screw" style={{ right: 8, top: 8, ['--r' as string]: '-50deg' }} aria-hidden="true" />
      <i className="screw" style={{ left: 8, bottom: 8, ['--r' as string]: '80deg' }} aria-hidden="true" />
      <i className="screw" style={{ right: 8, bottom: 8, ['--r' as string]: '10deg' }} aria-hidden="true" />
      {children}
    </div>
  )
}
