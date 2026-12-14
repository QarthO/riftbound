import { ArrowUpRight, Mail } from 'lucide-react'
import { contact } from '../site'
import { Footer, Header } from './Header'
import { AppLink } from './AppLink'
import { inviteSource, worldsSource } from '../events'
import './information.css'

export const information = {
  about: {
    title: 'About Riftline',
    description:
      'How Riftline tracks Riftbound tournaments, links player histories and calculates Legend win rates, player rankings and matchup forecasts.',
  },
  privacy: {
    title: 'Privacy policy',
    description:
      'Learn what Riftline displays about tournament players, how analytics and browser storage work, and how to request a correction or removal.',
  },
  terms: {
    title: 'Terms of use',
    description:
      'Terms for using Riftline’s independent Riftbound tournament tracker, player profiles, statistical estimates and links to third-party services.',
  },
}
type Page = keyof typeof information

function Removal() {
  return (
    <section id="removal">
      <h2>How do I correct or remove my data?</h2>
      <p>
        Email <a href={'mailto:' + contact + '?subject=Riftline%20data%20request'}>{contact}</a>{' '}
        with your player name, the profile or event URL and what you want changed or removed. If two
        records were linked incorrectly, include both links. A parent or guardian can write on a
        player’s behalf.
      </p>
      <p>
        We may ask for enough information to verify the request. Never send a password, login code
        or identity document in your first message. We can review what Riftline displays. Changes to
        the original tournament record must go through the tournament organizer or source platform.
        Search engines and link previews may keep older copies until they refresh.
      </p>
    </section>
  )
}

function About() {
  return (
    <>
      <p>
        Riftline is an independent tracker for the Riftbound trading card game. Follow{' '}
        <AppLink href="/events">live tournaments</AppLink>, look up{' '}
        <AppLink href="/players">player results</AppLink> or compare{' '}
        <AppLink href="/stats">Legends</AppLink> across events.
      </p>
      <h2>Where do scores come from?</h2>
      <p>
        Riftline reads public tournament data from{' '}
        <a href="https://playriftbound.com/en-US/events">PlayRiftbound</a> and historical results
        from the <a href="https://locator.riftbound.uvsgames.com/">UVS event archive</a>. Coverage
        depends on what organizers publish. Rounds, standings and individual results can arrive at
        different times. Saved results stay available during outages.
      </p>
      <h2>Why might my history be incomplete?</h2>
      <p>
        Platforms can give the same player different IDs. Some older results have an{' '}
        <strong>Inferred</strong> label when a unique matching handle and a qualifying finish
        connect two records. Other records stay separate when the evidence is ambiguous.{' '}
        <a href="/privacy#removal">Report a missing or incorrect link</a>.
      </p>
      <h2>How are Legend stats calculated?</h2>
      <p>
        Historical stats use completed solo Constructed events with published Legends. Win rate is
        wins divided by completed matches, including draws and double losses. Byes and pending
        results are excluded. Field share is the proportion of entries playing that Legend.
        Head-to-head tables exclude mirror matches.
      </p>
      <h2>How are top players ranked?</h2>
      <p>
        A win earns 1.2 points at Worlds, 1 at a Regional Championship, 0.5 at a Regional Qualifier
        and 0.4 elsewhere. We add two points and divide by matches played plus eight to reduce the
        effect of short runs. The displayed win rate uses the actual record.
      </p>
      <h2>What do the odds mean?</h2>
      <p>
        Matchup estimates use the two Legends’ records against the field and each other. The field
        estimate carries the weight of ten matches. Each decisive head-to-head result adds one more.
        The model leaves out player skill and individual deck lists. Tournament forecasts depend on
        possible pairings and results.
      </p>
      <h2>Who qualifies for Worlds?</h2>
      <p>
        The 2027 World Showcase has 24 places, eight each for North America, Europe and China. See{' '}
        <AppLink href="/worlds">Road to Worlds</AppLink>, Riot’s{' '}
        <a href={inviteSource}>qualification rules</a> and the{' '}
        <a href={worldsSource}>World Showcase announcement</a>. Organizers make the final decisions
        on awards, invitations and prizes.
      </p>
    </>
  )
}

