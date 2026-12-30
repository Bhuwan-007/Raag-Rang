import { useState } from 'react';

export type FinishScreenProps = {
  previewUrl: string | null;
  raagLabel: string;
  onDownloadPng: (signature: string) => Promise<void>;
  onSingAgain: () => void;
};

export function FinishScreen({
  previewUrl,
  raagLabel,
  onDownloadPng,
  onSingAgain,
}: FinishScreenProps) {
  const [signature, setSignature] = useState('');
  const [exporting, setExporting] = useState(false);

  const handleDownload = async () => {
    setExporting(true);
    try {
      await onDownloadPng(signature);
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="rr-finish" aria-label="Finished painting">
      {previewUrl && (
        <img
          src={previewUrl}
          alt="Your finished Raag Rang painting"
          className="rr-finish__preview"
        />
      )}

      <div className="rr-finish__meta">
        <span className="rr-heading" style={{ fontSize: '1.15rem' }}>
          {raagLabel}
        </span>
        <input
          type="text"
          aria-label="Signature"
          placeholder="Signature (optional)"
          className="rr-input"
          value={signature}
          onChange={(e) => setSignature(e.target.value)}
        />
      </div>

      <div className="rr-finish__actions">
        <button
          type="button"
          className="rr-btn rr-btn--primary"
          disabled={exporting}
          onClick={() => void handleDownload()}
        >
          {exporting ? 'Preparing PNG…' : 'Download PNG'}
        </button>
        <button type="button" className="rr-btn" onClick={onSingAgain}>
          Sing again
        </button>
      </div>
    </section>
  );
}
