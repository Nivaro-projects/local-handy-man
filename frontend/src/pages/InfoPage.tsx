import React, { useEffect } from 'react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ContactLink } from '../components/ContactLink';
import { BUSINESS, SITE, breadcrumbLd, businessLd, useSeo } from '../lib/seo';
import { INFO_META, type InfoPath } from '../lib/pageMeta';
import { SERVICE_RADIUS_KM } from '../lib/location';
import { rupees, VISIT_CHARGE } from '../lib/price';

// Describe only what the site really does. When a provider, a stored field or the cancel rule changes in the code,
// change it here too, with the date below and POLICY_VERSION in pageMeta.ts.
const UPDATED = '1 January 2027';

type Section = [heading: string, body: React.ReactNode];

const link = 'text-ink font-medium underline underline-offset-4 decoration-hairline hover:decoration-ink';
const A: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <a href={to} className={link}>{children}</a>
);
const X: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <a href={to} target="_blank" rel="noopener noreferrer" className={link}>{children}</a>
);
const List: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ul className="list-disc pl-6 space-y-2">
    {items.map((item, i) => <li key={i}>{item}</li>)}
  </ul>
);
const Rows: React.FC<{ rows: [string, React.ReactNode][] }> = ({ rows }) => (
  <dl className="border-t border-hairline">
    {rows.map(([name, value]) => (
      <div key={name} className="grid sm:grid-cols-[220px_1fr] gap-x-6 gap-y-1 py-4 border-b border-hairline">
        <dt className="font-medium text-ink">{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

const TBA = 'Not published yet';

const BusinessDetails = () => (
  <Rows
    rows={[
      ['Business name', BUSINESS.legalName || TBA],
      ['Address', BUSINESS.address || `${TBA}. We work in Chirala, Andhra Pradesh.`],
      ['Email', SITE.email ? <A to={`mailto:${SITE.email}`}>{SITE.email}</A> : TBA],
      ['Phone', BUSINESS.phone ? <A to={`tel:${BUSINESS.phone}`}>{BUSINESS.phone}</A> : TBA],
      ['Grievance officer', BUSINESS.grievanceOfficer || TBA],
    ]}
  />
);

const RAISE = (
  <>
    Log in, open <A to="/customer">My account</A>, choose Report a problem and pick the booking, if there is one. You get a ticket number
    and can see its status there.
  </>
);

const PAGES: Record<InfoPath, { title: string; intro: string; legal?: boolean; sections: Section[] }> = {
  '/privacy': {
    title: 'Privacy policy',
    intro: 'What Nivaro collects, why, who sees it and how you delete it.',
    legal: true,
    sections: [
      ['What we collect from customers', (
        <List items={[
          'Your name and mobile number, to make your account and call you about a visit.',
          'Your email address, only if you give it.',
          'Your location, only when you allow it or put a pin on the map, and a flat number or landmark if you add one. It is read once, not followed, and saved with your booking so the technician can find you.',
          'The repair you ask for, the time you prefer, the final bill amount and how you paid.',
          'What you write when you report a problem.',
        ]} />
      )],
      ['What we collect from technicians', (
        <>
          <p>Name, mobile number, email if given, area, type of work, approval status, jobs accepted and commission records.</p>
          <p>The time you say you are on the way, the minutes you say it will take and the time you arrive. We do not follow your location.</p>
          <p>A profile photo, only if you add one. We remove hidden details such as the place it was taken. It is not used as proof of who you are.</p>
          <p>We do not store Aadhaar numbers or Aadhaar photos.</p>
        </>
      )],
      ['Why we use it', (
        <>
          <p>
            To sign you in, arrange the visit, answer problems, record payments and commission, stop misuse and follow the
            law. We use it because you agree when you make an account or a booking.
          </p>
          <p>We do not sell your data, and we do not use it for advertising.</p>
        </>
      )],
      ['Who sees it', (
        <List items={[
          'Technicians on duty see the repair, area and time of an open request, but not your name, number or address.',
          'The technician who takes your job sees your name, number and exact location.',
          'A customer sees the name, phone number and ID of the technician who takes their job. They also see the technician’s photo, once our team has approved it, until that job ends, and when the technician left and arrived.',
          'The Nivaro admin team sees what it needs to run the service.',
          'A court or an authority, when the law requires it.',
        ]} />
      )],
      ['Companies that process data for us', (
        <>
          <Rows rows={[
            ['Supabase', 'Database, technician photos and sign-in. Our database is in Tokyo, Japan.'],
            ['Vercel', 'Hosts the website and its server code. Sees your IP address and requests.'],
            ['MSG91', 'Sends the SMS code. Gets your mobile number and IP address when you use a page that needs a code.'],
            ['Google Fonts', 'The MSG91 code box loads a font from Google, which then sees your IP address.'],
            ['Upstash', 'Counts code requests for a short time, to stop abuse.'],
            ['Google Maps', <>Once we switch it on, shows the map on the booking page and turns your position into an area name. Google sees your position, your IP address and the part of the map you look at, but we do not send your name or number. The <X to="https://policies.google.com/privacy">Google Privacy Policy</X> applies.</>],
            ['OpenStreetMap', 'Does the same work until Google Maps is switched on. It gets your position rounded to about 100 metres, your IP address and the part of the map you look at, but not your name or number.'],
          ]} />
          <p>So some of your data is stored and processed outside India.</p>
        </>
      )],
      ['How long we keep it', (
        <>
          <p>
            We keep your account and bookings until you delete your account. Then your name, number, address and
            messages are removed. A record that a job happened, without those details, stays for our accounts.
          </p>
          <p>A technician’s photo is deleted when they remove it, or when we remove them. A replaced or refused photo is deleted too.</p>
          <p>We do not yet delete old accounts by ourselves, so delete yours if you stop using Nivaro.</p>
        </>
      )],
      ['Your choices', (
        <>
          <p>
            You can see, correct and delete your data in <A to="/customer">My account</A>, under account settings.
            Deleting your account also withdraws your consent. You can also ask what we hold, name a person to act for you, or
            complain to us through the <A to="/contact">contact page</A>.
          </p>
          <p>If we do not solve it, you can complain to the Data Protection Board of India.</p>
        </>
      )],
      ['Children', <p>Nivaro is for people aged 18 or over. If you are younger, ask a parent or guardian to book. We delete an account if we learn it belongs to a child.</p>],
      ['Security', <p>Connections are encrypted and each account can only read its own records. No system is perfectly safe. If your data is ever exposed, we will tell you and the authorities as the law requires.</p>],
    ],
  },
  '/terms': {
    title: 'Terms and conditions',
    intro: 'The rules for using Nivaro to book a repair.',
    legal: true,
    sections: [
      ['What Nivaro does', <p>Nivaro takes your request and passes it to local electricians and plumbers. The technician who takes the job does the repair and is an independent professional, not an employee of Nivaro.</p>],
      ['Who can book', <p>You must be 18 or older, give correct details, and live within {SERVICE_RADIUS_KM} km of the centre of Chirala. An adult must be at home during the visit.</p>],
      ['Price and payment', <p>The technician checks the fault and sends you one price for labour and parts before starting. Work starts only after you agree to it in your account. You can say no, and then you pay the technician {rupees(VISIT_CHARGE)} for the visit. If you agree, you pay the technician after the job. Nivaro takes no payment on this website. See <A to="/pricing">pricing</A>.</p>],
      ['Visit time', <p>The time you choose is a request, not a promise. We call you to confirm it. We may have to refuse a booking if no technician is free.</p>],
      ['Cancelling', <p>See the <A to="/refund">cancellation and refund policy</A>.</p>],
      ['For technicians', <p>Our team must approve you before you get jobs. You must have the skill and any licence the work needs, quote before you start, treat customers with respect, use their details only for that job, and pay the commission shown in your account.</p>],
      ['Fair use', <p>Do not make false bookings, use another person's number, or try to get into data that is not yours. We can close an account that does.</p>],
      ['Maps', <p>This website can include Google Maps features and content. Using them is subject to the current <X to="https://maps.google.com/help/terms_maps/">Google Maps End User Additional Terms of Service</X> and the <X to="https://policies.google.com/privacy">Google Privacy Policy</X>.</p>],
      ['If something goes wrong', <p>Tell us from your account. Nothing in these terms takes away your rights under the Consumer Protection Act, 2019 or any other Indian law.</p>],
      ['Law', <p>Indian law applies. You can always go to the consumer commission where you live.</p>],
      ['Changes', <p>We change the date at the top when these terms change. The terms on the day you book apply to that booking.</p>],
    ],
  },
  '/refund': {
    title: 'Cancellation and refunds',
    intro: `Cancelling is free before the visit. If you refuse the price after the technician has checked the fault, the visit costs ${rupees(VISIT_CHARGE)}.`,
    legal: true,
    sections: [
      ['Before a technician takes your job', <p>Open <A to="/customer">My account</A>, choose the booking and press Cancel. It is free.</p>],
      ['After a technician has taken it', <p>The Cancel button is no longer shown. Report it from your account and tell the technician when they call. Cancelling before the visit is still free.</p>],
      ['If you say no to the quote', <p>The repair does not start and you do not owe the price of the repair. You pay the technician {rupees(VISIT_CHARGE)} for coming and checking the fault. If the technician never came, you owe nothing, so do not answer the price; report it.</p>],
      ['Refunds', <p>Nivaro takes no money from you on this website, so there is no online payment to refund. If you paid a technician too much, or for work that was not done, report it. We check it with both of you and tell you the result.</p>],
      ['If the repair is not right', <p>{RAISE} Please do it within 48 hours if you can, so the fault is easy to check. Reporting later does not remove your legal rights.</p>],
      ['How long it takes', <p>We aim to answer a complaint within 48 hours and close it within one month.</p>],
    ],
  },
  '/cookies': {
    title: 'Cookies and storage',
    intro: 'What this website saves in your browser.',
    legal: true,
    sections: [
      ['In short', <p>We save only what the website needs to work. There are no advertising or analytics cookies.</p>],
      ['What is saved', (
        <Rows rows={[
          ['Sign-in', 'Keeps you logged in. Removed when you log out.'],
          ['Account copies', 'Copies of your own bookings and profile, so pages open faster.'],
          ['Your cart', 'The repairs you added, until you book or remove them.'],
          ['Your place', 'The area you shared, until you close the tab.'],
          ['Settings', 'Light or dark colours, sound on or off, and that you have seen the cookie note.'],
          ['Password reset', 'A mark that a reset is in progress, until you close the tab.'],
        ]} />
      )],
      ['Other companies', <p>Pages that send an SMS code load a script from MSG91. That script tries to add a visitor tracker of its own. We block that tracker.</p>],
      ['Removing it', <p>Log out, or clear the site data in your browser settings. You will need to log in again.</p>],
    ],
  },
  '/about': {
    title: 'About Nivaro',
    intro: 'A new local service that brings an electrician or plumber to your home in Chirala.',
    sections: [
      ['Why we started', <p>Finding someone to fix a fan or a leaking tap usually means asking around and hoping they come. Nivaro gives you one place to ask, and you see the price before work starts.</p>],
      ['Where we work', <p>Homes within {SERVICE_RADIUS_KM} km of the centre of Chirala, Andhra Pradesh. We will not add towns until this one works well.</p>],
      ['Who comes', <p>Local electricians and plumbers who register with us. Our team approves each one before they can take a job, and you see the name of the person coming.</p>],
      ['How we earn', <p>The technician pays us a commission on finished jobs. You do not pay Nivaro anything.</p>],
      ['New means new', <p>We do not have customer reviews or big numbers to show yet, so we do not show any.</p>],
    ],
  },
  '/contact': {
    title: 'Contact',
    intro: 'We answer every day from 8:00 AM to 7:30 PM.',
    sections: [
      ['Problems and questions', <p>{RAISE}</p>],
      ['New booking', <p><A to="/book">Book a service</A> and we call you to agree the time.</p>],
      ['Business details', <BusinessDetails />],
      ['Complaints', <p>Complaints about your data or our service go to the grievance officer. We aim to answer within 48 hours and close a complaint within one month. You can also call the National Consumer Helpline on <A to="tel:1915">1915</A>.</p>],
    ],
  },
  '/pricing': {
    title: 'Pricing',
    intro: 'No fixed price list, because the cost depends on the fault. You hear the price before any work starts.',
    sections: [
      ['Booking', <p>Free. We never ask for an advance on this website.</p>],
      ['The repair', <p>The technician checks the fault at your home, then sends one price for labour and parts to <A to="/customer">My account</A>. Work starts only after you agree there. The final bill cannot be more than that price.</p>],
      ['Paying', <p>You pay the technician after the job is done. Ask for a written bill.</p>],
      ['Checking the fault', <p>Free if you go ahead with the repair. If the technician comes, checks the fault and you refuse the price, you pay the technician {rupees(VISIT_CHARGE)} for the visit and nothing else.</p>],
      ['Someone asks for more', <p>If you are asked for more than the price you agreed, do not pay the extra. {RAISE}</p>],
    ],
  },
};

interface InfoPageProps {
  path: InfoPath;
  onOpenCustomerAuth: (mode?: 'login' | 'signup') => void;
  onOpenCustomerDashboard: () => void;
}

export const InfoPage: React.FC<InfoPageProps> = ({ path, onOpenCustomerAuth, onOpenCustomerDashboard }) => {
  useSeo({
    ...INFO_META[path],
    jsonLd: [
      businessLd(),
      breadcrumbLd([
        { name: 'Home', path: '/' },
        { name: PAGES[path].title, path },
      ]),
    ],
  });
  useEffect(() => window.scrollTo({ top: 0, behavior: 'instant' }), [path]);
  const page = PAGES[path];

  return (
    <div className="nv-site min-h-screen flex flex-col bg-surface text-ink overflow-x-clip">
      <Navbar onOpenCustomerAuth={onOpenCustomerAuth} onOpenCustomerDashboard={onOpenCustomerDashboard} />
      <main id="main-content" className="flex-grow w-full max-w-3xl mx-auto px-4 sm:px-6 pt-10 md:pt-16 pb-16 md:pb-24">
        <h1 className="text-4xl md:text-6xl font-semibold leading-[1.05]">{page.title}</h1>
        <p className="mt-4 text-lg md:text-xl text-ink-secondary leading-relaxed">{page.intro}</p>
        {page.legal && <p className="mt-3 text-base text-ink-secondary">Last changed on {UPDATED}</p>}
        {page.sections.map(([heading, body]) => (
          <section key={heading} className="mt-10 md:mt-12">
            <h2 className="text-2xl md:text-[28px] font-semibold leading-tight">{heading}</h2>
            <div className="mt-3 space-y-4 text-lg text-ink-secondary leading-relaxed">{body}</div>
          </section>
        ))}
        {page.legal && (
          <p className="mt-12 pt-6 border-t border-hairline text-lg text-ink-secondary">
            Questions about this page? <ContactLink className={link} />
          </p>
        )}
      </main>
      <Footer onOpenCustomerAuth={onOpenCustomerAuth} onOpenCustomerDashboard={onOpenCustomerDashboard} />
    </div>
  );
};
