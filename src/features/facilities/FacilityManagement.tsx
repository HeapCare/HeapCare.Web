import { useEffect, useRef, useState } from "react";
import { FacilitySiteRegistry } from "./FacilitySiteRegistry";
import { HospitalAssetInventory } from "./HospitalAssetInventory";
import type { FormEvent } from "react";
import {
  ApiError,
  createBed,
  createDepartment,
  createHospital,
  createRoom,
  createWard,
  deleteBed,
  deleteDepartment,
  deleteHospital,
  deleteRoom,
  deleteWard,
  listBeds,
  listRooms,
  listWards,
  updateBed,
  updateDepartment,
  updateHospital,
  updateRoom,
  updateWard
} from "../../api/heapcare";
import type { Bed, Department, Hospital, OrganizationScope, Room, Ward } from "../../api/heapcare";

type DeleteKind = "hospital" | "department" | "ward" | "room" | "bed";
type DeleteTarget = { kind: DeleteKind; id: string; label: string };
const FACILITY_COLLECTION_PAGE_SIZE = 100;

function appendUniqueById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const ids = new Set(current.map(item => item.id));
  return [...current, ...incoming.filter(item => !ids.has(item.id))];
}

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospital: Hospital | undefined;
  departments: Department[];
  departmentsLoading: boolean;
  permissions: string[];
  scopes: OrganizationScope[];
  canReadSiteRegistry?: boolean;
  canWriteSiteRegistry?: boolean;
  canReadAssets?: boolean;
  canManageAssets?: boolean;
  canReadAssetServiceHistory?: boolean;
  canRecordAssetServiceHistory?: boolean;
  onRefreshHospitals: (preferredHospitalId?: string) => Promise<void>;
  onRefreshDepartments: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "This operation conflicts with an existing record or current state. Refresh and review the affected records before trying again.";
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "The facility request could not be completed. Try again.";
}

