import { FEATURES } from '../config/features';
import { getDailyFact, getRaagOfTheHour } from './content';

type WelcomeScreenProps = {
  onStart: () => void;
};

export function WelcomeScreen({ onStart }: WelcomeScreenProps) {
  const hour = new Date().getHours();
  const raagOfHour = getRaagOfTheHour(hour);
  const dailyFact = FEATURES.dailyFacts ? getDailyFact(new Date()) : null;

  return (
    <section className="rr-welcome" aria-label="Welcome">
      <h1 className="rr-heading rr-welcome__title">Raag Rang</h1>
      <p className="rr-welcome__subtitle">paint what you sing</p>
      <button
        type="button"
        className="rr-btn rr-btn--primary"
        onClick={onStart}
      >
        Start
      </button>

      {FEATURES.dailyFacts && (
        <div className="rr-welcome__cards">
          <article className="rr-panel rr-welcome__card">
            <span style={{ fontSize: '0.82rem', opacity: 0.75 }}>
              Raag of the hour ({raagOfHour.note})
            </span>
            <strong className="rr-heading" style={{ fontSize: '1.15rem' }}>
              {raagOfHour.raag}
            </strong>
          </article>

          <article className="rr-panel rr-welcome__card">
            <span style={{ fontSize: '0.82rem', opacity: 0.75 }}>
              Did you know?
            </span>
            <p style={{ margin: 0, fontSize: '0.95rem' }}>
              {dailyFact
                ? dailyFact.text_en
                : 'Verified musical notes coming soon.'}
            </p>
          </article>
        </div>
      )}
    </section>
  );
}
