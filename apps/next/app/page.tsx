import styles from './landing.module.css';

const ROOMS = [
  {
    name: 'Client',
    tag: 'For customers',
    text: 'Book a service in a few taps, pay from a prepaid wallet, see every visit, and keep rewards in one place.',
    points: ['Book by stylist or any chair', 'Wallet with clear cash and bonus split', 'Private feedback on each visit'],
  },
  {
    name: 'Vendor',
    tag: 'For salons',
    text: 'Run the day from one screen: today\'s chairs, status changes, customers, money and the team.',
    points: ['Live schedule and walk-ins', 'Refunds, ledger and reports', 'Staff, services, offers and reminders'],
  },
  {
    name: 'Platform',
    tag: 'For the operator',
    text: 'See every salon, manage tenants and plans, and read a complete audit trail.',
    points: ['Salon directory and status', 'Owner and plan management', 'Platform-wide audit log'],
  },
];

const FEATURES = [
  { title: 'Append-only wallet ledger', text: 'Balances are always the sum of posted entries. Cash and promotional bonus never blur.' },
  { title: 'Verified payments only', text: 'Nothing is marked paid until the server verifies the provider signature.' },
  { title: 'Referral rewards that hold up', text: 'Rewards unlock on the first completed and paid visit, with caps and reversal.' },
  { title: 'Honest notifications', text: 'No message is ever marked sent unless a real provider accepted it.' },
  { title: 'Server-decided reviews', text: 'Happy customers get the Google hand-off; private feedback stays with the salon.' },
  { title: 'Role-based access', text: 'Every request is scoped to the session. A hidden button is not security.' },
];

const STEPS = [
  { n: '1', title: 'Sign in with a phone code', text: 'No passwords to remember. One account opens the workspace your role belongs to.' },
  { n: '2', title: 'Book, serve, settle', text: 'Clients book and pay; the salon manages the day; each visit becomes a receipt.' },
  { n: '3', title: 'Bring people back', text: 'Wallet bonus, referrals and reminders do the follow-up without extra staff.' },
];

export default function LandingPage() {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <div className={styles.container}>
          <a href="#top" className={styles.brand} aria-label="SalonPro home">
            <span className={styles.mark}>S</span>
            <span>SalonPro</span>
          </a>
          <nav className={styles.links} aria-label="Primary">
            <a href="#workspaces">Workspaces</a>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
          </nav>
          <a href="#get" className={styles.navCta}>Get the app</a>
        </div>
      </header>

      <main id="top">
        <section className={styles.hero}>
          <div className={styles.container}>
            <span className={styles.badge}>Client · Salon · Platform</span>
            <h1 className={styles.heroTitle}>One app for the chair and the counter.</h1>
            <p className={styles.heroLede}>
              SalonPro gives customers a simple way to book and pay, gives salons a calm daily workspace,
              and gives the operator a clear view of every tenant.
            </p>
            <div className={styles.heroActions}>
              <a href="#get" className={styles.primaryButton}>Get SalonPro</a>
              <a href="#workspaces" className={styles.secondaryButton}>See the workspaces</a>
            </div>
          </div>
        </section>

        <section id="workspaces" className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>Three workspaces, one app</h2>
              <p className={styles.sectionLede}>The server decides which room you enter from your role.</p>
            </div>
            <div className={styles.grid3}>
              {ROOMS.map((room) => (
                <article key={room.name} className={styles.card}>
                  <span className={styles.cardTag}>{room.tag}</span>
                  <h3 className={styles.cardTitle}>{room.name}</h3>
                  <p className={styles.cardText}>{room.text}</p>
                  <ul className={styles.list}>
                    {room.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className={styles.sectionAlt}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>Built on rules that hold</h2>
              <p className={styles.sectionLede}>Money, access and messages are checked on the server, every time.</p>
            </div>
            <div className={styles.grid3}>
              {FEATURES.map((feature) => (
                <article key={feature.title} className={styles.feature}>
                  <h3 className={styles.featureTitle}>{feature.title}</h3>
                  <p className={styles.cardText}>{feature.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>How it works</h2>
            </div>
            <ol className={styles.steps}>
              {STEPS.map((step) => (
                <li key={step.n} className={styles.step}>
                  <span className={styles.stepNum}>{step.n}</span>
                  <div>
                    <h3 className={styles.featureTitle}>{step.title}</h3>
                    <p className={styles.cardText}>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="get" className={styles.cta}>
          <div className={styles.container}>
            <div className={styles.ctaBox}>
              <h2 className={styles.ctaTitle}>Ready to simplify your salon?</h2>
              <p className={styles.ctaText}>
                Install the Android app and sign in with your mobile number. Staff, services and offers are managed from the same app.
              </p>
              <div className={styles.heroActions}>
                <a className={styles.primaryButton} href="mailto:hello@salonpro.app?subject=SalonPro%20setup">
                  Contact us
                </a>
                <a href="#workspaces" className={styles.secondaryButton}>Explore the app</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.container}>
          <span>© {new Date().getFullYear()} SalonPro</span>
          <nav className={styles.footerLinks} aria-label="Footer">
            <a href="#workspaces">Workspaces</a>
            <a href="#features">Features</a>
            <a href="mailto:hello@salonpro.app">Contact</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
