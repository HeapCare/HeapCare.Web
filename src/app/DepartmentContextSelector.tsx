import type { Department } from "../api/heapcare";

export interface DepartmentContextSelectorProps {
  departments: readonly Department[];
  selectedDepartmentId: string;
  loading: boolean;
  disabled: boolean;
  onChange: (departmentId: string) => void;
}

export function DepartmentContextSelector({
  departments,
  selectedDepartmentId,
  loading,
  disabled,
  onChange
}: DepartmentContextSelectorProps) {
  const unavailable = !loading && departments.length === 0;

  return (
    <div className="context-department-control">
      <label htmlFor="department-context-select">Working department</label>
      <select
        id="department-context-select"
        value={selectedDepartmentId}
        onChange={event => onChange(event.target.value)}
        disabled={disabled || loading || unavailable}
        aria-describedby="department-context-help"
      >
        <option value="">
          {loading ? "Loading departments…" : unavailable ? "No departments available" : "Select a department"}
        </option>
        {departments.map(department => (
          <option key={department.id} value={department.id}>
            {department.name}{department.code ? ` · ${department.code}` : ""}
          </option>
        ))}
      </select>
      <small id="department-context-help">
        Shared context for appointments, queue, clinical work and billing. Choose a different department inside a workspace only when that task needs it.
      </small>
    </div>
  );
}