export function FacilityManagement({
  baseUrl, accessToken, tenantId, hospital, departments, departmentsLoading, permissions, scopes,
  canReadSiteRegistry = false, canWriteSiteRegistry = false,
  canReadAssets = false, canManageAssets = false,
  canReadAssetServiceHistory = false, canRecordAssetServiceHistory = false,
  onRefreshHospitals, onRefreshDepartments, onBusyChange
}: Props) {
  const [departmentId, setDepartmentId] = useState("");
  const [wardId, setWardId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [wards, setWards] = useState<Ward[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [wardsPage, setWardsPage] = useState(1);
  const [roomsPage, setRoomsPage] = useState(1);
  const [bedsPage, setBedsPage] = useState(1);
  const [wardsTotalCount, setWardsTotalCount] = useState(0);
  const [roomsTotalCount, setRoomsTotalCount] = useState(0);
  const [bedsTotalCount, setBedsTotalCount] = useState(0);
  const [wardsLoading, setWardsLoading] = useState(false);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [bedsLoading, setBedsLoading] = useState(false);
  const [wardsLoadingMore, setWardsLoadingMore] = useState(false);
  const [roomsLoadingMore, setRoomsLoadingMore] = useState(false);
  const [bedsLoadingMore, setBedsLoadingMore] = useState(false);
  const wardsRequestVersion = useRef(0);
  const roomsRequestVersion = useRef(0);
  const bedsRequestVersion = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const [newHospitalName, setNewHospitalName] = useState("");
  const [newHospitalCode, setNewHospitalCode] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [hospitalCode, setHospitalCode] = useState("");
  const [editingHospital, setEditingHospital] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState("");
  const [newDepartmentCode, setNewDepartmentCode] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");
  const [editingDepartment, setEditingDepartment] = useState(false);
  const [newWardName, setNewWardName] = useState("");
  const [wardName, setWardName] = useState("");
  const [editingWard, setEditingWard] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [roomName, setRoomName] = useState("");
  const [editingRoom, setEditingRoom] = useState(false);
  const [newBedNumber, setNewBedNumber] = useState("");
  const [newBedActive, setNewBedActive] = useState(true);
  const [editingBedId, setEditingBedId] = useState("");
  const [bedNumber, setBedNumber] = useState("");
  const [bedActive, setBedActive] = useState(true);

  const canWrite = permissions.includes("facility.write");
  const canDelete = permissions.includes("facility.delete");
  const tenantWide = scopes.some(scope => scope.scopeType === "Tenant");
  const canManageHospital = canWrite && !!hospital &&
    (tenantWide || scopes.some(scope => scope.scopeType === "Hospital" && scope.hospitalId === hospital.id));
  const canCreateHospital = canWrite && tenantWide;
  const department = departments.find(item => item.id === departmentId);
  const ward = wards.find(item => item.id === wardId);
  const room = rooms.find(item => item.id === roomId);

  const facilitySetupSteps = [
    {
      title: "Hospital",
      state: hospital ? "selected" : "waiting",
      status: hospital ? "Selected" : "Select hospital",
      description: hospital
        ? `${hospital.name} is the active hospital context for this structure.`
        : canCreateHospital
          ? "Select an accessible hospital above, or create the first hospital for this tenant."
          : "Choose an accessible hospital in the shared workspace context. Ask a tenant-wide facility administrator if none is available."
    },
    {
      title: "Department",
      state: department ? "selected" : hospital && departments.length > 0 ? "next" : "waiting",
      status: department ? "Selected" : departmentsLoading ? "Loading" : departments.length > 0 ? "Next step" : "Waiting",
      description: departmentsLoading
        ? "Loading departments for the active hospital."
        : department
          ? `Selected: ${department.name}. Wards are loaded within this department.`
          : !hospital
            ? "Select a hospital before choosing its departments."
            : departments.length > 0
              ? "Choose a department to load its wards and continue down the hierarchy."
              : canManageHospital
                ? "No departments are visible in this hospital context. Create one only if this hospital uses department-based services."
                : "No departments are visible in this scope. Ask an authorized facility administrator to check the hospital setup or your access."
    },
    {
      title: "Ward",
      state: ward ? "selected" : department && wards.length > 0 ? "next" : "optional",
      status: ward ? "Selected" : !department ? "Waiting" : wardsLoading ? "Loading" : wards.length > 0 ? "Next step" : "Optional",
      description: !department
        ? "Choose a department first to view its wards."
        : wardsLoading
          ? "Loading wards for the selected department."
          : ward
            ? `Selected: ${ward.name}. Rooms are loaded within this ward.`
            : wards.length > 0
              ? "Choose a ward to load its rooms."
              : "No wards are visible for this department. Add a ward only when this department uses ward-based locations."
    },
    {
      title: "Room",
      state: room ? "selected" : ward && rooms.length > 0 ? "next" : "optional",
      status: room ? "Selected" : !ward ? "Waiting" : roomsLoading ? "Loading" : rooms.length > 0 ? "Next step" : "Optional",
      description: !ward
        ? "Choose a ward first to view its rooms."
        : roomsLoading
          ? "Loading rooms for the selected ward."
          : room
            ? `Selected: ${room.name}. Bed records are loaded within this room.`
            : rooms.length > 0
              ? "Choose a room to view its bed records."
              : "No rooms are visible for this ward. Add rooms only when the ward organizes locations this way."
    },
    {
      title: "Bed records",
      state: beds.length > 0 ? "selected" : "optional",
      status: !room ? "Waiting" : bedsLoading ? "Loading" : beds.length > 0 ? `${beds.length} listed` : "Optional",
      description: !room
        ? "Choose a room first to view its bed records."
        : bedsLoading
          ? "Loading bed records for the selected room."
          : beds.length > 0
            ? `${beds.length} bed record(s) are listed for this room.`
            : "No bed records are listed for this room. Add identifiers only when this room manages bed inventory."
    }
  ] as const;

  function setMutationBusy(value: boolean) {
    setBusy(value);
    onBusyChange(value);
  }

  useEffect(() => {
    setDepartmentId(current => departments.some(item => item.id === current)
      ? current : departments.length === 1 ? departments[0].id : "");
    setWardId("");
    setRoomId("");
    setWards([]);
    setRooms([]);
    setBeds([]);
    setWardsPage(1); setRoomsPage(1); setBedsPage(1);
    setWardsTotalCount(0); setRoomsTotalCount(0); setBedsTotalCount(0);
    setWardsLoadingMore(false); setRoomsLoadingMore(false); setBedsLoadingMore(false);
  }, [hospital?.id, departments]);

  useEffect(() => {
    setHospitalName(hospital?.name ?? "");
    setHospitalCode(hospital?.code ?? "");
    setEditingHospital(false);
  }, [hospital?.id, hospital?.name, hospital?.code]);

  useEffect(() => {
    if (!departmentId) {
      wardsRequestVersion.current++;
      setWards([]); setWardId(""); setRooms([]); setRoomId(""); setBeds([]);
      setWardsPage(1); setWardsTotalCount(0); setWardsLoading(false); setWardsLoadingMore(false);
      return;
    }
    let active = true;
    const requestVersion = ++wardsRequestVersion.current;
    setError("");
    setWards([]); setWardId(""); setRooms([]); setRoomId(""); setBeds([]);
    setWardsPage(1); setWardsTotalCount(0); setWardsLoadingMore(false);
    setWardsLoading(true);
    listWards(baseUrl, accessToken, tenantId, departmentId, 1, FACILITY_COLLECTION_PAGE_SIZE)
      .then(page => {
        if (!active || requestVersion !== wardsRequestVersion.current) return;
        setWards(page.items);
        setWardsPage(page.page);
        setWardsTotalCount(page.totalCount);
        setWardId(current => page.items.some(item => item.id === current)
          ? current : page.totalCount === 1 ? page.items[0]?.id ?? "" : "");
      })
      .catch(cause => { if (active && requestVersion === wardsRequestVersion.current) setError(getErrorMessage(cause)); })
      .finally(() => { if (active && requestVersion === wardsRequestVersion.current) setWardsLoading(false); });
    return () => { active = false; if (wardsRequestVersion.current === requestVersion) wardsRequestVersion.current++; };
  }, [baseUrl, accessToken, tenantId, departmentId]);

  useEffect(() => {
    if (!wardId) {
      roomsRequestVersion.current++;
      setRooms([]); setRoomId(""); setBeds([]);
      setRoomsPage(1); setRoomsTotalCount(0); setRoomsLoading(false); setRoomsLoadingMore(false);
      return;
    }
    let active = true;
    const requestVersion = ++roomsRequestVersion.current;
    setError("");
    setRooms([]); setRoomId(""); setBeds([]);
    setRoomsPage(1); setRoomsTotalCount(0); setRoomsLoadingMore(false);
    setRoomsLoading(true);
    listRooms(baseUrl, accessToken, tenantId, wardId, 1, FACILITY_COLLECTION_PAGE_SIZE)
      .then(page => {
        if (!active || requestVersion !== roomsRequestVersion.current) return;
        setRooms(page.items);
        setRoomsPage(page.page);
        setRoomsTotalCount(page.totalCount);
        setRoomId(current => page.items.some(item => item.id === current)
          ? current : page.totalCount === 1 ? page.items[0]?.id ?? "" : "");
      })
      .catch(cause => { if (active && requestVersion === roomsRequestVersion.current) setError(getErrorMessage(cause)); })
      .finally(() => { if (active && requestVersion === roomsRequestVersion.current) setRoomsLoading(false); });
    return () => { active = false; if (roomsRequestVersion.current === requestVersion) roomsRequestVersion.current++; };
  }, [baseUrl, accessToken, tenantId, wardId]);

  useEffect(() => {
    if (!roomId) {
      bedsRequestVersion.current++;
      setBeds([]); setBedsPage(1); setBedsTotalCount(0); setBedsLoading(false); setBedsLoadingMore(false);
      return;
    }
    let active = true;
    const requestVersion = ++bedsRequestVersion.current;
    setBeds([]); setBedsPage(1); setBedsTotalCount(0); setBedsLoadingMore(false);
    setBedsLoading(true);
    listBeds(baseUrl, accessToken, tenantId, roomId, 1, FACILITY_COLLECTION_PAGE_SIZE)
      .then(page => {
        if (!active || requestVersion !== bedsRequestVersion.current) return;
        setBeds(page.items);
        setBedsPage(page.page);
        setBedsTotalCount(page.totalCount);
      })
      .catch(cause => { if (active && requestVersion === bedsRequestVersion.current) setError(getErrorMessage(cause)); })
      .finally(() => { if (active && requestVersion === bedsRequestVersion.current) setBedsLoading(false); });
    return () => { active = false; if (bedsRequestVersion.current === requestVersion) bedsRequestVersion.current++; };
  }, [baseUrl, accessToken, tenantId, roomId]);

  async function loadMoreWards() {
    if (!departmentId || wardsLoadingMore || wards.length >= wardsTotalCount) return;
    const parentId = departmentId;
    const requestVersion = wardsRequestVersion.current;
    const nextPage = wardsPage + 1;
    setWardsLoadingMore(true);
    try {
      const page = await listWards(baseUrl, accessToken, tenantId, parentId, nextPage, FACILITY_COLLECTION_PAGE_SIZE);
      if (requestVersion !== wardsRequestVersion.current) return;
      setWards(current => appendUniqueById(current, page.items));
      setWardsPage(page.page);
      setWardsTotalCount(page.totalCount);
    } catch (cause) {
      if (requestVersion === wardsRequestVersion.current) setError(getErrorMessage(cause));
    } finally {
      if (requestVersion === wardsRequestVersion.current) setWardsLoadingMore(false);
    }
  }

  async function loadMoreRooms() {
    if (!wardId || roomsLoadingMore || rooms.length >= roomsTotalCount) return;
    const parentId = wardId;
    const requestVersion = roomsRequestVersion.current;
    const nextPage = roomsPage + 1;
    setRoomsLoadingMore(true);
    try {
      const page = await listRooms(baseUrl, accessToken, tenantId, parentId, nextPage, FACILITY_COLLECTION_PAGE_SIZE);
      if (requestVersion !== roomsRequestVersion.current) return;
      setRooms(current => appendUniqueById(current, page.items));
      setRoomsPage(page.page);
      setRoomsTotalCount(page.totalCount);
    } catch (cause) {
      if (requestVersion === roomsRequestVersion.current) setError(getErrorMessage(cause));
    } finally {
      if (requestVersion === roomsRequestVersion.current) setRoomsLoadingMore(false);
    }
  }

  async function loadMoreBeds() {
    if (!roomId || bedsLoadingMore || beds.length >= bedsTotalCount) return;
    const parentId = roomId;
    const requestVersion = bedsRequestVersion.current;
    const nextPage = bedsPage + 1;
    setBedsLoadingMore(true);
    try {
      const page = await listBeds(baseUrl, accessToken, tenantId, parentId, nextPage, FACILITY_COLLECTION_PAGE_SIZE);
      if (requestVersion !== bedsRequestVersion.current) return;
      setBeds(current => appendUniqueById(current, page.items));
      setBedsPage(page.page);
      setBedsTotalCount(page.totalCount);
    } catch (cause) {
      if (requestVersion === bedsRequestVersion.current) setError(getErrorMessage(cause));
    } finally {
      if (requestVersion === bedsRequestVersion.current) setBedsLoadingMore(false);
    }
  }

  async function mutate(action: () => Promise<void>, message: string) {
    setMutationBusy(true);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
      setDeleteTarget(null);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setMutationBusy(false);
    }
  }

  async function submitNewHospital(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreateHospital || !newHospitalName.trim()) return;
    await mutate(async () => {
      const created = await createHospital(baseUrl, accessToken, tenantId, newHospitalName.trim(), newHospitalCode.trim() || null);
      setNewHospitalName(""); setNewHospitalCode("");
      await onRefreshHospitals(created.id);
    }, "Hospital created.");
  }

  async function submitHospital(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hospital || !canManageHospital || !hospitalName.trim()) return;
    await mutate(async () => {
      await updateHospital(baseUrl, accessToken, tenantId, hospital.id, { name: hospitalName.trim(), code: hospitalCode.trim() || null });
      await onRefreshHospitals(hospital.id);
      setEditingHospital(false);
    }, "Hospital details updated.");
  }

  async function submitNewDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hospital || !canManageHospital || !newDepartmentName.trim()) return;
    await mutate(async () => {
      const created = await createDepartment(baseUrl, accessToken, tenantId, hospital.id, newDepartmentName.trim(), newDepartmentCode.trim() || null);
      setNewDepartmentName(""); setNewDepartmentCode("");
      await onRefreshDepartments();
      setDepartmentId(created.id);
    }, "Department created.");
  }

  async function submitDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hospital || !department || !canWrite || !departmentName.trim()) return;
    await mutate(async () => {
      await updateDepartment(baseUrl, accessToken, tenantId, hospital.id, department.id, { name: departmentName.trim(), code: departmentCode.trim() || null });
      await onRefreshDepartments();
      setEditingDepartment(false);
    }, "Department details updated.");
  }

  async function submitNewWard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!department || !canWrite || !newWardName.trim()) return;
    await mutate(async () => {
      const created = await createWard(baseUrl, accessToken, tenantId, department.id, newWardName.trim());
      setNewWardName("");
      setWards(items => appendUniqueById(items, [created]));
      setWardsTotalCount(total => total + 1);
      setWardId(created.id);
    }, "Ward created.");
  }

  async function submitWard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!department || !ward || !canWrite || !wardName.trim()) return;
    await mutate(async () => {
      const updated = await updateWard(baseUrl, accessToken, tenantId, department.id, ward.id, wardName.trim());
      setWards(items => items.map(item => item.id === updated.id ? updated : item));
      setEditingWard(false);
    }, "Ward details updated.");
  }

  async function submitNewRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ward || !canWrite || !newRoomName.trim()) return;
    await mutate(async () => {
      const created = await createRoom(baseUrl, accessToken, tenantId, ward.id, newRoomName.trim());
      setNewRoomName("");
      setRooms(items => appendUniqueById(items, [created]));
      setRoomsTotalCount(total => total + 1);
      setRoomId(created.id);
    }, "Room created.");
  }

  async function submitRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ward || !room || !canWrite || !roomName.trim()) return;
    await mutate(async () => {
      const updated = await updateRoom(baseUrl, accessToken, tenantId, ward.id, room.id, roomName.trim());
      setRooms(items => items.map(item => item.id === updated.id ? updated : item));
      setEditingRoom(false);
    }, "Room details updated.");
  }

  async function submitNewBed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || !canWrite || !newBedNumber.trim()) return;
    await mutate(async () => {
      const created = await createBed(baseUrl, accessToken, tenantId, room.id, { number: newBedNumber.trim(), isActive: newBedActive });
      setNewBedNumber(""); setNewBedActive(true);
      setBeds(items => appendUniqueById(items, [created]));
      setBedsTotalCount(total => total + 1);
    }, "Bed created.");
  }

  async function submitBed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || !editingBedId || !canWrite || !bedNumber.trim()) return;
    await mutate(async () => {
      const updated = await updateBed(baseUrl, accessToken, tenantId, room.id, editingBedId, { number: bedNumber.trim(), isActive: bedActive });
      setBeds(items => items.map(item => item.id === updated.id ? updated : item));
      setEditingBedId("");
    }, "Bed details updated.");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    await mutate(async () => {
      switch (target.kind) {
        case "hospital":
          await deleteHospital(baseUrl, accessToken, tenantId, target.id);
          await onRefreshHospitals();
          break;
        case "department":
          if (!hospital) return;
          await deleteDepartment(baseUrl, accessToken, tenantId, hospital.id, target.id);
          await onRefreshDepartments();
          setDepartmentId("");
          break;
        case "ward":
          if (!department) return;
          await deleteWard(baseUrl, accessToken, tenantId, department.id, target.id);
          {
            const refreshed = await listWards(baseUrl, accessToken, tenantId, department.id, 1, FACILITY_COLLECTION_PAGE_SIZE);
            setWards(refreshed.items);
            setWardsPage(refreshed.page);
            setWardsTotalCount(refreshed.totalCount);
          }
          setWardId("");
          break;
        case "room":
          if (!ward) return;
          await deleteRoom(baseUrl, accessToken, tenantId, ward.id, target.id);
          {
            const refreshed = await listRooms(baseUrl, accessToken, tenantId, ward.id, 1, FACILITY_COLLECTION_PAGE_SIZE);
            setRooms(refreshed.items);
            setRoomsPage(refreshed.page);
            setRoomsTotalCount(refreshed.totalCount);
          }
          setRoomId("");
          break;
        case "bed":
          if (!room) return;
          await deleteBed(baseUrl, accessToken, tenantId, room.id, target.id);
          {
            const refreshed = await listBeds(baseUrl, accessToken, tenantId, room.id, 1, FACILITY_COLLECTION_PAGE_SIZE);
            setBeds(refreshed.items);
            setBedsPage(refreshed.page);
            setBedsTotalCount(refreshed.totalCount);
          }
          setEditingBedId("");
          break;
      }
    }, target.label + " deleted.");
  }

  function askDelete(kind: DeleteKind, id: string, label: string) {
    setError(""); setSuccess("");
    setDeleteTarget({ kind, id, label });
  }

  return <section className="section facilities-section" id="facilities">
    <div className="section-heading"><div><label>FACILITY ADMINISTRATION</label><h2>Facility hierarchy</h2><p className="helper-text">Manage the hospital structure from hospitals through departments, wards, rooms and beds. Every change is saved by the API and remains tenant- and membership-scoped.</p></div></div>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {success && <p className="registration-success" role="status">{success}</p>}

    {canReadSiteRegistry && <FacilitySiteRegistry
      key={tenantId}
      baseUrl={baseUrl}
      accessToken={accessToken}
      tenantId={tenantId}
      canWrite={canWriteSiteRegistry}
      onBusyChange={onBusyChange}
    />}

    <section className="search-panel facility-setup-guide" role="region" aria-labelledby="facility-setup-title">
      <div className="facility-setup-heading">
        <div>
          <label>SETUP GUIDE</label>
          <h3 id="facility-setup-title">Build the hospital structure</h3>
          <p>Work from hospital to department, then add wards, rooms and bed records only where the hospital's operations need them.</p>
        </div>
      </div>
      <ol className="facility-setup-steps" aria-label="Hospital structure setup steps">
        {facilitySetupSteps.map((step,index)=>(
          <li
            className={`facility-setup-step facility-setup-step-${step.state}`}
            key={step.title}
            aria-label={`Step ${index+1}: ${step.title}. ${step.status}. ${step.description}`}
          >
            <div className="facility-setup-step-heading">
              <span className="facility-setup-step-number" aria-hidden="true">{index+1}</span>
              <strong>{step.title}</strong>
            </div>
            <span className="facility-setup-step-status">{step.status}</span>
            <p>{step.description}</p>
          </li>
        ))}
      </ol>
      <p className="facility-setup-note">
        Bed records are inventory identifiers only. They do not show current occupancy, reservation, cleanliness or clinical readiness.
      </p>
    </section>

    {hospital ? <div className="search-panel facility-hospital-card">
      <div className="facility-card-heading"><div><label>ACTIVE HOSPITAL</label><h3>{hospital.name}</h3><p>{hospital.code ? "Code · " + hospital.code : "No hospital code configured"}</p></div><span className="facility-count">{departments.length} departments</span></div>
      {canManageHospital && editingHospital ? <form className="facility-inline-form" onSubmit={submitHospital}>
        <div><label htmlFor="facility-hospital-name">Hospital name *</label><input id="facility-hospital-name" value={hospitalName} maxLength={200} onChange={event=>setHospitalName(event.target.value)} required disabled={busy}/></div>
        <div><label htmlFor="facility-hospital-code">Hospital code</label><input id="facility-hospital-code" value={hospitalCode} maxLength={50} onChange={event=>setHospitalCode(event.target.value)} disabled={busy}/></div>
        <div className="facility-form-actions"><button type="submit" disabled={busy||!hospitalName.trim()}>Save hospital</button><button type="button" className="clinical-secondary" onClick={()=>setEditingHospital(false)} disabled={busy}>Cancel</button></div>
      </form> : canManageHospital && <div className="facility-form-actions"><button type="button" className="clinical-secondary" onClick={()=>setEditingHospital(true)} disabled={busy}>Edit hospital</button>{canDelete&&<button type="button" className="queue-action-danger" onClick={()=>askDelete("hospital",hospital.id,hospital.name)} disabled={busy}>Delete hospital</button>}</div>}
    </div> : <div className="search-panel facility-hospital-empty"><h3>No hospital selected</h3><p className="inline-status">Choose an accessible hospital in the active organization context, or create the first hospital if your membership has tenant-wide facility permissions.</p></div>}

    {canCreateHospital && <div className="search-panel facility-create-hospital"><h3>Add a hospital</h3><form className="facility-inline-form" onSubmit={submitNewHospital}>
      <div><label htmlFor="facility-new-hospital-name">Hospital name *</label><input id="facility-new-hospital-name" value={newHospitalName} maxLength={200} onChange={event=>setNewHospitalName(event.target.value)} required disabled={busy}/></div>
      <div><label htmlFor="facility-new-hospital-code">Hospital code</label><input id="facility-new-hospital-code" value={newHospitalCode} maxLength={50} onChange={event=>setNewHospitalCode(event.target.value)} disabled={busy}/></div>
      <div className="facility-form-actions"><button type="submit" disabled={busy||!newHospitalName.trim()}>Create hospital</button></div>
    </form></div>}

    {hospital && (canReadAssets || canManageAssets || canReadAssetServiceHistory) && <HospitalAssetInventory
      key={`${tenantId}:${hospital.id}`}
      baseUrl={baseUrl}
      accessToken={accessToken}
      tenantId={tenantId}
      hospitalId={hospital.id}
      hospitalName={hospital.name}
      canRead={canReadAssets || canManageAssets}
      canManage={canManageAssets}
      canReadServiceHistory={canReadAssetServiceHistory}
      canRecordServiceHistory={canRecordAssetServiceHistory}
      onBusyChange={onBusyChange}
    />}

    {hospital && <div className="facility-hierarchy-grid">
      <section className="search-panel facility-level">
        <div className="facility-level-heading"><div><label>LEVEL 01</label><h3>Departments</h3></div><span>{departments.length}</span></div>
        <label htmlFor="facility-department-select">Select department</label>
        <select id="facility-department-select" value={departmentId} onChange={event=>{setDepartmentId(event.target.value);setWardId("");setRoomId("");}} disabled={departmentsLoading||departments.length===0||busy}><option value="">Choose department</option>{departments.map(item=><option key={item.id} value={item.id}>{item.name}{item.code ? " · " + item.code : ""}</option>)}</select>
        {department && <div className="facility-selected-item"><strong>{department.name}</strong><span>{department.code||"No code"}</span>{canWrite&&!editingDepartment&&<button type="button" className="clinical-secondary" onClick={()=>{setDepartmentName(department.name);setDepartmentCode(department.code??"");setEditingDepartment(true);}}>Edit</button>}{canDelete&&<button type="button" className="queue-action-danger" onClick={()=>askDelete("department",department.id,department.name)} disabled={busy}>Delete</button>}</div>}
        {editingDepartment&&department&&<form className="facility-inline-form" onSubmit={submitDepartment}><div><label htmlFor="facility-department-name">Department name *</label><input id="facility-department-name" value={departmentName} maxLength={200} onChange={event=>setDepartmentName(event.target.value)} required disabled={busy}/></div><div><label htmlFor="facility-department-code">Department code</label><input id="facility-department-code" value={departmentCode} maxLength={50} onChange={event=>setDepartmentCode(event.target.value)} disabled={busy}/></div><div className="facility-form-actions"><button type="submit" disabled={busy||!departmentName.trim()}>Save department</button><button type="button" className="clinical-secondary" onClick={()=>setEditingDepartment(false)} disabled={busy}>Cancel</button></div></form>}
        {canManageHospital&&<form className="facility-create-form" onSubmit={submitNewDepartment}><div><label htmlFor="facility-new-department-name">Add department</label><input id="facility-new-department-name" value={newDepartmentName} maxLength={200} onChange={event=>setNewDepartmentName(event.target.value)} placeholder="e.g. General Medicine" disabled={busy} required/></div><div><label htmlFor="facility-new-department-code">Department code (optional)</label><input id="facility-new-department-code" aria-label="New department code" value={newDepartmentCode} maxLength={50} onChange={event=>setNewDepartmentCode(event.target.value)} placeholder="e.g. GEN" disabled={busy}/></div><div className="facility-form-actions"><button type="submit" disabled={busy||!newDepartmentName.trim()}>Create department</button></div></form>}
        {departmentsLoading&&<p className="inline-status" role="status">Loading departments…</p>}{!departmentsLoading&&departments.length===0&&<p className="inline-status">No departments are available for this hospital.</p>}
      </section>

      <section className="search-panel facility-level">
        <div className="facility-level-heading"><div><label>LEVEL 02</label><h3>Wards</h3></div><span>{wardsTotalCount}</span></div>
        <label htmlFor="facility-ward-select">Select ward</label>
        <select id="facility-ward-select" value={wardId} onChange={event=>{setWardId(event.target.value);setRoomId("");}} disabled={!department||wardsLoading||wards.length===0||busy}><option value="">Choose ward</option>{wards.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        {wardsLoading&&<p className="inline-status" role="status">Loading wards…</p>}
        {wards.length < wardsTotalCount && <div className="facility-load-more" aria-live="polite"><span>Showing {wards.length} of {wardsTotalCount} wards</span><button type="button" className="clinical-secondary" onClick={()=>void loadMoreWards()} disabled={wardsLoadingMore||busy}>{wardsLoadingMore?"Loading more wards…":"Load more wards"}</button></div>}
        {ward&&<div className="facility-selected-item"><strong>{ward.name}</strong>{canWrite&&!editingWard&&<button type="button" className="clinical-secondary" onClick={()=>{setWardName(ward.name);setEditingWard(true);}}>Edit</button>}{canDelete&&<button type="button" className="queue-action-danger" onClick={()=>askDelete("ward",ward.id,ward.name)} disabled={busy}>Delete</button>}</div>}
        {editingWard&&ward&&<form className="facility-inline-form" onSubmit={submitWard}><div><label htmlFor="facility-ward-name">Ward name *</label><input id="facility-ward-name" value={wardName} maxLength={200} onChange={event=>setWardName(event.target.value)} required disabled={busy}/></div><div className="facility-form-actions"><button type="submit" disabled={busy||!wardName.trim()}>Save ward</button><button type="button" className="clinical-secondary" onClick={()=>setEditingWard(false)} disabled={busy}>Cancel</button></div></form>}
        {department&&canWrite&&<form className="facility-create-form" onSubmit={submitNewWard}><div><label htmlFor="facility-new-ward-name">Add ward</label><input id="facility-new-ward-name" value={newWardName} maxLength={200} onChange={event=>setNewWardName(event.target.value)} placeholder="e.g. General Ward" disabled={busy} required/></div><div className="facility-form-actions"><button type="submit" disabled={busy||!newWardName.trim()}>Create ward</button></div></form>}
        {department&&!wardsLoading&&wards.length===0&&<p className="inline-status" role="status">No wards are configured for this department.</p>}
      </section>

      <section className="search-panel facility-level">
        <div className="facility-level-heading"><div><label>LEVEL 03</label><h3>Rooms</h3></div><span>{roomsTotalCount}</span></div>
        <label htmlFor="facility-room-select">Select room</label>
        <select id="facility-room-select" value={roomId} onChange={event=>setRoomId(event.target.value)} disabled={!ward||roomsLoading||rooms.length===0||busy}><option value="">Choose room</option>{rooms.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        {roomsLoading&&<p className="inline-status" role="status">Loading rooms…</p>}
        {rooms.length < roomsTotalCount && <div className="facility-load-more" aria-live="polite"><span>Showing {rooms.length} of {roomsTotalCount} rooms</span><button type="button" className="clinical-secondary" onClick={()=>void loadMoreRooms()} disabled={roomsLoadingMore||busy}>{roomsLoadingMore?"Loading more rooms…":"Load more rooms"}</button></div>}
        {room&&<div className="facility-selected-item"><strong>{room.name}</strong>{canWrite&&!editingRoom&&<button type="button" className="clinical-secondary" onClick={()=>{setRoomName(room.name);setEditingRoom(true);}}>Edit</button>}{canDelete&&<button type="button" className="queue-action-danger" onClick={()=>askDelete("room",room.id,room.name)} disabled={busy}>Delete</button>}</div>}
        {editingRoom&&room&&<form className="facility-inline-form" onSubmit={submitRoom}><div><label htmlFor="facility-room-name">Room name *</label><input id="facility-room-name" value={roomName} maxLength={200} onChange={event=>setRoomName(event.target.value)} required disabled={busy}/></div><div className="facility-form-actions"><button type="submit" disabled={busy||!roomName.trim()}>Save room</button><button type="button" className="clinical-secondary" onClick={()=>setEditingRoom(false)} disabled={busy}>Cancel</button></div></form>}
        {ward&&canWrite&&<form className="facility-create-form" onSubmit={submitNewRoom}><div><label htmlFor="facility-new-room-name">Add room</label><input id="facility-new-room-name" value={newRoomName} maxLength={200} onChange={event=>setNewRoomName(event.target.value)} placeholder="e.g. Room 101" disabled={busy} required/></div><div className="facility-form-actions"><button type="submit" disabled={busy||!newRoomName.trim()}>Create room</button></div></form>}
        {ward&&!roomsLoading&&rooms.length===0&&<p className="inline-status">No rooms are configured for this ward.</p>}
      </section>

      <section className="search-panel facility-level">
        <div className="facility-level-heading"><div><label>LEVEL 04</label><h3>Beds</h3></div><span>{bedsTotalCount}</span></div>
        {room&&canWrite&&<form className="facility-create-form" onSubmit={submitNewBed}><div><label htmlFor="facility-new-bed-number">Add bed</label><input id="facility-new-bed-number" value={newBedNumber} maxLength={50} onChange={event=>setNewBedNumber(event.target.value)} placeholder="Bed number" disabled={busy} required/></div><label className="facility-checkbox"><input type="checkbox" checked={newBedActive} onChange={event=>setNewBedActive(event.target.checked)} disabled={busy}/> Active</label><div className="facility-form-actions"><button type="submit" disabled={busy||!newBedNumber.trim()}>Create bed</button></div></form>}
        {bedsLoading&&<p className="inline-status" role="status">Loading beds…</p>}
        {beds.length < bedsTotalCount && <div className="facility-load-more" aria-live="polite"><span>Showing {beds.length} of {bedsTotalCount} bed records</span><button type="button" className="clinical-secondary" onClick={()=>void loadMoreBeds()} disabled={bedsLoadingMore||busy}>{bedsLoadingMore?"Loading more beds…":"Load more beds"}</button></div>}
        {room&&beds.length>0&&<div className="facility-bed-list">{beds.map(item=><article className="facility-bed-row" key={item.id}>
          {editingBedId===item.id?<form className="facility-bed-edit" onSubmit={submitBed}><label htmlFor={"facility-bed-number-"+item.id}>Bed number</label><input id={"facility-bed-number-"+item.id} value={bedNumber} maxLength={50} onChange={event=>setBedNumber(event.target.value)} required disabled={busy}/><label className="facility-checkbox"><input type="checkbox" checked={bedActive} onChange={event=>setBedActive(event.target.checked)} disabled={busy}/> Active</label><button type="submit" disabled={busy||!bedNumber.trim()}>Save</button><button type="button" className="clinical-secondary" onClick={()=>setEditingBedId("")} disabled={busy}>Cancel</button></form>
          :<><div><strong>{item.number}</strong><span className={item.isActive?"facility-bed-active":"facility-bed-inactive"}>{item.isActive?"Active":"Inactive"}</span></div>{canWrite&&<button type="button" className="clinical-secondary" onClick={()=>{setEditingBedId(item.id);setBedNumber(item.number);setBedActive(item.isActive);}}>Edit</button>}{canDelete&&<button type="button" className="queue-action-danger" onClick={()=>askDelete("bed",item.id,item.number)} disabled={busy}>Delete</button>}</>}
        </article>)}</div>}
        {room&&!bedsLoading&&beds.length===0&&<p className="inline-status">No beds are configured for this room.</p>}
      </section>
    </div>}

    {deleteTarget&&<div className="facility-delete-confirm" role="group" aria-labelledby="facility-delete-title" aria-describedby="facility-delete-description">
      <div><strong id="facility-delete-title">Delete {deleteTarget.label}?</strong><p id="facility-delete-description">This action cannot be undone. The API rejects deletion when child facilities depend on this record.</p></div>
      <div className="facility-form-actions"><button type="button" className="queue-action-danger" onClick={confirmDelete} disabled={busy}>{busy?"Deleting…":"Confirm delete"}</button><button type="button" className="clinical-secondary" onClick={()=>setDeleteTarget(null)} disabled={busy}>Cancel</button></div>
    </div>}
  </section>;
}
