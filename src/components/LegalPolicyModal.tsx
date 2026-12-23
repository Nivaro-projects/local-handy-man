import React, { useEffect, useRef } from 'react';

export type LegalPolicyTab = 'privacy' | 'terms' | 'cookies' | 'refund';

interface LegalPolicyModalProps {
  isOpen: boolean;
  activeTab: LegalPolicyTab;
  onTabChange: (tab: LegalPolicyTab) => void;
  onClose: () => void;
}

export const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  isOpen,
  activeTab,
  onTabChange,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement as HTMLElement;
      // Focus the close button or first focusable element
      setTimeout(() => {
        const closeButton = modalRef.current?.querySelector('button[aria-label="Close legal policy modal"]') as HTMLElement;
        closeButton?.focus();
      }, 0);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          onClose();
        }
        // Trap focus within modal
        if (e.key === 'Tab' && modalRef.current) {
          const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
          );
          const firstElement = focusableElements[0];
          const lastElement = focusableElements[focusableElements.length - 1];

          if (e.shiftKey && document.activeElement === firstElement) {
            e.preventDefault();
            lastElement?.focus();
          } else if (!e.shiftKey && document.activeElement === lastElement) {
            e.preventDefault();
            firstElement?.focus();
          }
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    } else {
      // Restore focus to the element that opened the modal
      previousActiveElement.current?.focus();
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-policy-modal-title"
    >
      <div 
        ref={modalRef}
        className="relative w-full max-w-4xl bg-surface-subtle rounded-xl border-2 border-hairline overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div 
          className="px-6 py-5 flex items-center justify-between border-b border-hairline bg-band text-white"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-surface-subtle border border-hairline flex items-center justify-center text-ink font-semibold text-xs shrink-0">
              LP
            </div>
            <div className="text-left">
              <h2 id="legal-policy-modal-title" className="text-xl font-semibold text-white">
                Legal Policies &amp; Compliance
              </h2>
              <p className="text-xs text-on-primary font-medium">
                Nivaro (Est. 2026)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-on-primary hover:text-white hover:bg-surface-elevated transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
            aria-label="Close legal policy modal"
          >
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="bg-surface-subtle border-b border-hairline px-6 pt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onTabChange('privacy')}
            className={`px-4 py-2.5 rounded-t-lg text-sm font-semibold border-t-2 border-x-2 transition-colors cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-surface-subtle border-hairline text-ink -mb-[1px]'
                : 'border-transparent text-ink hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            Privacy Policy
          </button>

          <button
            type="button"
            onClick={() => onTabChange('terms')}
            className={`px-4 py-2.5 rounded-t-lg text-sm font-semibold border-t-2 border-x-2 transition-colors cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-surface-subtle border-hairline text-ink -mb-[1px]'
                : 'border-transparent text-ink hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            Terms of Service
          </button>

          <button
            type="button"
            onClick={() => onTabChange('cookies')}
            className={`px-4 py-2.5 rounded-t-lg text-sm font-semibold border-t-2 border-x-2 transition-colors cursor-pointer ${
              activeTab === 'cookies'
                ? 'bg-surface-subtle border-hairline text-ink -mb-[1px]'
                : 'border-transparent text-ink hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            Cookie Policy
          </button>

          <button
            type="button"
            onClick={() => onTabChange('refund')}
            className={`px-4 py-2.5 rounded-t-lg text-sm font-semibold border-t-2 border-x-2 transition-colors cursor-pointer ${
              activeTab === 'refund'
                ? 'bg-surface-subtle border-hairline text-ink -mb-[1px]'
                : 'border-transparent text-ink hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            Refund &amp; Cancellation
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 sm:p-8 overflow-y-auto text-left text-ink text-sm leading-relaxed space-y-6">
          
          {/* TAB 1: PRIVACY POLICY */}
          {activeTab === 'privacy' && (
            <div className="space-y-6">
              <div className="border-b border-hairline pb-4">
                <span className="text-xs font-semibold text-brand">Data Minimization &amp; Protection</span>
                <h3 className="text-2xl font-semibold text-ink mt-1">Privacy Policy</h3>
                <p className="text-xs text-ink mt-1">Last Updated: 23 October 2026</p>
              </div>

              <div className="p-4 rounded-lg bg-surface-subtle border border-hairline text-xs text-ink">
                <p>
                  <strong>Summary of our commitment:</strong> Nivaro operates exclusively in our service areas. We collect only the contact, address and job details needed to dispatch an electrician or plumber to your doorstep, and we store them in our own Supabase PostgreSQL database. We <strong>never sell, lease, or share your data</strong> with advertisers or data brokers.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">1. What Information We Collect</h4>
                <p><strong>Customers.</strong> The details you enter when you book or contact support:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-ink">
                  <li><strong>Full name and mobile number</strong> — customer identification, sign-in OTP, and arrival coordination.</li>
                  <li><strong>Email address (optional)</strong> — only if you provide it for account or support contact.</li>
                  <li><strong>Location</strong> — read from your device only when you press the location button or have already allowed it, and saved with a booking so the technician can find you. If your device cannot give an exact position we ask for an address instead.</li>
                  <li><strong>Service category, problem description and visit time</strong> — to allocate the right trade and tools.</li>
                  <li><strong>Service rating and feedback</strong> — optional 1-to-5 star rating on completed jobs.</li>
                  <li><strong>Support tickets</strong> — the issue type, description and any replies you send us.</li>
                </ul>
                <p className="pt-2"><strong>Technicians.</strong> Registration details needed to verify and dispatch you:</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-ink">
                  <li><strong>Name, mobile number, optional email and neighbourhood</strong> — identity checks and job allocation.</li>
                  <li><strong>Trade (electrical or plumbing), availability and approval status</strong> — matching you to suitable jobs.</li>
                  <li><strong>Job and commission records</strong> — bookings you accepted, completion status and amounts owed to you.</li>
                </ul>
                <p className="pt-2"><strong>Technical data.</strong> Our hosting and serverless layers record IP address, request path, timestamp and error diagnostics for security and reliability. We do not build advertising profiles.</p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">2. Why We Collect This Data</h4>
                <p>
                  Your information is used to verify your account with a one-time password, dispatch a technician, share job status, answer support requests, settle payments and commissions, prevent fraud, and meet our legal and tax obligations. We do not use your phone number, email or name for telemarketing, marketing blasts, or cross-platform tracking.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">3. Where Your Data Is Stored</h4>
                <p>
                  Customer bookings, technician profiles and PII, support tickets and payment records are stored in our <strong>Supabase PostgreSQL database</strong>, protected by Row Level Security and encrypted in transit with TLS. Supabase Auth stores the account identity and password/OTP credentials. Serverless functions hosted on Vercel process privileged writes; the browser never receives a database service key. Small session markers are kept in your browser, as described in the Cookie Policy.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">4. Data Processors We Use</h4>
                <p>These providers process data on our instructions only:</p>
                <div className="overflow-x-auto border border-hairline rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-subtle text-ink font-semibold border-b border-hairline">
                      <tr>
                        <th className="p-3">Provider</th>
                        <th className="p-3">Purpose</th>
                        <th className="p-3">Data Involved</th>
                        <th className="p-3">Location</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      <tr>
                        <td className="p-3 font-semibold text-ink">Vercel</td>
                        <td className="p-3 text-ink">Website hosting, CDN, and the serverless API (`/api`) that validates sessions and writes to the database.</td>
                        <td className="p-3 text-ink">Request metadata, IP address, and authenticated API payloads in transit.</td>
                        <td className="p-3 text-ink">Global edge network</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">Supabase</td>
                        <td className="p-3 text-ink">PostgreSQL database and authentication (phone/email OTP, password sessions).</td>
                        <td className="p-3 text-ink">All account, booking, technician, support and audit records; hashed credentials.</td>
                        <td className="p-3 text-ink">AWS Asia Pacific (Mumbai), ap-south-1</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">Twilio</td>
                        <td className="p-3 text-ink">SMS delivery of sign-in and verification OTPs through Supabase Auth.</td>
                        <td className="p-3 text-ink">Mobile number and the one-time code.</td>
                        <td className="p-3 text-ink">Global carrier routing</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">BigDataCloud</td>
                        <td className="p-3 text-ink">Turns your position into an area name when you use the location button.</td>
                        <td className="p-3 text-ink">Position rounded to about 100 metres, and IP address. No name or phone number.</td>
                        <td className="p-3 text-ink">Global</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">Resend</td>
                        <td className="p-3 text-ink">Transactional email (verification, password recovery, support notices), where email is enabled.</td>
                        <td className="p-3 text-ink">Email address and the contents of the transactional message.</td>
                        <td className="p-3 text-ink">United States</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">Razorpay / Stripe</td>
                        <td className="p-3 text-ink">Online payment processing, only if and when online payment is enabled. Today, labour and parts are settled directly with the attending technician.</td>
                        <td className="p-3 text-ink">Payment identifier, amount and status. Card, UPI or bank credentials are entered on the processor's page and are never stored by Nivaro.</td>
                        <td className="p-3 text-ink">India (Razorpay) / global (Stripe)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">5. Who Can See Your Data</h4>
                <p>
                  Access is limited by Row Level Security and server-side role checks. When a booking is assigned, only the allocated technician sees the name, phone number and address needed for that job. Our administrators can see records required to operate and support the service. We may disclose data where required by Indian law, a court order, or a lawful request from a competent authority. We do not sell or rent personal data.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">6. Retention &amp; Deletion</h4>
                <div className="overflow-x-auto border border-hairline rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-subtle text-ink font-semibold border-b border-hairline">
                      <tr>
                        <th className="p-3">Record</th>
                        <th className="p-3">Retention</th>
                        <th className="p-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      <tr>
                        <td className="p-3 font-semibold text-ink">Customer and technician profiles, bookings, support tickets</td>
                        <td className="p-3 text-ink">24 months after the last booking or ticket activity</td>
                        <td className="p-3 text-ink">Service history, warranty and dispute handling</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-mono font-semibold text-ink">booking_events</td>
                        <td className="p-3 text-ink">24 months after the booking reaches Completed or Cancelled</td>
                        <td className="p-3 text-ink">Append-only status audit trail. Entries cannot be edited or deleted individually; they are purged in scheduled maintenance.</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-mono font-semibold text-ink">audit_log</td>
                        <td className="p-3 text-ink">12 months</td>
                        <td className="p-3 text-ink">Security incidents and administrator accountability</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">Payment and tax records</td>
                        <td className="p-3 text-ink">8 years</td>
                        <td className="p-3 text-ink">Statutory book-keeping and tax requirements in India</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-ink">Supabase Auth identity</td>
                        <td className="p-3 text-ink">Until account deletion; removed within 30 days of a verified request</td>
                        <td className="p-3 text-ink">Sign-in and account security</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p>
                  <strong>How to request deletion.</strong> Sign in to the Customer Portal, open a support ticket, choose the issue type <strong>Other</strong>, and write <em>“Data deletion request”</em> with the mobile number on your account. You may also email <a href="mailto:contact@nivaro.in" className="text-ink font-semibold hover:underline">contact@nivaro.in</a> from your registered address. We verify ownership using the registered mobile number and complete the request within 30 days, except for records we must keep for tax, fraud prevention, or an active dispute. Deleting your account also removes your browser session markers on your next sign-out.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">7. Your Rights &amp; Grievances</h4>
                <p>
                  You may ask for a copy of your data, correct inaccurate details, withdraw consent, or request erasure, as permitted by the Digital Personal Data Protection Act, 2023 and applicable Indian law. We respond to verified requests within 30 days.
                </p>
                <div className="p-4 rounded-lg bg-surface-subtle border border-dashed border-hairline text-xs text-ink">
                  <p className="font-semibold mb-1">Grievance Officer (placeholder — confirm before launch)</p>
                  <p>Name: <strong>[Grievance Officer name]</strong></p>
                  <p>Email: <a href="mailto:grievance@nivaro.in" className="font-semibold hover:underline">grievance@nivaro.in</a></p>
                  <p>Address: Nivaro / CLR Services</p>
                  <p className="mt-2">
                    We acknowledge grievances within 24 hours and aim to resolve them within 15 days. If you are not satisfied, you may escalate to the Data Protection Board of India once it is operational, or to the appropriate consumer forum.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">8. Security &amp; Changes</h4>
                <p>
                  We use TLS in transit, Row Level Security on database tables, server-side session and role verification for privileged actions, and least-privilege access for staff and technicians. No system is perfectly secure, but we investigate suspected incidents and notify affected users and authorities where the law requires it. If this policy changes materially, we will update the date above and, where appropriate, notify you in the portal.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: TERMS OF SERVICE */}
          {activeTab === 'terms' && (
            <div className="space-y-6">
              <div className="border-b border-hairline pb-4">
                <span className="text-xs font-semibold text-brand">Service Agreement</span>
                <h3 className="text-2xl font-semibold text-ink mt-1">Terms of Service</h3>
                <p className="text-xs text-ink mt-1">Last Updated: January 2026</p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">1. About Nivaro</h4>
                <p>
                  Nivaro is an independent community coordination initiative established in 2026 to connect households with trusted, skilled local electricians and plumbers. By accessing our platform or submitting a service request, you agree to these Terms.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">2. Service Scope &amp; Localities</h4>
                <p>
                  Our services are focused on homes within <strong>10 km of the centre of Chirala</strong>. The booking page does not accept requests from further away.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">3. Role of Independent Technicians</h4>
                <p>
                  Nivaro serves as a coordination and scheduling bridge. The electricians and plumbers who attend your premises are independent trade professionals. Service scope, material costs, and final bills are transparently inspected and agreed upon directly between the customer and the attending technician before work begins.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">4. Customer Responsibilities</h4>
                <p>
                  Customers must ensure an adult is present during inspection and repair, provide safe and unobstructed access to the work area (main electrical switchboards, plumbing lines, etc.), and provide accurate descriptions of observed faults.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">5. Governing Law &amp; Jurisdiction</h4>
                <p>
                  These Terms of Service shall be governed by and construed in accordance with the laws of India. Any disputes arising out of or in connection with this service shall be resolved through amicable community mediation or subject to the exclusive jurisdiction of the courts.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: COOKIE POLICY */}
          {activeTab === 'cookies' && (
            <div className="space-y-6">
              <div className="border-b border-hairline pb-4">
                <span className="text-xs font-semibold text-brand">Essential Storage Only</span>
                <h3 className="text-2xl font-semibold text-ink mt-1">Cookie &amp; Local Storage Policy</h3>
                <p className="text-xs text-ink mt-1">Strictly necessary storage &bull; Last Updated: 23 October 2026</p>
              </div>

              <div className="p-4 rounded-lg bg-surface-subtle border border-hairline text-xs text-ink">
                <p className="font-semibold mb-1 text-ink">No advertising, analytics or tracking cookies:</p>
                <p>
                  Nivaro loads <strong>no third-party analytics, advertising pixels or cross-site trackers</strong> — neither before nor after you press Accept. The only cookies and browser storage we use are strictly necessary to sign you in, keep your session working, and remember this consent choice. Because nothing non-essential is loaded, there is nothing to switch off.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">Storage Elements Utilised</h4>
                <div className="overflow-x-auto border border-hairline rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-subtle text-ink font-semibold border-b border-hairline">
                      <tr>
                        <th className="p-3">Key / Element</th>
                        <th className="p-3">Type</th>
                        <th className="p-3">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      <tr>
                        <td className="p-3 font-mono font-semibold text-ink">sb-&lt;project-ref&gt;-auth-token</td>
                        <td className="p-3 text-ink">localStorage (Supabase Auth)</td>
                        <td className="p-3">Holds your Supabase Auth session and refresh token so you stay signed in and the serverless API can verify your identity. Set only after you authenticate.</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-mono font-semibold text-ink">lh_cookie_consent</td>
                        <td className="p-3 text-ink">localStorage</td>
                        <td className="p-3">Records that you have seen and accepted this notice so the banner is not shown on every visit.</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-mono font-semibold text-ink">lh_password_recovery_active</td>
                        <td className="p-3 text-ink">sessionStorage</td>
                        <td className="p-3">Marks that a password-recovery flow is in progress. Cleared when you close the tab.</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-mono font-semibold text-ink">lh_bookings_data, lh_customers_data, lh_current_customer_id, lh_technicians_data, lh_current_technician_id, lh_payments_data, lh_commissions_data</td>
                        <td className="p-3 text-ink">localStorage / sessionStorage</td>
                        <td className="p-3">Local working copies of the portal data you are viewing, kept so page changes do not lose your place. They are being retired as portal reads and writes move behind the serverless API; the Supabase database is the system of record.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">What “Accept” Means</h4>
                <p>
                  Pressing <strong>Accept</strong> records your consent to the strictly necessary storage above. It does not enable any additional tracking, because none exists. If a non-essential tool is ever added, it will be listed in this policy and will stay blocked until you opt in.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">Managing or Clearing This Storage</h4>
                <p>
                  Because these elements are strictly necessary, disabling them will sign you out and stop bookings, status tracking and support tickets from working. You can clear them at any time via your browser Settings &rarr; Clear Browsing Data &rarr; Cookies and Site Data, or by signing out of the portal.
                </p>
              </div>
            </div>
          )}

          {/* TAB 4: REFUND & CANCELLATION */}
          {activeTab === 'refund' && (
            <div className="space-y-6">
              <div className="border-b border-hairline pb-4">
                <span className="text-xs font-semibold text-brand">Fair &amp; Transparent</span>
                <h3 className="text-2xl font-semibold text-ink mt-1">Refund &amp; Cancellation Policy</h3>
                <p className="text-xs text-ink mt-1">Direct Settlement</p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">1. Zero Cancellation Fee Before Dispatch</h4>
                <p>
                  You may cancel any service booking at <strong>zero fee</strong> at any time prior to the technician arriving at your address. If your emergency has resolved or your plans change, simply call us or submit a cancellation notice through the Customer Portal.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">2. Transparent On-Site Inspection</h4>
                <p>
                  We do not collect advance digital payments or hidden convenience fees online. When the local technician arrives at your premises, they will inspect the electrical or plumbing issue and provide a transparent cost estimate before starting the repair.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">3. Direct Settlement Upon Satisfaction</h4>
                <p>
                  Payment for labor and replaced spare parts is settled directly with the attending craftsman only after the repair is completed and tested in your presence.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-base font-semibold text-ink">4. Dispute Resolution &amp; Re-Inspection</h4>
                <p>
                  If you experience an issue with a completed repair or have a quality concern within 48 hours, submit a support ticket via the Customer Account Dashboard or reach our coordinator at <strong></strong>. We will arrange a prompt re-inspection to ensure fair and honest resolution.
                </p>
              </div>
            </div>
          )}

          {/* Contact Footer Inside Modal */}
          <div className="p-4 rounded-lg bg-surface-subtle border border-hairline flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-ink mt-6">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">Nivaro</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <a href="mailto:contact@nivaro.in" className="font-semibold text-ink hover:underline">
                contact@nivaro.in
              </a>
            </div>
          </div>

        </div>

        {/* Modal Action Bar */}
        <div className="px-6 py-4 bg-surface-subtle border-t border-hairline flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-full bg-primary text-on-primary font-semibold text-sm hover:bg-primary-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
