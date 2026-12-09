import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ApiError,
  getCurrentUserStaffContext,
  listAppointments,
  type Appointment
} from "../../api/heapcare";

interface MyAppointmentsPreviewProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  departmentId: string;
  departmentName: string;
  businessDate: string;
  timeZoneId: string;
  isActive: boolean;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) {
    return "Your staff profile is not linked to this account yet. Ask an authorized hospital administrator to complete the identity-link process.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "This membership cannot read assigned appointments in the selected hospital and department.";
  }
  return error instanceof Error ? error.message : "Your assigned appointments could not be loaded. Try again.";
}

function formatTime(value: string, timeZoneId: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: timeZoneId || "UTC"
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(date);
  }
}

function displayStatus(status: string): string {
  if (status === "NoShow") return "No-show";
  return status.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

export function MyAppointmentsPreview({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  departmentId,
  departmentName,
  businessDate,
  timeZoneId,
  isActive
}: MyAppointmentsPreviewProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [retryableError, setRetryableError] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    let active = true;

    setAppointments([]);
    setTotalCount(0);
    setError("");
    setRetryableError(false);
    setMessage("");

    if (!isActive) {
      setLoading(false);
      return () => { active = false; };
    }

    if (!departmentId || !businessDate) {
      setLoading(false);
      setMessage("Choose a department and date to see your assigned appointments.");
      return () => { active = false; };
    }

    setLoading(true);
    getCurrentUserStaffContext(baseUrl, accessToken, tenantId)
      .then(context => {
        if (!active) return null;

        const hasEffectiveAssignment = context.assignments.some(assignment =>
          assignment.hospitalId === hospitalId &&
          (assignment.departmentId === null || assignment.departmentId === departmentId) &&
          assignment.effectiveFrom <= businessDate &&
          (!assignment.effectiveTo || assignment.effectiveTo >= businessDate)
        );

        if (!hasEffectiveAssignment) {
          setMessage("No active staff assignment matches the selected hospital, department and date.");
          return null;
        }

        return listAppointments(
          baseUrl,
          accessToken,
          tenantId,
          hospitalId,
          departmentId,
          businessDate,
          businessDate,
          "Booked",
          context.staffProfileId
        );
      })
      .then(page => {
        if (!active || !page) return;
        const ordered = [...page.items].sort((left, right) =>
          Date.parse(left.slotStartsAtUtc) - Date.parse(right.slotStartsAtUtc)
        );
        setAppointments(ordered);
        setTotalCount(page.totalCount);
        if (page.totalCount === 0) {
          setMessage("No booked appointments are assigned to you for this department and date.");
        }
      })
      .catch(cause => {
        if (active) {
          setError(errorMessage(cause));
          setRetryableError(!(cause instanceof ApiError && (cause.status === 403 || cause.status === 404)));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, departmentId, businessDate, isActive, retryVersion]);

  return (
    <section className="overview-work-panel" aria-labelledby="clinical-my-appointments-title" aria-busy={loading}>
      <section className="overview-work-card">
        <header>
          <h4 id="clinical-my-appointments-title">My booked appointments</h4>
          <Link to="/appointment-management#appointment-management">Open appointment schedule</Link>
        </header>
        <p className="overview-work-message">
          {departmentName || "Selected department"} · {businessDate || "Date not selected"}.
          Only appointments linked to your staff profile and an active assignment are included. This personal list is separate from the full department worklist. Patient names and identifiers are not shown in this preview.
        </p>
        {loading && <p className="overview-work-message" role="status">Loading your assigned appointments…</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        {error && retryableError && !loading && <button type="button" className="clinical-secondary" onClick={() => setRetryVersion(current => current + 1)}>Try again</button>}
        {!loading && message && <p className="overview-work-message" role="status">{message}</p>}
        {appointments.length > 0 && (
          <>
            <ul aria-label="Your assigned booked appointments">
              {appointments.slice(0, 5).map(appointment => (
                <li key={appointment.id}>
                  <strong>{formatTime(appointment.slotStartsAtUtc, timeZoneId)}</strong>
                  <span>{displayStatus(appointment.status)}</span>
                </li>
              ))}
            </ul>
            <small role="status" aria-live="polite" aria-atomic="true">
              Showing {Math.min(appointments.length, 5)} of {totalCount} assigned appointment(s).
              Open the schedule to review the full list.
            </small>
          </>
        )}
      </section>
    </section>
  );
}
