import { useRef } from 'react'
import { Key } from './Key'

export const AUDIO_ACCEPT = 'audio/*,.wav,.aif,.aiff,.mp3'

/** The break cartridge: artwork, name, and LOAD / EJECT keys. */
export function Cartridge({
  breakName,
  onLoadFile,
  onEject,
}: {
  breakName: string | null
  onLoadFile(f: File): void
  onEject(): void
}) {
  const input = useRef<HTMLInputElement>(null)
  const loaded = breakName !== null
  return (
    <div className="cart plate">
      <div className="strip">BREAK CARTRIDGE</div>
      <div className="slotwell recess" data-help="cartridge">
        <div className={loaded ? 'cartridge' : 'cartridge empty'}>
          <div className="grip" />
          <div className="art">
            <img src={`${import.meta.env.BASE_URL}img/${loaded ? 'amen-art' : 'empty-break'}.png`} alt="" />
          </div>
          <div className="clabel">
            <b>{loaded ? breakName.slice(0, 10) : 'NO BREAK'}</b>
            <span>BRK-01</span>
          </div>
        </div>
      </div>
      <div className="cartkeys">
        <Key label="LOAD" variant="dark" help="load" onPress={() => input.current?.click()} />
        <Key label="EJECT" variant="dark" help="eject" disabled={!loaded} onPress={onEject} />
      </div>
      <input
        ref={input}
        type="file"
        accept={AUDIO_ACCEPT}
        aria-label="Choose a break file"
        className="sr-only"
        data-help="load"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onLoadFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}
