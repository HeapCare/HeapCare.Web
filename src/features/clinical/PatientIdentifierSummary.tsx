import { useEffect, useState } from "react";
import { ApiError, listPatientIdentifiers, type PatientIdentifier } from "../../api/heapcare";

interface PatientIdentifierSummaryProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  patientId: string;
  permissions: string[];
}

export function PatientIdentifierSummary({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  patientId,
  permissions
}: PatientIdentifierSummaryProps) {
  const canReadIdentifiers = permissions.includes("patient.identifier.read");
  const [identifiers, setIdentifiers] = useState<PatientIdentifier[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    if (!canReadIdentifiers || !baseUrl.trim() || !accessToken.trim() ||
      !tenantId.trim() || !hospitalId.trim() || !patientId.trim()) {
      setIdentifiers([]);
      setLoading(false);
      setError("");
      return;
    }

    let active = true;
    setIdentifiers([]);
    setLoading(true);
    setError("");

    listPatientIdentifiers(baseUrl, accessToken, tenantId, hospitalId, patientId)
      .then(result => {
        if (!active) return;
        if (result.some(item => item.patientId !== patientId || item.hospitalId !== hospitalId)) {
          setError("Hospital identifiers did not match the selected patient context.");
          return;
        }
        // Only the currently defined Medical Record Number type belongs in this clinical identity cue.
        // Other identifier types remain hidden even if the API later supports them.
        setIdentifiers(result.filter(item => item.typeCode === "MRN"));
      })
      .catch(reason => {
        if (!active) return;
        setError(reason instanceof ApiError && (reason.status === 403 || reason.status === 404)
          ? "Hospital identifiers are not available in this access scope."
          : "Hospital identifiers could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [baseUrl, accessToken, tenantId, hospitalId, patientId, canReadIdentifiers, retryVersion]);

  if (!canReadIdentifiers) return null;

  return (
    <div className="clinical-patient-identifiers" role="group" aria-label="Hospital patient identifiers" aria-live="polite">
      <span className="clinical-patient-identifiers-label">Hospital identifiers</span>
      {loading && <span role="status">Checking authorized identifiers…</span>}
      {!loading && error && (
        <>
          <span role="alert">{error}</span>
          <button type="button" onClick={() => setRetryVersion(value => value + 1)}>Retry identifier lookup</button>
        </>
      )}
      {!loading && !error && identifiers.length === 0 && (
        <span>No hospital medical record number is assigned to this registration.</span>
      )}
      {!loading && !error && identifiers.map(identifier => (
        <span className="clinical-patient-identifier" key={identifier.id}>
          <strong>Medical record number</strong>: {identifier.value}
        </span>
      ))}
    </div>
  );
}
