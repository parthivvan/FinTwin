import { Shield, Lock, EyeOff, Database, CheckCircle2 } from 'lucide-react';
import PolicyLayout from '../components/PolicyLayout';

export default function PrivacyPage() {
  return (
    <PolicyLayout
      title="Privacy Policy"
      icon={Shield}
      contents={[
        '1. Information We Collect',
        '2. How We Process Your Financial Data',
        '3. Security and Encryption Standards',
        '4. Your Data Rights and Export Options',
        '5. Contact and Governance',
      ]}
    >
      <p>
        At FinTwinAI (<strong>&quot;fintwin.ai&quot;</strong>), we prioritize the strict confidentiality and
        cryptographic integrity of your personal financial records. This Privacy Policy details how our digital
        financial twin platform collects, processes, and protects your data across deterministic simulation models,
        offline ledgers, and multi-agent systems.
      </p>

      <div className="policy-summary">
        <div>
          <div>
            <Lock size={16} />
            <span>Zero Model Training</span>
          </div>
          <p>
            Your financial statements and cashflow data are never utilized to train foundation models or public LLMs.
          </p>
        </div>

        <div>
          <div>
            <Database size={16} />
            <span>Local Client Sovereignty</span>
          </div>
          <p>
            Signed-in records and saved decisions are stored by the configured backend. Hosted narration is optional and
            may send financial context to Groq.
          </p>
        </div>

        <div>
          <div>
            <EyeOff size={16} />
            <span>No Third-Party Brokers</span>
          </div>
          <p>We never sell, rent, monetize, or transmit your transaction ledgers to advertisers or credit bureaus.</p>
        </div>
      </div>

      <section tabIndex={-1} id="topic-1">
        <h2>1. Information We Collect</h2>
        <p>FinTwinAI operates on a minimal collection paradigm necessary to calibrate your financial digital twin:</p>
        <ul>
          <li>
            <strong>Account Credentials:</strong> Email address and encrypted password hash for session authentication.
          </li>
          <li>
            <strong>Ground Truth Ledger Data:</strong> Monthly income, living outflows, EMI debt obligations, active
            investments, and liquid savings manually entered or parsed from bank statement uploads.
          </li>
          <li>
            <strong>Simulation Parameters:</strong> What-if sandbox inputs including tenure adjustments, inflation
            rates, interest shocks, and milestone targets.
          </li>
          <li>
            <strong>Diagnostic Telemetry:</strong> Anonymized HTTP error codes and performance metrics for backend
            calibration reliability.
          </li>
        </ul>
      </section>

      <section tabIndex={-1} id="topic-2">
        <h2>2. How We Process Your Financial Data</h2>
        <p>All analytics in FinTwinAI are deterministic and privacy-preserving:</p>
        <ul>
          <li>
            <strong>Deterministic Mathematical Modeling:</strong> Cashflow physiology, debt-to-income (DTI) ratios,
            emergency runway multipliers, and Monte Carlo scenario projections are computed through deterministic
            equations with mathematical explanations.
          </li>
          <li>
            <strong>Multi-Agent Hub Queries:</strong> Inquiries sent to the 4 specialized agents (Spending, Investment,
            Risk, and Goal) are processed via isolated tenant sessions without retaining persistent conversational
            memory across tenants.
          </li>
          <li>
            <strong>Statement uploads:</strong> FinTwin processes PDF, CSV and Excel files on its server to extract
            transactions. Some formats use temporary files during processing. The Records page keeps the last successful
            file password in memory and sends it with later uploads of the same type. Use the Forget button or leave
            Records to clear it.
          </li>
        </ul>
      </section>

      <section tabIndex={-1} id="topic-3">
        <h2>3. Security and Encryption Standards</h2>
        <p>Processing depends on how this installation is configured.</p>
        <div>
          <div>
            <CheckCircle2 size={16} color="var(--accent)" />
            <span>
              <strong>Transport Security:</strong> Local installations use loopback HTTP. Network deployments require an
              HTTPS reverse proxy.
            </span>
          </div>
          <div>
            <CheckCircle2 size={16} color="var(--accent)" />
            <span>
              <strong>Client-Side Isolation:</strong> Demo and guest calibration states run entirely in your local
              browser sandbox without server persistence.
            </span>
          </div>
          <div>
            <CheckCircle2 size={16} color="var(--accent)" />
            <span>
              <strong>Token Authentication:</strong> JWT bearer tokens are signed with cryptographically secure
              algorithms and time-bounded lifespans.
            </span>
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="topic-4">
        <h2>4. Your Data Rights and Export Options</h2>
        <p>You maintain full sovereignty over your digital twin records at all times:</p>
        <ul>
          <li>
            <strong>Right of Access & Export:</strong> Export your full Ground Truth Ledger as CSV or JSON from the
            Records module at any time.
          </li>
          <li>
            <strong>Right of Rectification:</strong> Edit or recalibrate past monthly entries directly within the Ground
            Truth Ledger.
          </li>
          <li>
            <strong>Right of Erasure:</strong> Signing out clears the browser session. Contact the installation owner
            about stored records and backup retention.
          </li>
        </ul>
      </section>

      <section tabIndex={-1} id="topic-5">
        <h2>5. Contact and Governance</h2>
        <p>
          For questions or requests regarding this Privacy Policy or FinTwinAI data practices, contact our Data
          Governance desk at:
        </p>
        <div>
          <div>
            <strong>FinTwinAI Data Governance</strong>
          </div>
          <div>
            Email: <a href="mailto:privacy@fintwin.ai">privacy@fintwin.ai</a>
          </div>
          <div>Custom Domain: https://fintwin.ai</div>
        </div>
      </section>
    </PolicyLayout>
  );
}
