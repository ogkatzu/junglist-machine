export type KeyVariant = 'sand' | 'dark' | 'go' | 'sel'

export interface KeyProps {
  label?: string
  under?: string
  /** undefined: no lamp; false: unlit lamp; true: lit lamp */
  lamp?: boolean
  variant?: KeyVariant
  big?: boolean
  pressed?: boolean
  disabled?: boolean
  ariaLabel?: string
  title?: string
  onPress?(): void
  className?: string
}

/** A hardware key in a recessed well, with an optional LED lamp above and a label under it. */
export function Key({
  label = '',
  under,
  lamp,
  variant = 'sand',
  big = false,
  pressed,
  disabled = false,
  ariaLabel,
  title,
  onPress,
  className = '',
}: KeyProps) {
  return (
    <div className={`kwrap ${variant} ${className}`.trim()}>
      {lamp !== undefined && <i className={lamp ? 'lamp lit' : 'lamp'} aria-hidden="true" />}
      <button
        type="button"
        className={big ? 'key big' : 'key'}
        aria-label={ariaLabel ?? (label || under)}
        aria-pressed={pressed}
        disabled={disabled}
        title={title}
        onClick={() => onPress?.()}
      >
        <span className="cap">{label}</span>
      </button>
      {under && <span className="under">{under}</span>}
    </div>
  )
}
