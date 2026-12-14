import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '../seo'
import { Information, information } from '../ui/Information'
export const Route = createFileRoute('/about')({
  head: () =>
    pageHead({
      path: '/about',
      title: 'About Riftline · Riftbound data sources and methodology',
      description: information.about.description,
      type: 'AboutPage',
    }),
  component: Page,
})
function Page() {
  const navigate = Route.useNavigate()
  return <Information page="about" go={(tour) => void navigate({ to: '/', search: { tour } })} />
}
