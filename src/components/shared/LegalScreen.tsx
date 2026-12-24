import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { useBackClose } from "../../hooks/shared/useBackClose";
import {
  LEGAL_DOCS,
  LEGAL_UPDATED,
  type LegalDocId
} from "../../services/app/legalContent";

interface Props {
  start: LegalDocId;
  onClose: () => void;
}

/** Full-screen Privacy Policy and Terms & Conditions. */
export default function LegalScreen({ start, onClose }: Props) {
  const [id, setId] = useState<LegalDocId>(start);
  const rootRef = useRef<HTMLDivElement>(null);
  const doc = LEGAL_DOCS[id];

  useBackClose(true, onClose);

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    rootRef.current?.scrollTo({ top: 0 });
  }, [id]);

  return createPortal(
    <div
      ref={rootRef}
      className="legal-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-title"
      tabIndex={-1}
    >
      <header className="legal-bar">
        <button type="button" className="legal-back" onClick={onClose} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <h1 id="legal-title">{doc.title}</h1>
      </header>

      <div className="legal-tabs" role="group" aria-label="Legal documents">
        {Object.values(LEGAL_DOCS).map(item => (
          <button
            type="button"
            key={item.id}
            className={id === item.id ? "active" : ""}
            aria-pressed={id === item.id}
            onClick={() => setId(item.id)}
          >
            {item.tab}
          </button>
        ))}
      </div>

      <article className="legal-body">
        <p className="legal-updated">Last updated {LEGAL_UPDATED}</p>
        {doc.sections.map(section => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.body.some(line => line.startsWith("- ")) ? (
              <ul>
                {section.body.map(line => (
                  <li key={line}>{line.replace(/^- /, "")}</li>
                ))}
              </ul>
            ) : (
              section.body.map(line => <p key={line}>{line}</p>)
            )}
          </section>
        ))}
      </article>
    </div>,
    document.body
  );
}
