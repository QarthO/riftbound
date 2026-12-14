const sets = ['Origins', 'Spiritforged', 'Unleashed', 'Vendetta', 'Radiance', 'Legacy']

export function setSuffix(name: string) {
  const number = sets.indexOf(name) + 1
  return number ? 'Set ' + number : undefined
}

export function SetLabel({ name, children }: { name: string; children?: React.ReactNode }) {
  const suffix = setSuffix(name)
  return (
    <span className="setLabel">
      {name}
      {children}
      {suffix && (
        <>
          {' '}
          <small className="labelSuffix">{suffix}</small>
        </>
      )}
    </span>
  )
}
