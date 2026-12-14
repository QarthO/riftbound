import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '../seo'
import { Information, information } from '../ui/Information'
export const Route = createFileRoute('/privacy')({
  head: () =>
    pageHead({
      path: '/privacy',
      title: information.privacy.title + ' | Riftline',
      description: information.privacy.description,
      type: 'WebPage',
    }),
  component: Page,
})
function Page() {
  const navigate = Route.useNavigate()
  return <Information page="privacy" go={(tour) => void navigate({ to: '/', search: { tour } })} />
}