function Privacy() {
  return (
    <>
      <p>
        Riftline runs this independent tournament tracker. You can browse without an account. For
        privacy questions or requests, email <a href={'mailto:' + contact}>{contact}</a>.
      </p>
      <Removal />
      <h2>Public tournament records</h2>
      <p>
        We collect public player handles, tags, IDs, registrations, Legends, pairings, results,
        standings, awards and published tournament statuses, including disqualifications. Sources
        include PlayRiftbound, UVS and published tournament recaps. We combine this information to
        show event pages, profiles, statistics and forecasts. Some historical links between accounts
        are inferred and can be wrong.
      </p>
      <p>
        Public pages can appear in search results, automated answers and social previews. We keep
        historical results while they remain useful for the archive and comparisons, subject to
        corrections and removal requests.
      </p>
      <h2>Search and browser storage</h2>
      <p>
        Searches and filters can reach Riftline’s servers. To suggest cities, the event finder sends
        search text to <a href="https://open-meteo.com/en/terms">Open-Meteo</a>. Event queries can
        use the selected location and dates to look up tournaments on PlayRiftbound. Avoid entering
        private information.
      </p>
      <p>
        Your browser stores followed player IDs and up to eight recent events locally until you
        remove them or clear site data. Session storage can restore your current view after an
        update. Clearing site data does not remove public results.
      </p>
      <h2>Analytics and service providers</h2>
      <p>
        We use Umami to measure visits, page paths, referring sites, browser and device information
        and approximate location. A page path can contain a public player or event ID. We configure
        the tracker to skip query strings and fragments and respect Do Not Track. We also measure
        page and API response times to diagnose slowdowns.
      </p>
      <p>
        Hosting, network, analytics and email providers may process IP addresses, request details
        and messages to operate and protect the service. Processing may occur outside your country.
        We keep diagnostic records while investigating service issues and correspondence as needed
        to resolve requests and document the outcome. We keep analytics while they are useful for
        comparing usage over time.
      </p>
      <h2>Your choices</h2>
      <p>
        We use this information to maintain a public tournament archive, respond to requests and
        improve reliability. Where applicable, we rely on our legitimate interests in those
        activities. Depending on where you live, you may ask for access, correction, deletion or
        restriction, object to processing or complain to your local data protection authority.
      </p>
    </>
  )
}

function Terms() {
  return (
    <>
      <p>
        By using Riftline, you agree to these terms. Riftline provides an independent reference for
        Riftbound spectators and players. You can use it without an account.
      </p>
      <h2>Scores and forecasts</h2>
      <p>
        Scores may be delayed, incomplete or incorrect. Rankings, account matches and predictions
        are estimates where indicated. Always confirm pairings, deadlines, eligibility, prizes and
        tournament rulings with the organizer. Nothing on Riftline guarantees a result, invitation
        or payment.
      </p>
      <h2>Responsible use</h2>
      <p>
        Use the service lawfully. Do not harass players, use public records to expose private
        information, impersonate anyone, bypass access controls or overload the service. We may
        limit traffic that interferes with the site or harms other people.
      </p>
      <h2>Ownership and external services</h2>
      <p>
        Riftbound, game artwork and trademarks belong to Riot Games or their respective owners. See{' '}
        <a href="/art/credits.txt">art credits</a> and{' '}
        <a href="https://www.riotgames.com/en/legal">Riot’s fan project policy</a>. These terms do
        not grant rights to third-party material. External sites and streams have their own terms
        and privacy policies.
      </p>
      <h2>Availability and updates</h2>
      <p>
        Riftline is provided as available. Features and data sources may change or stop working. To
        the extent permitted by law, we make no warranty of accuracy or uninterrupted availability.
        These terms do not limit rights that cannot legally be waived.
      </p>
      <p>
        We publish revisions here with an updated date. For questions, email{' '}
        <a href={'mailto:' + contact}>{contact}</a>. For data requests, see the{' '}
        <a href="/privacy#removal">removal instructions</a>.
      </p>
    </>
  )
}
export function Information({ page, go }: { page: Page; go: (tour: 'events' | 'worlds') => void }) {
  return (
    <>
      <Header current="information" go={go} />
      <main className="wrap infoLayout">
        <article>
          <h1>{information[page].title}</h1>
          {page !== 'about' && <time dateTime="2026-12-14">Updated December 14, 2026</time>}
          {page === 'about' ? <About /> : page === 'terms' ? <Terms /> : <Privacy />}
        </article>
        <aside className="sheet">
          {(['about', 'privacy', 'terms'] as const).map((key) => (
            <AppLink key={key} aria-current={key === page ? 'page' : undefined} href={'/' + key}>
              {information[key].title}
            </AppLink>
          ))}
          <a href={'mailto:' + contact}>
            <Mail size={16} />
            {contact}
            <ArrowUpRight size={15} />
          </a>
        </aside>
      </main>
      <Footer />
    </>
  )
}
