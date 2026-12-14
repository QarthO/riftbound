import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '../seo'
import { Information, information } from '../ui/Information'
export const Route = createFileRoute('/terms')({
  head: () =>
    pageHead({
      path: '/terms',
      title: information.terms.title + ' | Riftline',
      description: information.terms.description,
      type: 'WebPage',
    }),
  component: Page,
})
function Page() {
  const navigate = Route.useNavigate()
  return <Information page="terms" go={(tour) => void navigate({ to: '/', search: { tour } })} />
}
