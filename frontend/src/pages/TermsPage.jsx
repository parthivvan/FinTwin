import { FileText, AlertTriangle, CheckCircle2 } from 'lucide-react';
import PolicyLayout from '../components/PolicyLayout';

export default function TermsPage() {
  return (
    <PolicyLayout
      title="Terms of Service"
      icon={FileText}
      contents={[
        '1. Agreement to Terms',
        '2. Permitted Use and Account Integrity',
        '3. Ground Truth Data and User Responsibility',
        '4. Intellectual Property',
        '5. Limitation of Liability',
        '6. Inquiries and Legal Notice',
      ]}
    >
      {/* Regulatory Disclaimer Box */}
      <div className="policy-disclaimer">
        <div>
          <AlertTriangle size={18} />
          <span>Important Financial Simulation Disclaimer</span>
        </div>
        <p>
          FinTwinAI is a software platform providing deterministic financial modeling, scenario stress-testing, and
          automated ledger calculations.{' '}
          <strong>
            FinTwinAI is NOT a registered investment advisor, certified financial planner, broker-dealer, or tax
            advisory service.
          </strong>{' '}
          Projections, risk scores, agent verdicts, and scenario forecasts are mathematical simulations for analytical
          and educational purposes only and do not constitute formal investment advice or guaranteed future outcomes.
        </p>
      </div>

      <section tabIndex={-1} id="topic-1">
        <h2>1. Agreement to Terms</h2>
        <p>
          By registering, accessing, or utilizing the FinTwinAI platform located at <strong>fintwin.ai</strong> and its
          associated subdomains and APIs, you agree to be bound by these Terms of Service. If you do not accept these
          terms in full, do not access or use the application.
        </p>
      </section>

      <section tabIndex={-1} id="topic-2">
        <h2>2. Permitted Use and Account Integrity</h2>
        <p>You may use FinTwinAI solely for lawful personal or internal business financial simulation. You agree to:</p>
        <ul>
          <li>Provide accurate account information and safeguard your credentials.</li>
          <li>
            Use the sandbox and API capabilities in accordance with standard rate limits without attempting
            denial-of-service or unauthorized penetration testing.
          </li>
          <li>
            Refrain from reverse-engineering, disassembling, or extracting the proprietary deterministic twin engine
            without express written authorization.
          </li>
        </ul>
      </section>

      <section tabIndex={-1} id="topic-3">
        <h2>3. Ground Truth Data and User Responsibility</h2>
        <p>
          The accuracy of all simulation models, Monte Carlo forecasts, runway calculations, and agent collaborative
          verdicts directly depends on the inputs you provide in the Ground Truth Ledger. You acknowledge that:
        </p>
        <div>
          <div>
            <CheckCircle2 size={16} color="var(--accent)" />
            <span>
              Simulations are algorithmic models based on your historical cashflow data and chosen interest/inflation
              assumptions.
            </span>
          </div>
          <div>
            <CheckCircle2 size={16} color="var(--accent)" />
            <span>
              Market volatility, geopolitical disruptions, tax law revisions, and personal contingencies may cause
              actual outcomes to differ substantially from models.
            </span>
          </div>
          <div>
            <CheckCircle2 size={16} color="var(--accent)" />
            <span>
              You should independently consult a certified financial planner, chartered accountant, or legal counsel
              prior to executing significant financial commitments.
            </span>
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="topic-4">
        <h2>4. Intellectual Property</h2>
        <p>
          All software architecture, deterministic twin engines, multi-agent arbitration frameworks, visual designs, and
          interface assets are the exclusive intellectual property of FinTwinAI. You retain full ownership of all ground
          truth financial ledger records and uploaded statement data.
        </p>
      </section>

      <section tabIndex={-1} id="topic-5">
        <h2>5. Limitation of Liability</h2>
        <p>
          To the maximum extent permitted under applicable law, FinTwinAI, its directors, developers, and partners shall
          not be liable for any direct, indirect, incidental, punitive, or consequential damages resulting from
          investment choices, expenditure decisions, or business plans made based on the software&apos;s simulations,
          agent verdicts, or forecasts. The platform is provided strictly on an <strong>&quot;AS-IS&quot;</strong> and{' '}
          <strong>&quot;AS-AVAILABLE&quot;</strong> basis without warranties of any kind.
        </p>
      </section>

      <section tabIndex={-1} id="topic-6">
        <h2>6. Inquiries and Legal Notice</h2>
        <p>
          For questions or formal legal notices regarding these Terms of Service, contact our Legal Counsel desk at:
        </p>
        <div>
          <div>
            <strong>FinTwinAI Legal Affairs</strong>
          </div>
          <div>
            Email: <a href="mailto:legal@fintwin.ai">legal@fintwin.ai</a>
          </div>
          <div>Custom Domain: https://fintwin.ai</div>
        </div>
      </section>
    </PolicyLayout>
  );
}
