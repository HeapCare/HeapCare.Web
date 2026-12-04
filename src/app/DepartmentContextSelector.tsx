import type { Department } from "../api/heapcare";

export interface DepartmentContextSelectorProps {
  departments: readonly Department[];
  selectedDepartmentId: string;
  loading: boolean;
  error?: string;
  disabled: boolean;
  onChange: (departmentId: string) => void;
}

export function DepartmentContextSelector({
  departments,
  selectedDepartmentId,
  loading,
  error = "",
  disabled,
  onChange
}: DepartmentContextSelectorProps) {
  const loadFailed = !loading && Boolean(error) && departments.length === 0;
  const unavailable = !loading && !error && departments.length === 0;
  const departmentRequired = !loading && !error && departments.length > 1 && !selectedDepartmentId;

  const helpText = departmentRequired
    ? "Choose a working department to load department-specific appointments, queue and clinical work. You can change it whenever you switch tasks."
    : "Shared context for appointments, queue, clinical work and billing. Choose a different department inside a workspace only when that task needs it.";

  return (
    <div className="context-department-control">
      <label htmlFor="department-context-select">Working department</label>
      <select
        id="department-context-select"
        value={selectedDepartmentId}
        onChange={event => onChange(event.target.value)}
        disabled={disabled || loading || loadFailed || unavailable}
        aria-describedby="department-context-help"
      >
        <option value="">
          {loading ? "Loading departments…" : loadFailed ? "Departments could not be loaded" : unavailable ? "No departments available" : "Select a department"}
        </option>
        {departments.map(department => (
          <option key={department.id} value={department.id}>
            {department.name}{department.code ? ` · ${department.code}` : ""}
          </option>
        ))}
      </select>
      <small id="department-context-help" role={departmentRequired ? "status" : undefined}>
        {helpText}
      </small>
    </div>
  );
}
