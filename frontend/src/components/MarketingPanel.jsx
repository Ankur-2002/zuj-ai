const features = [
  "Save conversations, files, and ideas into organized buckets",
  "Reference your knowledge with any AI instantly",
  "Never lose context when switching between AI tools",
  "Use Pluto, our AI that remembers everything you've saved",
];

export default function MarketingPanel() {
  return (
    <section className="marketing">
      <div className="brand">
        <Logo />
        <div>
          <span className="brand-title">AI Context Flow</span>
          <span className="brand-by">by Plurality</span>
        </div>
      </div>

      <h1 className="hero">
        Stop repeating yourself <span className="gradient-text">to AI</span>
      </h1>
      <p className="hero-sub">
        Plurality gives you one memory layer that works across ChatGPT, Claude, Gemini,
        Grok, Perplexity and everywhere else.
      </p>

      <h3 className="section-label">What you can do</h3>
      <ul className="feature-list">
        {features.map((text) => (
          <li key={text}>
            <CheckIcon />
            <span>{text}</span>
          </li>
        ))}
      </ul>

      <p className="section-label works-with">Works with</p>
      <div className="partner-logos" aria-hidden>
        <span>ChatGPT</span>
        <span>Claude</span>
        <span>Gemini</span>
        <span>Grok</span>
      </div>
    </section>
  );
}

function CheckIcon() {
  return (
    <span className="check" aria-hidden>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
        <path d="M20 6L9 17l-5-5" />
      </svg>
    </span>
  );
}

function Logo() {
  return (
    <svg className="logo" width="40" height="40" viewBox="0 0 40 40" aria-hidden>
      <polygon points="2,2 18,2 10,18" fill="#f472b6" />
      <path d="M22 2a18 18 0 0 1 18 18H22V2z" fill="#60a5fa" />
      <circle cx="10" cy="30" r="8" fill="#2dd4bf" />
      <rect x="22" y="22" width="16" height="16" rx="2" fill="#a78bfa" />
    </svg>
  );
}