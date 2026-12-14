const sets = ['Origins', 'Spiritforged', 'Unleashed', 'Vendetta', 'Radiance', 'Legacy']

export function setSuffix(name: string) {
  const number = sets.indexOf(name) + 1
  return number ? 'Set ' + number : undefined
}

export function SetLabel({ name }: { name: string }) {
  const suffix = setSuffix(name)
  return (
    <>
      {name}
      {suffix && (
        <>
          {' '}
          <small className="labelSuffix">{suffix}</small>
        </>
      )}
    </>
  )
}
