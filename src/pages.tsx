import { ToolShell } from './components/ui';
import { TOOL_COUNT } from './lib/registry';
import { APP_VERSION } from './lib/version';

/**
 * Product pages: About, Privacy, Not found.
 * Copy rule for this file: only claims that are true of this build.
 * No user counts, testimonials or ratings — Kavach has none to quote.
 */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10 first:mt-0">
      <h2 className="font-display text-[1.75rem] font-[580] tracking-[-0.01em] text-neutral-50">
        {title}
      </h2>
      <div className="mt-3 space-y-3 leading-relaxed text-neutral-400">
        {children}
      </div>
    </section>
  );
}

export function AboutPage({ onBack }: { onBack: () => void }) {
  return (
    <ToolShell
      title="About Kavach"
      description="What Kavach PDF is, who it is for, and why it is built the way it is."
      onBack={onBack}
    >
      <div className="mx-auto max-w-3xl">
        <Section title="The problem it solves">
          <p>
            Everyday document jobs — merge this PDF, shrink that scan, sign
            this form, pull the table out of a statement — usually mean
            uploading the file to a website you know nothing about, making an
            account, and hitting a paywall on the second file. The files
            people do this with are rarely harmless: bank statements, Aadhaar
            cards, offer letters, exam forms.
          </p>
          <p>
            Kavach PDF does the same jobs entirely inside your browser tab.
            There is no server behind it to upload to. You open the page, drop
            a file in, get the result back as a download, and the file never
            leaves your device. Once the page has loaded, it keeps working
            with the internet switched off.
          </p>
        </Section>

        <Section title="What is in it">
          <p>
            {TOOL_COUNT} tools in nine categories: AI tools, organising PDFs,
            converting to and from PDF, editing and annotation, security,
            image tools, automation workflows, and small utilities. The
            everyday jobs are all there — merge, split, compress, sign,
            protect, convert between PDF, Word, PowerPoint, Excel, Markdown
            and images, OCR for scanned pages, and a workflow builder that
            chains steps together so a repeated job becomes one click.
          </p>
        </Section>

        <Section title="The part built for Indian documents">
          <p>
            Before you share a document — a rent agreement, a KYC form, a
            statement sent to a landlord or an employer — it is worth checking
            what numbers are sitting in it. Kavach's AI Redaction scans a PDF
            for Aadhaar numbers, PAN, mobile numbers, email addresses, IFSC
            codes and ATM/debit/credit card numbers, and blurs them out
            permanently: the masked pages are rebuilt as images with the
            details blurred into the pixels and the underlying text removed,
            so the hidden values cannot be copied back out of the file.
          </p>
          <p>
            It is careful about what it masks. Aadhaar numbers are verified
            with their Verhoeff checksum and card numbers with the Luhn
            checksum, so a random 12-digit order reference that merely looks
            like an Aadhaar number is left alone. You review every detection
            before anything is masked.
          </p>
        </Section>

        <Section title="Who it is for">
          <p>
            Students submitting assignments, job applicants sending documents
            to employers, freelancers and small offices handling client
            paperwork — anyone who does document jobs often enough to be
            annoyed by upload-and-subscribe tools, and who would rather their
            files stayed on their own machine.
          </p>
        </Section>

        <Section title="Honest limits">
          <p>
            Running everything locally has trade-offs, and Kavach says so on
            the relevant tool pages. Office conversions approximate layout
            rather than reproducing it exactly. PDF compression rebuilds pages
            as images, so text stops being selectable. Signing places a
            signature image; it is not a cryptographic eSign. Summaries are
            extractive — the most important sentences, picked on-device — not
            written by a cloud AI model. Where a tool cannot do something
            well, it tells you instead of pretending.
          </p>
        </Section>

        <Section title="Who made it">
          <p>
            Kavach PDF is built by Nitesh Babu. It is a working product, not a
            demo: version {APP_VERSION}, with the tool count, behaviour and
            privacy claims on this site describing exactly what this build
            does.
          </p>
        </Section>
      </div>
    </ToolShell>
  );
}

export function PrivacyPage({ onBack }: { onBack: () => void }) {
  return (
    <ToolShell
      title="Privacy"
      description="Plain language, and only claims that are true of how Kavach is built."
      onBack={onBack}
    >
      <div className="mx-auto max-w-3xl">
        <Section title="Your files">
          <p>
            Of course Kavach has to open your file to edit it — that happens
            in your own browser, on your device. Files are opened and
            processed here, and never uploaded, stored or tracked: there is
            no Kavach server to upload them to, because the site is a static
            page and every tool runs in the tab. Results are handed back to
            you as downloads.
          </p>
          <p>
            You do not have to take this on trust. Open your browser's
            developer tools, watch the Network tab while you use a tool, and
            you will see no request carrying your file. Or load the page,
            switch the internet off, and keep working — the tools still run.
          </p>
        </Section>

        <Section title="Accounts, tracking and cookies">
          <p>
            There are no accounts, no sign-up, no analytics, no advertising
            and no tracking cookies. Kavach does not know who you are and has
            nowhere to store anything about you.
          </p>
          <p>
            The one unavoidable exception is true of every website: whichever
            company hosts this page will see the ordinary web request your
            browser makes to load it (including your IP address) in its server
            logs. That request contains no file and no document content —
            files never leave your device in the first place.
          </p>
        </Section>

        <Section title="What is remembered on your device">
          <p>
            A few preferences are kept in your browser's local storage, on
            your device only: tools you pin, how often you open each tool
            (used for the "Most used" list), the names — never the contents —
            of recently opened files, and workflows you save (passwords are
            never saved). Clearing your browser's site data removes all of
            it, and recent file names can be cleared from the home page.
          </p>
          <p>
            Kavach can also be installed as an app. In that case your browser
            caches the app's own files (page, scripts, icons, and the OCR
            engine after you first use it) so it works offline. Your
            documents are never part of that cache.
          </p>
        </Section>

        <Section title="The AI tools">
          <p>
            Redaction detection, OCR and summarisation run on your device.
            Translation uses Chrome's built-in on-device translator where
            your browser provides it; if it does not, the tool says so rather
            than sending your text to a translation service. No document text
            is sent to any AI service.
          </p>
        </Section>

        <Section title="Masking">
          <p>
            When Kavach masks a detail, it rebuilds the page as an image with
            the value blurred into the pixels and removes the underlying
            text, so the masked value cannot be recovered by copying text out
            of the exported file. The original file on your device is
            untouched; only the exported copy is masked.
          </p>
        </Section>
      </div>
    </ToolShell>
  );
}

export function NotFoundPage({
  onBack,
  onOpenTools,
}: {
  onBack: () => void;
  onOpenTools: () => void;
}) {
  return (
    <ToolShell
      title="Page not found"
      description="That link does not point at anything in Kavach. The tools are all still here."
      onBack={onBack}
    >
      <div className="mx-auto max-w-xl py-6 text-center">
        <p className="font-mono text-6xl font-extrabold tracking-tight text-neutral-700">
          404
        </p>
        <p className="mt-4 leading-relaxed text-neutral-400">
          Check the link, or head back and pick a tool — all {TOOL_COUNT} of
          them run right here in your browser.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3.5">
          <button onClick={onBack} className="btn-primary">
            Back to home
          </button>
          <button onClick={onOpenTools} className="btn-glass">
            Browse {TOOL_COUNT} tools
          </button>
        </div>
      </div>
    </ToolShell>
  );
}
