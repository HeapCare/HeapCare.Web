import { useState } from "react";
import "./SyntheticDiagnosisCatalogueDemo.css";

type SyntheticDiagnosisFixture = {
  id: string;
  label: string;
};

const fixtures: readonly SyntheticDiagnosisFixture[] = [
  { id: "SYN-DX-0001", label: "Synthetic test concept 0001" },
  { id: "SYN-DX-0002", label: "Synthetic test concept 0002" },
  { id: "SYN-DX-0003", label: "Synthetic test concept 0003" },
  { id: "SYN-DX-0004", label: "Synthetic test concept 0004" }
];

export function isSyntheticDiagnosisDemoEnabled(environment: { DEV: boolean; MODE: string }): boolean {
  return environment.DEV && (environment.MODE === "development" || environment.MODE === "test");
}

export function SyntheticDiagnosisCatalogueDemo() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SyntheticDiagnosisFixture | null>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const results = fixtures.filter(fixture =>
    !normalizedQuery ||
    fixture.id.toLocaleLowerCase().includes(normalizedQuery) ||
    fixture.label.toLocaleLowerCase().includes(normalizedQuery)
  );

  return (
    <aside className="synthetic-diagnosis-demo" role="complementary" aria-labelledby="synthetic-diagnosis-demo-title" data-testid="synthetic-diagnosis-demo">
      <div className="synthetic-diagnosis-demo-heading">
        <div>
          <p className="synthetic-diagnosis-demo-eyebrow">DEVELOPMENT / CI FIXTURE ONLY</p>
          <h3 id="synthetic-diagnosis-demo-title">Synthetic diagnosis catalogue sandbox</h3>
        </div>
        <strong className="synthetic-diagnosis-demo-warning">SYNTHETIC — NOT A VALID CLINICAL DIAGNOSIS</strong>
      </div>
      <p className="synthetic-diagnosis-demo-description">
        This isolated demonstration uses invented fixture labels only. It does not call an API, persist data,
        load patient details or attach a selection to a patient or real encounter.
      </p>
      <p className="synthetic-diagnosis-demo-reference">
        <strong>Sandbox reference:</strong> SYN-ENC-0001 (synthetic only; not a real encounter).
      </p>
      <div className="synthetic-diagnosis-demo-search">
        <label htmlFor="synthetic-diagnosis-demo-query">Search synthetic fixtures</label>
        <input
          id="synthetic-diagnosis-demo-query"
          type="search"
          value={query}
          maxLength={80}
          autoComplete="off"
          onChange={event => setQuery(event.target.value)}
          placeholder="Search by synthetic ID or label"
        />
      </div>
      {results.length > 0 ? (
        <ul className="synthetic-diagnosis-demo-results" aria-label="Synthetic fixture results">
          {results.map(fixture => (
            <li key={fixture.id}>
              <button
                type="button"
                aria-pressed={selected?.id === fixture.id}
                onClick={() => setSelected(fixture)}
              >
                <span>{fixture.id}</span>
                <span>{fixture.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="synthetic-diagnosis-demo-empty" role="status">No synthetic fixture matches this search.</p>
      )}
      <div className="synthetic-diagnosis-demo-selection">
        <p role="status" aria-live="polite" aria-atomic="true">
          {selected
            ? `${selected.id} selected for this isolated synthetic sandbox only.`
            : "No synthetic fixture selected."}
        </p>
        {selected && (
          <button type="button" className="synthetic-diagnosis-demo-clear" onClick={() => setSelected(null)}>
            Clear synthetic selection
          </button>
        )}
      </div>
    </aside>
  );
}
