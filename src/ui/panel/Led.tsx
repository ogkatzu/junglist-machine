/** Unlit segments shown behind the lit text, like a real 7-segment display. */
function ghostOf(text: string): string {
  return [...text].map((c) => (c === '.' || c === ':' ? c : c === '+' || c === '-' ? '!' : '8')).join('')
}

/** 7-segment LED readout (DSEG7 Classic). */
export function Led({ text, size = 40 }: { text: string; size?: number }) {
  return (
    <span className="led" style={{ fontSize: size }} role="img" aria-label={text}>
      <span className="ghost" aria-hidden="true">{ghostOf(text)}</span>
      <span className="lit" aria-hidden="true">{text}</span>
    </span>
  )
}
