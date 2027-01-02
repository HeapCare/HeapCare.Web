import { useCallback,useEffect,useRef,useState } from "react";
import type { FormEvent } from "react";
import { Link,Route,Routes,useLocation,useNavigate } from "react-router-dom";
import type { User } from "oidc-client-ts";
import { isAuthenticationConfigured,userManager } from "../auth/oidc";
import { BillingWorkspace } from "../features/billing/BillingWorkspace";
import type { BillingHandoffTarget } from "../features/billing/billingHandoff";
import { ReceptionWorkspace } from "../features/reception/ReceptionWorkspace";
import {
  addOrActivatePatientWorkspace,
  PatientWorkspaceTabs
} from "../features/reception/PatientWorkspaceTabs";
import { PatientRegistrationWorkspace } from "../features/reception/PatientRegistrationWorkspace";
import { AppointmentBookingWorkspace } from "../features/appointments/AppointmentBookingWorkspace";
import { AppointmentManagement } from "../features/appointments/AppointmentManagement";
import { StaffManagement } from "../features/staff/StaffManagement";
import { HospitalOverview } from "../features/overview/HospitalOverview";
import { QueueWorkspace } from "../features/queue/QueueWorkspace";
import { ClinicalWorkspace } from "../features/clinical/ClinicalWorkspace";
import { InpatientAdmissionRequestPanel } from "../features/clinical/InpatientAdmissionRequestPanel";
import { InpatientAdmissionDesk } from "../features/inpatient/InpatientAdmissionDesk";
import { NursingMarWorkspace } from "../features/nursing/NursingMarWorkspace";
import { DiagnosticsAcuteWorkspace } from "../features/diagnosticsAcute/DiagnosticsAcuteWorkspace";
import { FacilityManagement } from "../features/facilities/FacilityManagement";
import { ProcurementVendorWorkspace } from "../features/procurement/ProcurementVendorWorkspace";
import { ProcurementRequisitionWorkspace } from "../features/procurement/ProcurementRequisitionWorkspace";
import { PharmacyWorkspace } from "../features/pharmacy/PharmacyWorkspace";
import { Wave3OperationsWorkspace } from "../features/wave3/Wave3OperationsWorkspace";
import { Wave4EcosystemWorkspace } from "../features/wave4/Wave4EcosystemWorkspace";
import { AuditEventWorkspace } from "../features/audit/AuditEventWorkspace";
import { GovernanceAndFacilityOpsWorkspace } from "../features/governance/GovernanceAndFacilityOpsWorkspace";
import { PatientIdentifierPolicyManagement } from "../features/reception/PatientIdentifierPolicyManagement";
import { getTodayBusinessDate } from "../utils/businessDate";
import { TenantMembershipManagement } from "../features/memberships/TenantMembershipManagement";
import { TenantRoleManagement } from "../features/memberships/TenantRoleManagement";
import { ChangePasswordPanel } from "../features/account/ChangePasswordPanel";
import { SignInLoadingOverlay } from "../components/SignInLoadingOverlay";
import { ForgotPasswordPage, ResetPasswordPage } from "../features/auth/PasswordResetPages";
import { InvitationAcceptance } from "../features/memberships/InvitationAcceptance";
import { PlatformTenantManagement } from "../features/platform/PlatformTenantManagement";
import { PlatformOnboarding } from "../features/platform/PlatformOnboarding";
import { DepartmentContextSelector } from "./DepartmentContextSelector";
import { ContextDirectoryPagination } from "./ContextDirectoryPagination";
import { canViewHospitalOverview, hasLegacyTenantScopedPermission, mergeDirectoryItems, mergeTenantContextPages, readWorkspaceSelection, resolveDefaultWorkspaceSection, resolveDepartmentSelection, resolveHospitalSelection, resolveTenantSelection, hasTenantScopedPermission, resolveTenantContextPermissions, writeWorkspaceSelection, WORKSPACE_TENANT_SELECTION_KEY, workspaceDepartmentSelectionKey, workspaceHospitalSelectionKey } from "./workspaceSelection";
import { getActiveWorkspaceTitle, getCanonicalWorkspaceLocation, getRequestedWorkspaceSection, isWorkspaceModuleSection, isWorkspaceNavigationGroupActive, resolveAuthorizedWorkspaceSection } from "./workspaceRoutes";
import type { WorkspaceNavigationGroup } from "./workspaceRoutes";
import { LocaleSelector } from "../i18n/LocaleSelector";
import { translate, useLocale } from "../i18n/localization";
import {
  ApiError,
  getCurrentUserTenantContexts,
  getPlatformOperatorStatus,
  getHospital,
  getHospitals,
  getDepartment,
  searchPatients,
  findPatientByMrn,
  checkPatientDuplicateCandidates,
  registerPatient,
  assignPatientMedicalRecordNumber,
  listDepartments,
  listAvailabilitySessions,
  getAppointmentSlots,
  bookAppointment,
  checkInAppointment,
  createWalkIn,
  listQueue,
  transitionQueueEntry,
  type PatientRegistrationInput,
  type PatientDuplicateCheck,
  type Hospital,
  type Patient,
  type PatientIdentifier,
  type UserTenantContext,
  type Department,
  type AvailabilitySession,
  type AppointmentSlot,
  type Appointment,
  type QueueEntry,
  type QueueAction,
  type OpdEncounter
} from "../api/heapcare";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
const localPlatformBootstrapEnabled = import.meta.env.VITE_ENABLE_PLATFORM_BOOTSTRAP === "true";
const DEFAULT_HOSPITAL_TIME_ZONE = "Asia/Kolkata";

function Callback() {
  const navigate = useNavigate();
  const [error,setError] = useState("");

  useEffect(() => {
    const manager = userManager;
    if (!manager) { setError("Authentication is not configured."); return; }
    let active = true;
    manager.signinCallback()
      .then(user => {
        if (!active) return;
        const returnTo = (user?.state as { returnTo?: string } | undefined)?.returnTo;
        navigate(returnTo === "/accept-invitation" ? returnTo : "/", { replace: true });
      })
      .catch(() => { if (active) setError("Sign-in could not be completed. Return to the workspace and try again."); });
    return () => { active = false; };
  },[navigate]);

  return <main className="callback" role="status">{error || "Completing secure sign-in…"}</main>;
}

function SilentCallback() {
  const [error,setError] = useState("");
  useEffect(() => {
    const manager = userManager;
    if (!manager) { setError("Authentication is not configured."); return; }
    manager.signinSilentCallback()
      .catch(() => setError("Session renewal could not be completed. Sign in again."));
  },[]);
  return <main className="callback" role="status">{error || "Renewing secure session…"}</main>;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The request could not be completed. Try again.";
}

function patientName(patient: Patient): string {
  return [patient.givenName,patient.middleName,patient.familyName].filter(Boolean).join(" ");
}


function Workspace() {
  const location = useLocation();
  const navigate = useNavigate();
  const [locale] = useLocale();
  const [user,setUser] = useState<User|null>(null);
  const [sessionLoading,setSessionLoading] = useState(true);
  const [changePasswordOpen,setChangePasswordOpen] = useState(false);
  const [signingIn,setSigningIn] = useState(false);
  const [authError,setAuthError] = useState("");
  const [contexts,setContexts] = useState<UserTenantContext[]>([]);
  const [contextsLoading,setContextsLoading] = useState(false);
  const [contextsResolved,setContextsResolved] = useState(false);
  const [contextsError,setContextsError] = useState("");
  const [contextsLoadingMore,setContextsLoadingMore] = useState(false);
  const [tenantPage,setTenantPage] = useState(1);
  const [tenantTotalPages,setTenantTotalPages] = useState(0);
  const [tenantTotalCount,setTenantTotalCount] = useState(0);
  const [tenantPageError,setTenantPageError] = useState("");
  const [tenantSelectionError,setTenantSelectionError] = useState("");
  const tenantDirectoryRequestId = useRef(0);
  const [isPlatformOperator,setIsPlatformOperator] = useState(false);
  const [platformOperatorLoading,setPlatformOperatorLoading] = useState(false);
  const [platformOperatorResolved,setPlatformOperatorResolved] = useState(false);
  const [platformOperatorError,setPlatformOperatorError] = useState("");
  const [selectedTenantId,setSelectedTenantId] = useState("");
  const [hospitals,setHospitals] = useState<Hospital[]>([]);
  const [hospitalsLoading,setHospitalsLoading] = useState(false);
  const [hospitalsError,setHospitalsError] = useState("");
  const [hospitalPage,setHospitalPage] = useState(1);
  const [hospitalTotalPages,setHospitalTotalPages] = useState(0);
  const [hospitalTotalCount,setHospitalTotalCount] = useState(0);
  const [hospitalsLoadingMore,setHospitalsLoadingMore] = useState(false);
  const [hospitalPageError,setHospitalPageError] = useState("");
  const hospitalDirectoryRequestId = useRef(0);
  const [selectedHospitalId,setSelectedHospitalId] = useState("");
  const [patientQuery,setPatientQuery] = useState("");
  const [patientSearchMode,setPatientSearchMode] = useState<"name"|"mrn">("name");
  const [patients,setPatients] = useState<Patient[]>([]);
  const [matchedPatientIdentifier,setMatchedPatientIdentifier] = useState<PatientIdentifier|null>(null);
  const patientSearchRequestId = useRef(0);
  const availabilitySlotsRequestVersion = useRef(0);
  const [patientTotal,setPatientTotal] = useState(0);
  const [patientPage,setPatientPage] = useState(1);
  const [patientTotalPages,setPatientTotalPages] = useState(0);
  const [searchLoading,setSearchLoading] = useState(false);
  const [searchError,setSearchError] = useState("");
  const [hasSearched,setHasSearched] = useState(false);
  const [registrationGivenName,setRegistrationGivenName] = useState("");
  const [registrationMiddleName,setRegistrationMiddleName] = useState("");
  const [registrationFamilyName,setRegistrationFamilyName] = useState("");
  const [registrationDob,setRegistrationDob] = useState("");
  const [duplicateCheck,setDuplicateCheck] = useState<PatientDuplicateCheck|null>(null);
  const duplicateCheckRequestId = useRef(0);
  const [duplicateLoading,setDuplicateLoading] = useState(false);
  const [duplicateError,setDuplicateError] = useState("");
  const [duplicateAcknowledged,setDuplicateAcknowledged] = useState(false);
  const [registrationLoading,setRegistrationLoading] = useState(false);
  const [registrationError,setRegistrationError] = useState("");

  const [registrationSuccess,setRegistrationSuccess] = useState("");
  const [departments,setDepartments] = useState<Department[]>([]);
  const [departmentsLoading,setDepartmentsLoading] = useState(false);
  const [departmentsError,setDepartmentsError] = useState("");
  const [departmentPage,setDepartmentPage] = useState(1);
  const [departmentTotalPages,setDepartmentTotalPages] = useState(0);
  const [departmentTotalCount,setDepartmentTotalCount] = useState(0);
  const [departmentsLoadingMore,setDepartmentsLoadingMore] = useState(false);
  const [departmentPageError,setDepartmentPageError] = useState("");
  const departmentDirectoryRequestId = useRef(0);
  const [selectedDepartmentId,setSelectedDepartmentId] = useState("");
  const [departmentListContextKey,setDepartmentListContextKey] = useState("");
  const [selectedPatient,setSelectedPatient] = useState<Patient|null>(null);
  // In-memory patient shortcuts are intentionally not persisted to browser storage.
  const [openPatientWorkspaces,setOpenPatientWorkspaces] = useState<Patient[]>([]);
  const [patientWorkspaceLimitReached,setPatientWorkspaceLimitReached] = useState(false);

  const [hospitalTimeZone,setHospitalTimeZone] = useState(DEFAULT_HOSPITAL_TIME_ZONE);
  const [appointmentDate,setAppointmentDate] = useState(() => getTodayBusinessDate(DEFAULT_HOSPITAL_TIME_ZONE));
  const [availabilitySessions,setAvailabilitySessions] = useState<AvailabilitySession[]>([]);
  const [availabilityLoading,setAvailabilityLoading] = useState(false);
  const [availabilityError,setAvailabilityError] = useState("");
  const [availabilitySearchComplete,setAvailabilitySearchComplete] = useState(false);
  const [selectedSessionId,setSelectedSessionId] = useState("");
  const [slots,setSlots] = useState<AppointmentSlot[]>([]);
  const [slotsLoading,setSlotsLoading] = useState(false);
  const [selectedSlotStart,setSelectedSlotStart] = useState("");
  const [appointmentReason,setAppointmentReason] = useState("");
  const [bookingLoading,setBookingLoading] = useState(false);
  const [bookingError,setBookingError] = useState("");
  const [bookedAppointment,setBookedAppointment] = useState<Appointment|null>(null);
  const [checkInLoading,setCheckInLoading] = useState(false);
  const [checkInError,setCheckInError] = useState("");
  const [queueEntry,setQueueEntry] = useState<QueueEntry|null>(null);
  const [walkInLoading,setWalkInLoading] = useState(false);
  const [walkInError,setWalkInError] = useState("");
  const [queueEntries,setQueueEntries] = useState<QueueEntry[]>([]);
  const [queuePage,setQueuePage] = useState(1);
  const [queueTotalCount,setQueueTotalCount] = useState(0);
  const [queueTotalPages,setQueueTotalPages] = useState(0);
  const [queueLoading,setQueueLoading] = useState(false);
  const [queueLoadingMore,setQueueLoadingMore] = useState(false);
  const [queueSearchComplete,setQueueSearchComplete] = useState(false);
  const queueRequestVersion = useRef(0);
  const [queueError,setQueueError] = useState("");
  const [queueActionError,setQueueActionError] = useState("");
  const [queueActionLoadingId,setQueueActionLoadingId] = useState("");
  const [queueActionReason,setQueueActionReason] = useState("");
  const [queueDate,setQueueDate] = useState(() => getTodayBusinessDate(DEFAULT_HOSPITAL_TIME_ZONE));
  const businessDateContext = useRef({ hospitalId: selectedHospitalId, timeZoneId: hospitalTimeZone });
  const [clinicalBusy,setClinicalBusy] = useState(false);
  const [facilityBusy,setFacilityBusy] = useState(false);
  const [appointmentManagementBusy,setAppointmentManagementBusy] = useState(false);
  const [staffManagementBusy,setStaffManagementBusy] = useState(false);
  const [staffDirectoryRevision,setStaffDirectoryRevision] = useState(0);
  const [identifierPolicyBusy,setIdentifierPolicyBusy] = useState(false);
  const [membershipBusy,setMembershipBusy] = useState(false);
  const [roleManagementBusy,setRoleManagementBusy] = useState(false);
  const [tenantRoleRevision,setTenantRoleRevision] = useState(0);
  const [platformBusy,setPlatformBusy] = useState(false);
  const [procurementBusy,setProcurementBusy] = useState(false);
  const [activeSection,setActiveSection] = useState("");
  // Queue hand-offs are ephemeral and scoped to the department/date selected in My work.
  const [clinicalQueueHandoff,setClinicalQueueHandoff] = useState<{
    queueEntryId: string;
    departmentId: string;
    businessDate: string;
    tenantId: string;
    hospitalId: string;
  } | null>(null);
  const [billingWorkHandoff,setBillingWorkHandoff] = useState<(BillingHandoffTarget & { tenantId: string; hospitalId: string }) | null>(null);
  const [navigationDisclosureOverrides,setNavigationDisclosureOverrides] = useState<{
    activeSection: string;
    overrides: Partial<Record<WorkspaceNavigationGroup, boolean>>;
  }>(() => ({ activeSection: "", overrides: {} }));
  const [admissionRequestContext,setAdmissionRequestContext] = useState<{
    encounter: Pick<OpdEncounter, "id" | "status">;
    tenantId: string;
    hospitalId: string;
    accessToken: string;
  } | null>(null);
  useEffect(() => {
    if (
      businessDateContext.current.hospitalId === selectedHospitalId &&
      businessDateContext.current.timeZoneId === hospitalTimeZone
    ) return;

    businessDateContext.current = {
      hospitalId: selectedHospitalId,
      timeZoneId: hospitalTimeZone
    };
    const businessDate = getTodayBusinessDate(hospitalTimeZone);
    setAppointmentDate(businessDate);
    setQueueDate(businessDate);
  }, [selectedHospitalId, hospitalTimeZone]);

  const departmentIssuer = String(user?.profile.iss ?? "");
  const departmentSubject = String(user?.profile.sub ?? "");
  const departmentSelectionKey = user && selectedTenantId && selectedHospitalId && departmentIssuer && departmentSubject
    ? workspaceDepartmentSelectionKey(selectedTenantId,selectedHospitalId,departmentIssuer,departmentSubject)
    : "";

  useEffect(() => {
    const manager = userManager;
    if (!manager) { setSessionLoading(false); return; }
    let active = true;
    manager.getUser()
      .then(async value => {
        if (!active) return;
        if (value?.expired) {
          setAuthError("Your sign-in session expired. Sign in again to continue.");
          await manager.removeUser();
          return;
        }
        setUser(value);
      })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setSessionLoading(false); });
    const loaded = (value: User) => { setAuthError(""); setUser(value); };
    const unloaded = () => setUser(null);
    const expired = () => {
      setAuthError("Your sign-in session expired. Sign in again to continue.");
      setUser(null);
      void manager.removeUser();
    };
    const renewError = () => setAuthError("Your session could not be renewed. Sign in again to continue.");
    manager.events.addUserLoaded(loaded);
    manager.events.addUserUnloaded(unloaded);
    manager.events.addAccessTokenExpired(expired);
    manager.events.addSilentRenewError(renewError);
    return () => {
      active = false;
      manager.events.removeUserLoaded(loaded);
      manager.events.removeUserUnloaded(unloaded);
      manager.events.removeAccessTokenExpired(expired);
      manager.events.removeSilentRenewError(renewError);
    };
  },[]);

  useEffect(() => {
    if (!user || !apiBaseUrl) {
      setIsPlatformOperator(false);
      setPlatformOperatorLoading(false);
      setPlatformOperatorResolved(true);
      setPlatformOperatorError("");
      return;
    }
    let active = true;
    setPlatformOperatorLoading(true);
    setPlatformOperatorResolved(false);
    setPlatformOperatorError("");
    getPlatformOperatorStatus(apiBaseUrl, user.access_token)
      .then(result => { if (active) setIsPlatformOperator(result.isPlatformOperator); })
      .catch(error => {
        if (!active) return;
        setIsPlatformOperator(false);
        setPlatformOperatorError(error instanceof ApiError && error.status === 401
          ? "Your session could not be verified for platform administration. Sign in again if this continues."
          : "Platform operator status could not be verified. Tenant workspaces remain available according to your membership.");
      })
      .finally(() => {
        if (active) {
          setPlatformOperatorLoading(false);
          setPlatformOperatorResolved(true);
        }
      });
    return () => { active = false; };
  }, [user?.access_token]);

  useEffect(() => {
    const requestId = ++tenantDirectoryRequestId.current;
    if (!user) {
      setContexts([]);
      setContextsResolved(false);
      setSelectedTenantId("");
      setTenantPage(1);
      setTenantTotalPages(0);
      setTenantTotalCount(0);
      setContextsLoading(false);
      setContextsLoadingMore(false);
      setTenantPageError("");
      setTenantSelectionError("");
      setHospitals([]);
      setSelectedHospitalId("");
      clearRegistrationDraft();
      return;
    }
    if (!apiBaseUrl) {
      setContextsError("Set VITE_API_BASE_URL to connect this workspace to HeapCare.Api.");
      setContextsResolved(true);
      return;
    }
    let active = true;
    setContextsLoading(true);
    setContextsLoadingMore(false);
    setContextsResolved(false);
    setContextsError("");
    setTenantPageError("");
    setTenantSelectionError("");
    getCurrentUserTenantContexts(apiBaseUrl,user.access_token,1)
      .then(page => {
        if (!active || requestId !== tenantDirectoryRequestId.current) return;
        setContexts(page.items);
        setTenantPage(page.page);
        setTenantTotalPages(page.totalPages);
        setTenantTotalCount(page.totalCount);
        const storedTenantId = readWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY);
        const nextTenantId = resolveTenantSelection(page.items, selectedTenantId, storedTenantId);
        setSelectedTenantId(nextTenantId);
        if (nextTenantId) {
          writeWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY, nextTenantId);
        } else if (storedTenantId && page.page < page.totalPages) {
          // Keep the saved tenant preference until its page is loaded.
          setTenantSelectionError("Your saved organization is on a later page. Load more tenants to restore it.");
        } else if (storedTenantId) {
          writeWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY, "");
          setTenantSelectionError("Your previously selected organization is no longer an active membership. Choose another organization.");
        }
        setContextsResolved(true);
      })
      .catch(error => {
        if (active && requestId === tenantDirectoryRequestId.current) {
          setContextsError(getErrorMessage(error));
          setContextsResolved(true);
        }
      })
      .finally(() => {
        if (active && requestId === tenantDirectoryRequestId.current) setContextsLoading(false);
      });
    return () => { active = false; };
  },[user]);

  useEffect(() => {
    const requestId = ++hospitalDirectoryRequestId.current;
    if (!user || !selectedTenantId || !apiBaseUrl) {
      setHospitals([]);
      setSelectedHospitalId("");
      setHospitalPage(1);
      setHospitalTotalPages(0);
      setHospitalTotalCount(0);
      setHospitalsLoading(false);
      setHospitalsLoadingMore(false);
      setHospitalPageError("");
      return;
    }
    let active = true;
    setHospitalsLoading(true);
    setHospitalsLoadingMore(false);
    setHospitalsError("");
    setHospitalPageError("");
    setSelectedHospitalId("");
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    setMatchedPatientIdentifier(null);
    setPatients([]);
    setHasSearched(false);
    getHospitals(apiBaseUrl,user.access_token,selectedTenantId,1)
      .then(async page => {
        if (!active || requestId !== hospitalDirectoryRequestId.current) return;
        const hospitalSelectionKey = workspaceHospitalSelectionKey(selectedTenantId);
        const storedHospitalId = readWorkspaceSelection(hospitalSelectionKey);
        let nextHospitals = page.items;
        let nextHospitalId = resolveHospitalSelection(page.items, storedHospitalId);

        // Keep a saved hospital selection usable even when it lives beyond page one.
        if (storedHospitalId && !page.items.some(hospital => hospital.id === storedHospitalId)) {
          try {
            const savedHospital = await getHospital(apiBaseUrl,user.access_token,selectedTenantId,storedHospitalId);
            if (!active || requestId !== hospitalDirectoryRequestId.current) return;
            nextHospitals = mergeDirectoryItems(page.items,[savedHospital]);
            nextHospitalId = savedHospital.id;
          } catch {
            if (!active || requestId !== hospitalDirectoryRequestId.current) return;
            nextHospitalId = resolveHospitalSelection(page.items, "");
            setHospitalsError("Your saved hospital is no longer available in this membership. Select an available hospital.");
          }
        }

        if (!active || requestId !== hospitalDirectoryRequestId.current) return;
        setHospitals(nextHospitals);
        setHospitalPage(page.page);
        setHospitalTotalPages(page.totalPages);
        setHospitalTotalCount(page.totalCount);
        setSelectedHospitalId(nextHospitalId);
        writeWorkspaceSelection(hospitalSelectionKey, nextHospitalId);
      })
      .catch(error => { if (active && requestId === hospitalDirectoryRequestId.current) setHospitalsError(getErrorMessage(error)); })
      .finally(() => {
        if (active && requestId === hospitalDirectoryRequestId.current) setHospitalsLoading(false);
      });
    return () => { active = false; };
  },[user,selectedTenantId]);


  useEffect(() => {
    const requestId = ++departmentDirectoryRequestId.current;
    if (!user || !apiBaseUrl || !selectedTenantId || !selectedHospitalId) {
      setDepartments([]);
      setSelectedDepartmentId("");
      setDepartmentListContextKey("");
      setDepartmentPage(1);
      setDepartmentTotalPages(0);
      setDepartmentTotalCount(0);
      setDepartmentsLoading(false);
      setDepartmentsLoadingMore(false);
      setDepartmentPageError("");
      return;
    }
    let active=true;
    const currentContextDepartmentId = departmentListContextKey === departmentSelectionKey
      ? selectedDepartmentId
      : "";
    const storedDepartmentId = departmentSelectionKey ? readWorkspaceSelection(departmentSelectionKey) : "";
    const preferredDepartmentId = currentContextDepartmentId || storedDepartmentId;
    setDepartmentListContextKey("");
    setDepartmentsLoading(true);
    setDepartmentsLoadingMore(false);
    setDepartmentsError("");
    setDepartmentPageError("");
    listDepartments(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,1)
      .then(async page => {
        if (!active || requestId !== departmentDirectoryRequestId.current) return;
        let nextDepartments = page.items;
        let nextDepartmentId = resolveDepartmentSelection(page.items,currentContextDepartmentId,storedDepartmentId);

        // A previously selected department may be on a later page. Rehydrate it
        // through the same hospital-scoped API before deciding the context is stale.
        if (preferredDepartmentId && !page.items.some(department => department.id === preferredDepartmentId)) {
          try {
            const savedDepartment = await getDepartment(
              apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,preferredDepartmentId
            );
            if (!active || requestId !== departmentDirectoryRequestId.current) return;
            nextDepartments = mergeDirectoryItems(page.items,[savedDepartment]);
            nextDepartmentId = savedDepartment.id;
          } catch {
            if (!active || requestId !== departmentDirectoryRequestId.current) return;
            nextDepartmentId = resolveDepartmentSelection(page.items,"","");
            setDepartmentsError("Your saved department is no longer available in this hospital context. Select an available department.");
          }
        }

        if (!active || requestId !== departmentDirectoryRequestId.current) return;
        setDepartments(nextDepartments);
        setDepartmentPage(page.page);
        setDepartmentTotalPages(page.totalPages);
        setDepartmentTotalCount(page.totalCount);
        setSelectedDepartmentId(nextDepartmentId);
        setDepartmentListContextKey(departmentSelectionKey);
      })
      .catch(error=>{if(active && requestId === departmentDirectoryRequestId.current)setDepartmentsError(getErrorMessage(error));})
      .finally(()=>{
        if(active && requestId === departmentDirectoryRequestId.current)setDepartmentsLoading(false);
      });
    return ()=>{active=false;};
  },[user,selectedTenantId,selectedHospitalId,departmentSelectionKey]);

  useEffect(() => {
    if (!departmentSelectionKey || departmentListContextKey !== departmentSelectionKey) return;
    const isAccessible = departments.some(item => item.id === selectedDepartmentId);
    writeWorkspaceSelection(departmentSelectionKey,isAccessible ? selectedDepartmentId : "");
  },[departments,departmentListContextKey,departmentSelectionKey,selectedDepartmentId]);

  const selectedContext = contexts.find(value => value.tenantId === selectedTenantId);
  const selectedHospital = hospitals.find(value => value.id === selectedHospitalId);
  const canReadSiteRegistry = hasTenantScopedPermission(selectedContext?.roleAssignments, "facility.read");
  const canWriteSiteRegistry = hasTenantScopedPermission(selectedContext?.roleAssignments, "facility.write");
  const effectiveContextPermissions = resolveTenantContextPermissions(
    selectedContext?.permissions ?? [],
    selectedContext?.roleAssignments,
    selectedHospitalId,
    selectedDepartmentId
  );
  const hasPermission = (permission:string) => effectiveContextPermissions.includes(permission);
  const isClinicalWorkspace = hasPermission("encounter.read");
  const canReadPatients = hasPermission("patient.read");
  const canReadPatientIdentifiers = hasPermission("patient.identifier.read");

  useEffect(() => {
    if (canReadPatients) return;
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    setMatchedPatientIdentifier(null);
    setSelectedPatient(null);
    setOpenPatientWorkspaces([]);
    setPatientWorkspaceLimitReached(false);
    setPatients([]);
    setPatientTotal(0);
    setPatientTotalPages(0);
    setPatientPage(1);
    setPatientQuery("");
    setPatientSearchMode("name");
    setHasSearched(false);
    setSearchError("");
  }, [canReadPatients]);

  useEffect(() => {
    // Patient shortcuts are bound to the exact identity, tenant, hospital,
    // department and effective permission set that authorized their selection.
    // Any change invalidates the in-memory context; server authorization remains
    // authoritative for every subsequent request.
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    setMatchedPatientIdentifier(null);
    clearPatientWorkspaceContext();
  }, [
    user?.profile.iss,
    user?.profile.sub,
    selectedTenantId,
    selectedHospitalId,
    selectedDepartmentId,
    effectiveContextPermissions.join("|")
  ]);

  useEffect(() => {
    if (canReadPatientIdentifiers || patientSearchMode !== "mrn") return;
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    setMatchedPatientIdentifier(null);
    setPatientSearchMode("name");
    setPatientQuery("");
    setPatients([]);
    setPatientTotal(0);
    setPatientTotalPages(0);
    setHasSearched(false);
    setSearchError("");
  }, [canReadPatientIdentifiers, patientSearchMode]);
  const canRegisterPatients = hasPermission("patient.register") && hasPermission("patient.duplicate.review");
  const canManageAppointments = hasPermission("appointment.manage");
  const canReadAppointments = hasPermission("appointment.read");
  const canPublishAvailability = hasPermission("availability.manage");
  const canReadStaff = hasPermission("staff.read");
  const canManageStaff = hasPermission("staff.manage");
  const canReadDailyCollection = hasPermission("billing.report.read");
  const canReadQueue = hasPermission("queue.read");
  const canReadInpatientRequests = hasPermission("inpatient.read") || hasPermission("inpatient.admission.approve") || hasPermission("inpatient.admission.request") || hasPermission("inpatient.bed.board.read");
  const canAccessNursing = hasPermission("nursing.care.read") || hasPermission("nursing.care.manage") || hasPermission("nursing.mar.manage");
  const canAccessDiagAcute =
    hasPermission("lis.order.read") || hasPermission("lis.order.manage") ||
    hasPermission("ris.order.read") || hasPermission("ris.order.manage") ||
    hasPermission("bloodbank.unit.read") || hasPermission("bloodbank.unit.manage") ||
    hasPermission("ed.visit.read") || hasPermission("ed.visit.manage") ||
    hasPermission("ot.surgery.read") || hasPermission("ot.surgery.manage") ||
    hasPermission("icu.stay.read") || hasPermission("icu.stay.manage") ||
    hasPermission("specialty.session.read") || hasPermission("specialty.session.manage");
  // My work is also a read-oriented entry point for clinicians. Every metric
  // and task panel remains gated by its own existing capability.
  const canViewOverview = canViewHospitalOverview({
    canReadAppointments,
    canReadQueue,
    canReadDailyCollection,
    canReadFacilities: hasPermission("facility.read"),
    canReadIdentifierPolicy: hasPermission("patient.identifier.policy.read"),
    canReadStaff,
    canReadBilling: hasPermission("billing.invoice.read") || hasPermission("billing.invoice.manage"),
    canManageMemberships: hasPermission("membership.manage"),
    canReadInpatientRequests,
    canReadClinical: isClinicalWorkspace
  });
  const canManageQueue = hasPermission("queue.manage");
  const canReadBilling = hasPermission("billing.invoice.read") || hasPermission("billing.invoice.manage");
  const canReadFacilities = hasPermission("facility.read");
  const canReadAssets = hasPermission("asset.read") || hasPermission("asset.manage");
  const canManageAssets = hasPermission("asset.manage");
  const canReadAssetServiceHistory = hasPermission("asset.service.read");
  const canReadVendors = hasPermission("procurement.vendor.read");
  const canManageVendors = hasPermission("procurement.vendor.manage");
  const canReadRequisitions =
    hasPermission("procurement.requisition.read") ||
    hasPermission("procurement.requisition.approve") ||
    hasPermission("procurement.quotation.read") ||
    hasPermission("procurement.purchase_order.read") ||
    hasPermission("procurement.grn.read") ||
    hasPermission("inventory.stock.read");
  const canManageRequisitions = hasPermission("procurement.requisition.manage");
  const canAccessPharmacy =
    hasPermission("pharmacy.prescription.read") ||
    hasPermission("pharmacy.prescription.manage") ||
    hasPermission("pharmacy.dispense.manage") ||
    hasPermission("pharmacy.inventory.read") ||
    hasPermission("pharmacy.inventory.manage") ||
    hasPermission("pharmacy.return.manage") ||
    hasPermission("pharmacy.recall.manage");
  const canRecordAssetServiceHistory = hasPermission("asset.service.record");
  const canReadIdentifierPolicy = hasPermission("patient.identifier.policy.read");
  const canManageIdentifierPolicy = hasPermission("patient.identifier.policy.manage");
  const canAccessIdentifierPolicy = canReadIdentifierPolicy || canManageIdentifierPolicy;
  const canReadAudit = hasTenantScopedPermission(selectedContext?.roleAssignments, "audit.read") ||
    hasLegacyTenantScopedPermission(selectedContext?.permissions, selectedContext?.scopes, "audit.read");
  const canAccessGovernance =
    hasPermission("platform.entitlement.read") ||
    hasPermission("security.breakglass.manage") ||
    hasPermission("privacy.dsr.manage") ||
    hasPermission("facility.inspection.manage");
  const canAccessEnterpriseOps =
    hasPermission("insurance.claim.manage") ||
    hasPermission("accounting.ledger.manage") ||
    hasPermission("quality.nabh.manage") ||
    hasPermission("safety.incident.manage") ||
    hasPermission("analytics.kpi.read") ||
    hasPermission("document.template.manage");
  const canAccessEcosystem =
    hasPermission("appointment.waitlist.manage") ||
    hasPermission("interop.exchange.manage") ||
    hasPermission("telemedicine.session.manage") ||
    hasPermission("crm.communication.manage");
  const canManageMemberships = hasPermission("membership.manage");
  const canManageRoleDefinitions = canManageMemberships &&
    selectedContext?.scopes.some(scope => scope.scopeType === "Tenant") === true;
  const reportAdmissionRequestEncounter = useCallback((encounter: Pick<OpdEncounter, "id" | "status"> | null) => {
    if (!encounter || !user || !selectedTenantId || !selectedHospitalId) {
      setAdmissionRequestContext(null);
      return;
    }
    setAdmissionRequestContext({
      encounter,
      tenantId: selectedTenantId,
      hospitalId: selectedHospitalId,
      accessToken: user.access_token
    });
  }, [user?.access_token, selectedTenantId, selectedHospitalId]);
  const selectedDepartment = departments.find(x=>x.id===selectedDepartmentId);
  const selectedSession = availabilitySessions.find(x=>x.id===selectedSessionId);
  const isWorkflowBusy = duplicateLoading||registrationLoading||availabilityLoading||slotsLoading||bookingLoading||checkInLoading||walkInLoading||queueLoading||!!queueActionLoadingId||clinicalBusy||facilityBusy||appointmentManagementBusy||staffManagementBusy||identifierPolicyBusy||membershipBusy||roleManagementBusy||platformBusy||procurementBusy;
  const allowedSectionKey = [
    isClinicalWorkspace ? "clinical" : "",
    canReadInpatientRequests ? "admissions" : "",
    canAccessNursing ? "nursing" : "",
    canAccessDiagAcute ? "diagnostics-acute" : "",
    // Role-based landing is resolved below; keep all authorized destinations available.
    canReadPatients ? "reception" : "",
    canViewOverview ? "overview" : "",
    canRegisterPatients ? "patient-registration" : "",
    canReadAppointments || canManageAppointments || canPublishAvailability ? "appointment-management" : "",
    canReadStaff || canManageStaff ? "staff-management" : "",
    (canManageQueue || canReadQueue) && (!isClinicalWorkspace || canManageQueue) ? "queue" : "",
    canReadBilling ? "billing" : "",
    canReadFacilities ? "facilities" : "",
    canReadVendors || canManageVendors ? "vendors" : "",
    canReadRequisitions || canManageRequisitions ? "requisitions" : "",
    canAccessPharmacy ? "pharmacy" : "",
    canAccessEnterpriseOps ? "enterprise-ops" : "",
    canAccessEcosystem ? "ecosystem-interop" : "",
    canAccessIdentifierPolicy && selectedHospitalId ? "mrn-policy" : "",
    canManageMemberships ? "memberships" : "",
    canManageRoleDefinitions ? "roles" : "",
    canReadAudit ? "audit" : "",
    canAccessGovernance ? "governance" : "",
    isPlatformOperator ? "platform-tenants" : ""
  ].filter(Boolean).join("|");
  const defaultActiveSection = resolveDefaultWorkspaceSection(isPlatformOperator ? "PlatformOperator" : selectedContext?.role ?? "", allowedSectionKey ? allowedSectionKey.split("|") : [], effectiveContextPermissions);
  // During first render, activeSection is empty until the route-resolution effect commits.
  // Use the already-resolved default so an early disclosure click survives that commit.
  const navigationDisclosureSection = activeSection || defaultActiveSection;
  const isNavigationGroupOpen = (group: WorkspaceNavigationGroup): boolean => {
    if (navigationDisclosureOverrides.activeSection !== navigationDisclosureSection) {
      return isWorkspaceNavigationGroupActive(group, navigationDisclosureSection);
    }
    return navigationDisclosureOverrides.overrides[group]
      ?? isWorkspaceNavigationGroupActive(group, navigationDisclosureSection);
  };
  const setNavigationGroupOpen = (group: WorkspaceNavigationGroup, open: boolean) => {
    setNavigationDisclosureOverrides(current => ({
      activeSection: navigationDisclosureSection,
      overrides: {
        ...(current.activeSection === navigationDisclosureSection ? current.overrides : {}),
        [group]: open
      }
    }));
  };
  const activeWorkspaceTitle = getActiveWorkspaceTitle(activeSection, canReadPatients, !!user);

  useEffect(() => {
    setClinicalQueueHandoff(current => current && (
      current.tenantId !== selectedTenantId ||
      current.hospitalId !== selectedHospitalId ||
      current.departmentId !== selectedDepartmentId ||
      current.businessDate !== queueDate
    ) ? null : current);
    setBillingWorkHandoff(current => current && (
      current.tenantId !== selectedTenantId ||
      current.hospitalId !== selectedHospitalId ||
      current.departmentId !== selectedDepartmentId ||
      current.businessDate !== queueDate
    ) ? null : current);
  }, [selectedTenantId, selectedHospitalId, selectedDepartmentId, queueDate]);

  useEffect(() => {
    if (sessionLoading || (user && (!contextsResolved || !platformOperatorResolved))) return;
    const allowedSections = allowedSectionKey ? allowedSectionKey.split("|") : [];
    const legacyHashSection = isWorkspaceModuleSection(location.hash.slice(1));
    const requestedSection = getRequestedWorkspaceSection(location.pathname, location.hash);
    // With multiple memberships, keep a deep link intact until the user chooses
    // the tenant whose persisted permissions determine whether that module is available.
    if (user && contexts.length > 1 && !selectedTenantId && requestedSection !== "platform-tenants") return;
    if (user && requestedSection === "mrn-policy" && selectedTenantId && !selectedHospitalId) return;
    const nextSection = resolveAuthorizedWorkspaceSection(
      requestedSection,
      allowedSections,
      defaultActiveSection
    );
    setActiveSection(nextSection);

    // Keep legacy module hashes working while preserving accessibility/other in-page anchors.
    const canonicalLocation = getCanonicalWorkspaceLocation(nextSection, location.hash, legacyHashSection);
    if (`${location.pathname}${location.hash}` !== canonicalLocation) {
      navigate(canonicalLocation, { replace: true });
    }
  },[allowedSectionKey,defaultActiveSection,location.hash,location.pathname,navigate,sessionLoading,user,contextsResolved,contexts.length,selectedTenantId,selectedHospitalId,platformOperatorResolved]);

  useEffect(() => {
    const sectionId = location.hash.slice(1);
    if (!sectionId) return;
    document.getElementById(sectionId)?.scrollIntoView?.({ block: "start" });
  },[location.hash,location.pathname,activeSection,selectedHospitalId]);

  async function loadAvailability() {
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId||!selectedDepartmentId)return;
    availabilitySlotsRequestVersion.current += 1;
    setSlotsLoading(false);
    setAvailabilityLoading(true);setAvailabilitySearchComplete(false);setAvailabilityError("");setAvailabilitySessions([]);setSelectedSessionId("");setSlots([]);setSelectedSlotStart("");setBookingError("");setBookedAppointment(null);setQueueEntry(null);
    try {
      const page=await listAvailabilitySessions(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,appointmentDate,selectedDepartmentId);
      setAvailabilitySessions(page.items);
      setAvailabilitySearchComplete(true);
    } catch(error){setAvailabilityError(getErrorMessage(error));}
    finally{setAvailabilityLoading(false);}
  }

  async function selectAvailabilitySession(sessionId:string) {
    const requestVersion = ++availabilitySlotsRequestVersion.current;
    setSelectedSessionId(sessionId);setSlots([]);setSelectedSlotStart("");setAvailabilityError("");
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId||!sessionId){
      setSlotsLoading(false);
      return;
    }
    setSlotsLoading(true);
    try{
      const result = await getAppointmentSlots(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,sessionId);
      if(requestVersion === availabilitySlotsRequestVersion.current)setSlots(result);
    }
    catch(error){if(requestVersion === availabilitySlotsRequestVersion.current)setAvailabilityError(getErrorMessage(error));}
    finally{if(requestVersion === availabilitySlotsRequestVersion.current)setSlotsLoading(false);}
  }

  async function handleBookAppointment(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId||!selectedPatient||!selectedSession||!selectedSlotStart)return;
    setBookingLoading(true);setBookingError("");setBookedAppointment(null);setQueueEntry(null);
    try{
      const result=await bookAppointment(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,{
        availabilitySessionId:selectedSession.id,patientId:selectedPatient.id,slotStartsAtUtc:selectedSlotStart,reason:appointmentReason.trim()||null
      });
      setBookedAppointment(result);
    }catch(error){
      if(error instanceof ApiError&&error.status===409){
        setSelectedSlotStart("");
        try{
          const refreshedSlots=await getAppointmentSlots(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,selectedSession.id);
          setSlots(refreshedSlots);
          setBookingError("That time was just booked or is no longer available. Availability has been refreshed; choose another available slot.");
        }catch(refreshError){
          setSlots([]);
          setAvailabilityError(getErrorMessage(refreshError));
          setBookingError("That time is no longer available. Refresh availability before choosing another slot.");
        }
      }else{
        setBookingError(getErrorMessage(error));
      }
    }
    finally{setBookingLoading(false);}
  }

  async function handleAppointmentCheckIn() {
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId||!bookedAppointment)return;
    setCheckInLoading(true);setCheckInError("");
    try{setQueueEntry(await checkInAppointment(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,bookedAppointment.id));}
    catch(error){setCheckInError(getErrorMessage(error));}
    finally{setCheckInLoading(false);}
  }

  async function handleWalkIn() {
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId||!selectedPatient||!selectedDepartmentId)return;
    setWalkInLoading(true);setWalkInError("");
    try{
      const entry=await createWalkIn(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,{departmentId:selectedDepartmentId,patientId:selectedPatient.id,timeZoneId:hospitalTimeZone});
      setBookedAppointment(null);
      setQueueEntry(entry);
      await loadQueue();
    }catch(error){setWalkInError(getErrorMessage(error));}
    finally{setWalkInLoading(false);}
  }

  const loadQueue = useCallback(async (nextPage = 1, append = false) => {
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId||!selectedDepartmentId||!queueDate)return;
    const requestVersion = ++queueRequestVersion.current;
    setQueueLoading(true);
    if (append) setQueueLoadingMore(true);
    else setQueueSearchComplete(false);
    setQueueError("");
    try{
      const result=await listQueue(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,selectedDepartmentId,queueDate,nextPage);
      if (requestVersion !== queueRequestVersion.current) return;
      setQueueEntries(current => {
        if (!append) return result.items;
        const seenIds = new Set(current.map(item => item.id));
        const additions = result.items.filter(item => {
          if (seenIds.has(item.id)) return false;
          seenIds.add(item.id);
          return true;
        });
        return [...current, ...additions];
      });
      setQueuePage(result.page);
      setQueueTotalCount(result.totalCount);
      setQueueTotalPages(result.totalPages);
      setQueueSearchComplete(true);
    }
    catch(error){
      if (requestVersion === queueRequestVersion.current) {
        if (!append) {
          setQueueEntries([]);
          setQueuePage(1);
          setQueueTotalCount(0);
          setQueueTotalPages(0);
        }
        setQueueError(getErrorMessage(error));
      }
    }
    finally{
      if (requestVersion === queueRequestVersion.current) {
        setQueueLoading(false);
        setQueueLoadingMore(false);
      }
    }
  },[user?.access_token,apiBaseUrl,selectedTenantId,selectedHospitalId,selectedDepartmentId,queueDate]);


  async function handleQueueAction(entry:QueueEntry,action:QueueAction) {
    if(!user||!apiBaseUrl||!selectedTenantId||!selectedHospitalId)return;
    const needsReason=action==="cancel"||action==="noshow";
    if(needsReason&&!queueActionReason.trim()){
      setQueueActionError("Enter a reason before cancelling or marking a patient as no-show.");
      return;
    }
    setQueueActionLoadingId(entry.id);setQueueActionError("");
    try{
      const updated=await transitionQueueEntry(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,entry.id,action,
        needsReason?{reason:queueActionReason.trim()}:{ });
      setQueueEntries(current=>current.map(item=>item.id===updated.id?updated:item));
      setQueueEntry(current=>current?.id===updated.id?updated:current);
      setQueueActionReason("");
    }catch(error){setQueueActionError(getErrorMessage(error));}
    finally{setQueueActionLoadingId("");}
  }


  async function handlePatientSearch(pageNumber = 1) {
    if (!user || !apiBaseUrl || !selectedTenantId || !selectedHospitalId) return;
    const requestId = ++patientSearchRequestId.current;
    setMatchedPatientIdentifier(null);
    const query = patientQuery.trim();
    if (patientSearchMode === "name" && query.length < 2) {
      setSearchError("Enter at least two characters to search by patient name.");
      setSearchLoading(false);
      setMatchedPatientIdentifier(null);
    setPatients([]);
      setPatientTotal(0);
      setPatientTotalPages(0);
      setHasSearched(false);
      return;
    }
    if (patientSearchMode === "mrn" && !query) {
      setSearchError("Enter a medical record number to search.");
      setSearchLoading(false);
      setMatchedPatientIdentifier(null);
      setPatients([]);
      setPatientTotal(0);
      setPatientTotalPages(0);
      setHasSearched(false);
      return;
    }
    setSearchLoading(true);
    setSearchError("");
    setHasSearched(false);
    setPatientPage(pageNumber);
    try {
      if (patientSearchMode === "mrn") {
        const lookup = await findPatientByMrn(
          apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,query);
        if (requestId !== patientSearchRequestId.current) return;
        if (
          lookup.patient.hospitalId !== selectedHospitalId ||
          lookup.identifier.patientId !== lookup.patient.id ||
          lookup.identifier.hospitalId !== selectedHospitalId ||
          lookup.identifier.typeCode !== "MRN"
        ) {
          throw new Error("The MRN lookup did not match the selected hospital context.");
        }
        setMatchedPatientIdentifier(lookup.identifier);
        setPatients([lookup.patient]);
        setPatientTotal(1);
        setPatientTotalPages(1);
      } else {
        const page = await searchPatients(
          apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,query,pageNumber);
        if (requestId !== patientSearchRequestId.current) return;
        setPatients(page.items);
        setPatientTotal(page.totalCount);
        setPatientTotalPages(page.totalPages);
      }
      setHasSearched(true);
    } catch (error) {
      if (requestId !== patientSearchRequestId.current) return;
      setMatchedPatientIdentifier(null);
      setPatients([]);
      setPatientTotal(0);
      setPatientTotalPages(0);
      setSearchError(getErrorMessage(error));
    } finally {
      if (requestId === patientSearchRequestId.current) setSearchLoading(false);
    }
  }

  function registrationInput(): PatientRegistrationInput {
    return {
      givenName: registrationGivenName.trim(),
      middleName: registrationMiddleName.trim() || null,
      familyName: registrationFamilyName.trim() || null,
      dateOfBirth: registrationDob || null
    };
  }

  function resetRegistrationReview() {
    duplicateCheckRequestId.current += 1;
    setDuplicateLoading(false);
    setDuplicateCheck(null);
    setDuplicateError("");
    setDuplicateAcknowledged(false);
    setRegistrationError("");
    setRegistrationSuccess("");
  }

  function clearRegistrationDraft() {
    duplicateCheckRequestId.current += 1;
    setDuplicateLoading(false);
    setRegistrationGivenName("");
    setRegistrationMiddleName("");
    setRegistrationFamilyName("");
    setRegistrationDob("");
    setDuplicateCheck(null);
    setDuplicateError("");
    setDuplicateAcknowledged(false);
    setRegistrationError("");
    setRegistrationSuccess("");
  }

  async function handleDuplicateCheck() {
    if (!user || !apiBaseUrl || !selectedTenantId || !selectedHospitalId) return;
    if (!registrationGivenName.trim()) {
      setDuplicateError("Given name is required before checking for possible duplicates.");
      return;
    }
    const requestId = ++duplicateCheckRequestId.current;
    setDuplicateLoading(true);
    setDuplicateError("");
    setRegistrationError("");
    setRegistrationSuccess("");
    setDuplicateAcknowledged(false);
    try {
      const result = await checkPatientDuplicateCandidates(
        apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,registrationInput());
      if (requestId === duplicateCheckRequestId.current) setDuplicateCheck(result);
    } catch (error) {
      if (requestId === duplicateCheckRequestId.current) {
        setDuplicateCheck(null);
        setDuplicateError(getErrorMessage(error));
      }
    } finally {
      if (requestId === duplicateCheckRequestId.current) setDuplicateLoading(false);
    }
  }

  async function handlePatientRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !apiBaseUrl || !selectedTenantId || !selectedHospitalId) return;
    if (!duplicateCheck || !duplicateAcknowledged) {
      setRegistrationError("Complete the duplicate review and confirm that this is a new patient before registering.");
      return;
    }
    setRegistrationLoading(true);
    setRegistrationError("");
    setRegistrationSuccess("");
    try {
      const patient = await registerPatient(
        apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,registrationInput());
      if (canReadPatients) activatePatientWorkspace(patient);
      try {
        const identifier = await assignPatientMedicalRecordNumber(
          apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,patient.id);
        setRegistrationSuccess(`Patient ${patientName(patient)} was registered successfully and MRN ${identifier.value} was assigned.`);
      } catch {
        setRegistrationSuccess(`Patient ${patientName(patient)} was registered successfully. MRN assignment is pending — configure the hospital MRN policy under Facility setup (or ask your administrator).`);
      }
      setMatchedPatientIdentifier(null);
      setPatients([]);
      setHasSearched(false);
      setPatientTotal(0);
      setPatientTotalPages(0);
      setRegistrationGivenName("");
      setRegistrationMiddleName("");
      setRegistrationFamilyName("");
      setRegistrationDob("");
      setDuplicateCheck(null);
      setDuplicateAcknowledged(false);
    } catch (error) {
      setRegistrationError(getErrorMessage(error));
    } finally {
      setRegistrationLoading(false);
    }
  }

  function clearDepartmentContext() {
    departmentDirectoryRequestId.current += 1;
    setDepartments([]);
    setSelectedDepartmentId("");
    setDepartmentListContextKey("");
    setDepartmentsError("");
    setDepartmentPage(1);
    setDepartmentTotalPages(0);
    setDepartmentTotalCount(0);
    setDepartmentsLoading(false);
    setDepartmentsLoadingMore(false);
    setDepartmentPageError("");
    setAdmissionRequestContext(null);
  }

  function clearQueueResults() {
    queueRequestVersion.current += 1;
    setQueueEntries([]);
    setQueuePage(1);
    setQueueTotalCount(0);
    setQueueTotalPages(0);
    setQueueLoading(false);
    setQueueLoadingMore(false);
    setQueueSearchComplete(false);
    setQueueError("");
  }

  function clearPatientWorkflowProgress(options: { preserveDepartmentQueue?: boolean } = {}) {
    availabilitySlotsRequestVersion.current += 1;
    setSlotsLoading(false);
    setAvailabilitySessions([]);
    setAvailabilitySearchComplete(false);
    setSelectedSessionId("");
    setSlots([]);
    setSelectedSlotStart("");
    setBookedAppointment(null);
    setQueueEntry(null);
    if (!options.preserveDepartmentQueue) clearQueueResults();
    setBookingError("");
    setCheckInError("");
    setWalkInError("");
    setQueueActionError("");
    // Draft reasons belong to the active patient and must never carry over
    // when Reception switches to another open patient workspace.
    setAppointmentReason("");
    setQueueActionReason("");
  }

  function clearPatientWorkspaceContext() {
    setSelectedPatient(null);
    setOpenPatientWorkspaces([]);
    setPatientWorkspaceLimitReached(false);
    clearPatientWorkflowProgress();
  }

  function activatePatientWorkspace(patient: Patient) {
    if (!canReadPatients) return;
    const activation = addOrActivatePatientWorkspace(openPatientWorkspaces, patient);
    if (activation.limitReached) {
      setPatientWorkspaceLimitReached(true);
      return;
    }
    const patientContextChanged = selectedPatient?.id !== patient.id;
    setOpenPatientWorkspaces(activation.patients);
    setPatientWorkspaceLimitReached(false);
    setSelectedPatient(patient);
    if (patientContextChanged) clearPatientWorkflowProgress({ preserveDepartmentQueue: true });
  }

  function closePatientWorkspace(patientId: string) {
    const next = openPatientWorkspaces.filter(item => item.id !== patientId);
    setOpenPatientWorkspaces(next);
    setPatientWorkspaceLimitReached(false);
    if (selectedPatient?.id === patientId) {
      setSelectedPatient(next[next.length - 1] ?? null);
      clearPatientWorkflowProgress({ preserveDepartmentQueue: true });
    }
  }

  function changeTenant(tenantId: string) {
    if (tenantId === selectedTenantId) return;
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    setTenantSelectionError("");
    hospitalDirectoryRequestId.current += 1;
    departmentDirectoryRequestId.current += 1;
    writeWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY, tenantId);
    setSelectedTenantId(tenantId);
    clearPatientWorkspaceContext();
    setSelectedHospitalId("");
    setHospitals([]);
    setHospitalPage(1);
    setHospitalTotalPages(0);
    setHospitalTotalCount(0);
    setHospitalsLoading(false);
    setHospitalsLoadingMore(false);
    setHospitalPageError("");
    clearDepartmentContext();
    setMatchedPatientIdentifier(null);
      setPatients([]);
    setPatientTotal(0);
    setPatientTotalPages(0);
    setPatientPage(1);
    setPatientQuery("");
    setPatientSearchMode("name");
    setHasSearched(false);
    setSearchError("");
    clearRegistrationDraft();
  }

  async function loadMoreTenants() {
    if (!user || !apiBaseUrl || contextsLoadingMore || tenantPage >= tenantTotalPages) return;
    const requestId = tenantDirectoryRequestId.current;
    const nextPage = tenantPage + 1;
    setContextsLoadingMore(true);
    setTenantPageError("");
    try {
      const page = await getCurrentUserTenantContexts(apiBaseUrl,user.access_token,nextPage);
      if (requestId !== tenantDirectoryRequestId.current) return;

      const merged = mergeTenantContextPages(contexts,page.items);
      setContexts(merged);
      setTenantPage(page.page);
      setTenantTotalPages(page.totalPages);
      setTenantTotalCount(page.totalCount);

      const storedTenantId = readWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY);
      const selectedIsAvailable = selectedTenantId && merged.some(item => item.tenantId === selectedTenantId);
      const savedTenantIsAvailable = storedTenantId && merged.some(item => item.tenantId === storedTenantId);

      if (!selectedIsAvailable && savedTenantIsAvailable) {
        // Restore the exact saved context only after its membership is returned
        // by the authenticated current-user endpoint.
        changeTenant(storedTenantId);
      } else if (!selectedIsAvailable && storedTenantId && page.page >= page.totalPages) {
        writeWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY, "");
        setTenantSelectionError("Your previously selected organization is no longer an active membership. Choose another organization.");
      } else if (!selectedIsAvailable && storedTenantId) {
        setTenantSelectionError("Your saved organization has not loaded yet. Load the next tenant page to restore it.");
      }
    } catch (error) {
      if (requestId === tenantDirectoryRequestId.current) setTenantPageError(getErrorMessage(error));
    } finally {
      if (requestId === tenantDirectoryRequestId.current) setContextsLoadingMore(false);
    }
  }

  function changeHospital(hospitalId: string) {
    departmentDirectoryRequestId.current += 1;
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    writeWorkspaceSelection(workspaceHospitalSelectionKey(selectedTenantId), hospitalId);
    setSelectedHospitalId(hospitalId);
    clearDepartmentContext();
    clearPatientWorkspaceContext();
    setMatchedPatientIdentifier(null);
      setPatients([]);
    setPatientTotal(0);
    setPatientTotalPages(0);
    setPatientPage(1);
    setPatientQuery("");
    setPatientSearchMode("name");
    setHasSearched(false);
    setSearchError("");
    clearRegistrationDraft();
  }

  const loadMoreHospitals = useCallback(async () => {
    if (!user || !apiBaseUrl || !selectedTenantId || hospitalsLoadingMore || hospitalPage >= hospitalTotalPages) return;
    const requestId = hospitalDirectoryRequestId.current;
    const nextPage = hospitalPage + 1;
    setHospitalsLoadingMore(true);
    setHospitalPageError("");
    try {
      const page = await getHospitals(apiBaseUrl,user.access_token,selectedTenantId,nextPage);
      if (requestId !== hospitalDirectoryRequestId.current) return;
      setHospitals(current => mergeDirectoryItems(current,page.items));
      setHospitalPage(page.page);
      setHospitalTotalPages(page.totalPages);
      setHospitalTotalCount(page.totalCount);
    } catch (error) {
      if (requestId === hospitalDirectoryRequestId.current) setHospitalPageError(getErrorMessage(error));
    } finally {
      if (requestId === hospitalDirectoryRequestId.current) setHospitalsLoadingMore(false);
    }
  },[user?.access_token,selectedTenantId,hospitalsLoadingMore,hospitalPage,hospitalTotalPages]);

  const loadMoreDepartments = useCallback(async () => {
    if (!user || !apiBaseUrl || !selectedTenantId || !selectedHospitalId || departmentsLoadingMore || departmentPage >= departmentTotalPages) return;
    const requestId = departmentDirectoryRequestId.current;
    const nextPage = departmentPage + 1;
    setDepartmentsLoadingMore(true);
    setDepartmentPageError("");
    try {
      const page = await listDepartments(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId,nextPage);
      if (requestId !== departmentDirectoryRequestId.current) return;
      setDepartments(current => mergeDirectoryItems(current,page.items));
      setDepartmentPage(page.page);
      setDepartmentTotalPages(page.totalPages);
      setDepartmentTotalCount(page.totalCount);
    } catch (error) {
      if (requestId === departmentDirectoryRequestId.current) setDepartmentPageError(getErrorMessage(error));
    } finally {
      if (requestId === departmentDirectoryRequestId.current) setDepartmentsLoadingMore(false);
    }
  },[user?.access_token,selectedTenantId,selectedHospitalId,departmentsLoadingMore,departmentPage,departmentTotalPages]);

  function changeDepartment(departmentId: string) {
    if (departmentId === selectedDepartmentId) return;
    if (departmentId && !departments.some(item => item.id === departmentId)) return;
    patientSearchRequestId.current += 1;
    setSearchLoading(false);
    availabilitySlotsRequestVersion.current += 1;
    setSlotsLoading(false);

    setSelectedDepartmentId(departmentId);
    // An open patient workspace is bound to the department under which the
    // patient was selected. Require a fresh selection after scope changes.
    clearPatientWorkspaceContext();
    setMatchedPatientIdentifier(null);
      setPatients([]);
    setPatientTotal(0);
    setPatientTotalPages(0);
    setPatientPage(1);
    setPatientQuery("");
    setHasSearched(false);
    setSearchError("");
    setAvailabilitySessions([]);
    setAvailabilitySearchComplete(false);
    setSelectedSessionId("");
    setSlots([]);
    setSelectedSlotStart("");
    setBookingError("");
    setAvailabilityError("");
    setCheckInError("");
    setBookedAppointment(null);
    setQueueEntry(null);
    clearQueueResults();
    setQueueActionError("");
    setQueueActionReason("");
    setWalkInError("");
    setAdmissionRequestContext(null);
  }

  async function refreshHospitals(preferredHospitalId?: string) {
    if (!user || !apiBaseUrl || !selectedTenantId) return;
    setHospitalsLoading(true);
    try {
      const page = await getHospitals(apiBaseUrl,user.access_token,selectedTenantId);
      setHospitals(page.items);
      const nextHospitalId = preferredHospitalId && page.items.some(item => item.id === preferredHospitalId)
        ? preferredHospitalId
        : page.items.some(item => item.id === selectedHospitalId)
          ? selectedHospitalId
          : page.items.length === 1 ? page.items[0].id : "";
      writeWorkspaceSelection(workspaceHospitalSelectionKey(selectedTenantId), nextHospitalId);
      if (nextHospitalId !== selectedHospitalId) changeHospital(nextHospitalId);
      else setSelectedHospitalId(nextHospitalId);
    } finally {
      setHospitalsLoading(false);
    }
  }

  async function refreshDepartments() {
    if (!user || !apiBaseUrl || !selectedTenantId || !selectedHospitalId) {
      setDepartments([]);
      setSelectedDepartmentId("");
      setDepartmentListContextKey("");
      setDepartmentsLoading(false);
      return;
    }
    setDepartmentsLoading(true);
    try {
      const storedDepartmentId = departmentSelectionKey ? readWorkspaceSelection(departmentSelectionKey) : "";
      const currentDepartmentId = departmentListContextKey === departmentSelectionKey ? selectedDepartmentId : "";
      const page = await listDepartments(apiBaseUrl,user.access_token,selectedTenantId,selectedHospitalId);
      const nextDepartmentId = resolveDepartmentSelection(page.items,currentDepartmentId,storedDepartmentId);
      setDepartments(page.items);
      setSelectedDepartmentId(nextDepartmentId);
      setDepartmentListContextKey(departmentSelectionKey);
    } finally {
      setDepartmentsLoading(false);
    }
  }

  return <div className="shell">
    <a className="skip-link" href="#workspace-main">Skip to main content</a>
    <aside className="sidebar">
      <div className="brand"><img className="brand-logo" src="/heapcare-mark.svg" alt="HeapCare logo" width={42} height={42} /><span>HeapCare<small>{translate(locale, "brand.subtitle")}</small></span></div>
      <nav aria-label={translate(locale, "nav.primary")}>
        {canViewOverview && <div className="nav-group">
          <button type="button" id="nav-my-work" className="nav-group-label nav-group-toggle" aria-controls="nav-my-work-links" aria-expanded={isNavigationGroupOpen("my-work")} onClick={() => setNavigationGroupOpen("my-work", !isNavigationGroupOpen("my-work"))}>My work</button>
          <div className="nav-group-links" id="nav-my-work-links" hidden={!isNavigationGroupOpen("my-work")}>
            <Link className={activeSection === "overview" ? "selected" : undefined} aria-current={activeSection === "overview" ? "location" : undefined} to="/overview#overview">Today's work</Link>
          </div>
        </div>}
        {(canReadPatients || canRegisterPatients || canReadAppointments || canManageAppointments || canPublishAvailability || ((canManageQueue || canReadQueue) && (!isClinicalWorkspace || canManageQueue))) && <div className="nav-group">
          <button type="button" id="nav-patient-journey" className="nav-group-label nav-group-toggle" aria-controls="nav-patient-journey-links" aria-expanded={isNavigationGroupOpen("patient-journey")} onClick={() => setNavigationGroupOpen("patient-journey", !isNavigationGroupOpen("patient-journey"))}>Patient journey</button>
          <div className="nav-group-links" id="nav-patient-journey-links" hidden={!isNavigationGroupOpen("patient-journey")}>
            {canReadPatients && <Link className={activeSection === "reception" ? "selected" : undefined} aria-current={activeSection === "reception" ? "location" : undefined} to="/reception#reception">Patient desk</Link>}
            {canRegisterPatients && <Link className={activeSection === "patient-registration" ? "selected" : undefined} aria-current={activeSection === "patient-registration" ? "location" : undefined} to="/patient-registration#patient-registration">Register a patient</Link>}
            {(canReadAppointments || canManageAppointments || canPublishAvailability) && <Link className={activeSection === "appointment-management" ? "selected" : undefined} aria-current={activeSection === "appointment-management" ? "location" : undefined} to="/appointment-management#appointment-management">Appointments</Link>}
            {(canManageQueue || canReadQueue) && (!isClinicalWorkspace || canManageQueue) && <Link className={activeSection === "queue" ? "selected" : undefined} aria-current={activeSection === "queue" ? "location" : undefined} to="/queue#queue">Arrival queue</Link>}
          </div>
        </div>}
        {(isClinicalWorkspace || canReadInpatientRequests || canAccessNursing || canAccessDiagAcute) && <div className="nav-group">
          <button type="button" id="nav-clinical-care" className="nav-group-label nav-group-toggle" aria-controls="nav-clinical-care-links" aria-expanded={isNavigationGroupOpen("clinical-care")} onClick={() => setNavigationGroupOpen("clinical-care", !isNavigationGroupOpen("clinical-care"))}>Clinical care</button>
          <div className="nav-group-links" id="nav-clinical-care-links" hidden={!isNavigationGroupOpen("clinical-care")}>
            {isClinicalWorkspace && <Link className={activeSection === "clinical" ? "selected" : undefined} aria-current={activeSection === "clinical" ? "location" : undefined} to="/clinical#clinical">Clinical worklist</Link>}
            {canReadInpatientRequests && <Link className={activeSection === "admissions" ? "selected" : undefined} aria-current={activeSection === "admissions" ? "location" : undefined} to="/admissions#admissions">Admission decisions</Link>}
            {canAccessNursing && <Link className={activeSection === "nursing" ? "selected" : undefined} aria-current={activeSection === "nursing" ? "location" : undefined} to="/nursing#nursing">Nursing and MAR</Link>}
            {canAccessDiagAcute && <Link className={activeSection === "diagnostics-acute" ? "selected" : undefined} aria-current={activeSection === "diagnostics-acute" ? "location" : undefined} to="/diagnostics-acute#diagnostics-acute">Diagnostics &amp; acute care</Link>}
          </div>
        </div>}
        {(canReadBilling || canReadFacilities || canReadVendors || canManageVendors || canReadRequisitions || canManageRequisitions || canAccessPharmacy || canAccessEnterpriseOps) && <div className="nav-group">
          <button type="button" id="nav-hospital-operations" className="nav-group-label nav-group-toggle" aria-controls="nav-hospital-operations-links" aria-expanded={isNavigationGroupOpen("hospital-operations")} onClick={() => setNavigationGroupOpen("hospital-operations", !isNavigationGroupOpen("hospital-operations"))}>Hospital operations</button>
          <div className="nav-group-links" id="nav-hospital-operations-links" hidden={!isNavigationGroupOpen("hospital-operations")}>
            {canReadBilling && <Link className={activeSection === "billing" ? "selected" : undefined} aria-current={activeSection === "billing" ? "location" : undefined} to="/billing#billing">Billing and payments</Link>}
            {canReadFacilities && <Link className={activeSection === "facilities" ? "selected" : undefined} aria-current={activeSection === "facilities" ? "location" : undefined} to="/facilities#facilities">Facility and beds</Link>}
            {(canReadVendors || canManageVendors) && <Link className={activeSection === "vendors" ? "selected" : undefined} aria-current={activeSection === "vendors" ? "location" : undefined} to="/vendors#vendors">Procurement vendors</Link>}
            {(canReadRequisitions || canManageRequisitions) && <Link className={activeSection === "requisitions" ? "selected" : undefined} aria-current={activeSection === "requisitions" ? "location" : undefined} to="/requisitions#requisitions">Requisition drafts</Link>}
            {canAccessPharmacy && <Link className={activeSection === "pharmacy" ? "selected" : undefined} aria-current={activeSection === "pharmacy" ? "location" : undefined} to="/pharmacy#pharmacy">Pharmacy operations</Link>}
            {canAccessEnterpriseOps && <Link className={activeSection === "enterprise-ops" ? "selected" : undefined} aria-current={activeSection === "enterprise-ops" ? "location" : undefined} to="/enterprise-ops#enterprise-ops">Finance, quality &amp; analytics</Link>}
            {canAccessEcosystem && <Link className={activeSection === "ecosystem-interop" ? "selected" : undefined} aria-current={activeSection === "ecosystem-interop" ? "location" : undefined} to="/ecosystem-interop#ecosystem-interop">Ecosystem &amp; interoperability</Link>}
          </div>
        </div>}
        {(canReadAudit || canAccessGovernance || canReadStaff || canManageStaff || (canAccessIdentifierPolicy && !!selectedHospitalId) || canManageMemberships || canManageRoleDefinitions) && <div className="nav-group">
          <button type="button" id="nav-administration" className="nav-group-label nav-group-toggle" aria-controls="nav-administration-links" aria-expanded={isNavigationGroupOpen("administration")} onClick={() => setNavigationGroupOpen("administration", !isNavigationGroupOpen("administration"))}>Administration</button>
          <div className="nav-group-links" id="nav-administration-links" hidden={!isNavigationGroupOpen("administration")}>
            {(canReadStaff || canManageStaff) && <Link className={activeSection === "staff-management" ? "selected" : undefined} aria-current={activeSection === "staff-management" ? "location" : undefined} to="/staff-management#staff-management">Staff and providers</Link>}
            {canAccessIdentifierPolicy && selectedHospitalId && <Link className={activeSection === "mrn-policy" ? "selected" : undefined} aria-current={activeSection === "mrn-policy" ? "location" : undefined} to="/mrn-policy#mrn-policy">Patient identifiers</Link>}
            {canManageMemberships && <Link className={activeSection === "memberships" ? "selected" : undefined} aria-current={activeSection === "memberships" ? "location" : undefined} to="/memberships#memberships">Team access</Link>}
            {canManageRoleDefinitions && <Link className={activeSection === "roles" ? "selected" : undefined} aria-current={activeSection === "roles" ? "location" : undefined} to="/roles#roles">Roles and permissions</Link>}
            {canReadAudit && <Link className={activeSection === "audit" ? "selected" : undefined} aria-current={activeSection === "audit" ? "location" : undefined} to="/audit#audit">Audit and compliance</Link>}
            {canAccessGovernance && <Link className={activeSection === "governance" ? "selected" : undefined} aria-current={activeSection === "governance" ? "location" : undefined} to="/governance#governance">Governance and privacy</Link>}
          </div>
        </div>}
        {isPlatformOperator && <div className="nav-group">
          <button type="button" id="nav-platform" className="nav-group-label nav-group-toggle" aria-controls="nav-platform-links" aria-expanded={isNavigationGroupOpen("platform")} onClick={() => setNavigationGroupOpen("platform", !isNavigationGroupOpen("platform"))}>Platform</button>
          <div className="nav-group-links" id="nav-platform-links" hidden={!isNavigationGroupOpen("platform")}>
            <Link className={activeSection === "platform-tenants" ? "selected" : undefined} aria-current={activeSection === "platform-tenants" ? "location" : undefined} to="/platform-tenants#platform-tenants">Tenant lifecycle</Link>
          </div>
        </div>}
        {!isClinicalWorkspace && !canReadInpatientRequests && !canAccessNursing && !canReadPatients && !canManageAppointments && !canReadQueue && !canReadBilling && !canRegisterPatients && !canReadFacilities && !canReadVendors && !canManageVendors && !canReadRequisitions && !canManageRequisitions && !canAccessIdentifierPolicy && !canReadAppointments && !canPublishAvailability && !canReadStaff && !canManageStaff && !canViewOverview && !canManageMemberships && !canManageRoleDefinitions && !canReadAudit && !isPlatformOperator && <span className="inline-status">No workspace modules are assigned to this membership.</span>}
      </nav>
      <footer>
        {user && <button type="button" className="sidebar-change-password" onClick={() => setChangePasswordOpen(open => !open)} style={{ marginBottom: "0.5rem", width: "100%", background: "rgba(255,255,255,0.08)", color: "#e7f1f8", border: "1px solid rgba(255,255,255,0.22)", borderRadius: "8px", padding: "0.45rem 0.75rem", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer" }}>Change password</button>}
        Secure by design<br/><small>{isPlatformOperator && activeSection==="platform-tenants" ? "Platform control plane" : "Tenant-scoped access"}</small>
      </footer>
    </aside>
    <main className="content" id="workspace-main" tabIndex={-1}>
      <header>
        <div><label>{activeSection==="platform-tenants" ? "HEAPCARE PLATFORM" : activeSection==="overview" ? "MY WORK" : "HOSPITAL OPERATIONS"}</label><h1>{activeWorkspaceTitle}</h1></div>
        <div className="session">
          {sessionLoading ? "Checking session…" : user ?
            <><span>{String(user.profile.name ?? user.profile.preferred_username ?? "Signed-in user")}</span>
            <button onClick={() => userManager?.signoutRedirect()}>{translate(locale, "session.signOut")}</button></> :
            <button disabled={!isAuthenticationConfigured || signingIn} onClick={() => {
              if (!userManager) return;
              setSigningIn(true);
              setAuthError("");
              void userManager.signinRedirect().catch((err: unknown) => {
                setSigningIn(false);
                setAuthError(err instanceof Error ? `Sign-in could not be started: ${err.message}` : "Sign-in could not be started. Please try again.");
              });
            }}>{signingIn ? "Connecting…" : translate(locale, "session.signIn")}</button>}
          <LocaleSelector />
        </div>
      </header>
      {changePasswordOpen && user && apiBaseUrl && (
        <ChangePasswordPanel
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          onClose={() => setChangePasswordOpen(false)}
        />
      )}

      {authError && <div className="notice" role="alert">{authError}</div>}
      {platformOperatorError && <div className="notice" role="status">{platformOperatorError}</div>}
      {!isAuthenticationConfigured && <div className="notice" role="status"><b>Authentication setup required.</b> Configure the OIDC environment variables before enabling staff sign-in.</div>}
      {user && !apiBaseUrl && <div className="notice" role="alert">Set VITE_API_BASE_URL to connect this workspace to HeapCare.Api.</div>}
      {user && apiBaseUrl && <>
        <section className="context-panel">
          <div className="context-intro">
            <label>ACTIVE ORGANIZATION</label>
            <h2>{selectedContext?.tenantName ?? "Select your organization context"}</h2>
            <p>{selectedHospital
              ? `Hospital: ${selectedHospital.name}. Your current workspace is scoped to this hospital within the selected organization.`
              : selectedContext
                ? `Organization ${selectedContext.tenantName} is selected. Choose a hospital within this organization to continue.`
                : "Only active tenant memberships assigned to your validated sign-in are listed."}</p>
            {selectedContext && <div className="context-tags">
              <span>Role: {selectedContext.role}</span>
              <span>{selectedHospital ? `Hospital: ${selectedHospital.name}` : "Hospital: required"}</span>
              {selectedHospital && <span>{selectedDepartment ? `Department: ${selectedDepartment.name}` : "Department: not selected"}</span>}
            </div>}
          </div>
          <div className="context-controls">
            <label htmlFor="tenant-select">Tenant</label>
            <select id="tenant-select" value={selectedTenantId} onChange={event => changeTenant(event.target.value)} disabled={contextsLoading || contextsLoadingMore || contexts.length === 0 || isWorkflowBusy}>
              <option value="">Select a tenant</option>
              {contexts.map(context => <option key={context.tenantId} value={context.tenantId}>{context.tenantName} · {context.role}</option>)}
            </select>
            <ContextDirectoryPagination
              page={tenantPage}
              totalPages={tenantTotalPages}
              totalCount={tenantTotalCount}
              itemLabel="tenants"
              loading={contextsLoadingMore}
              disabled={contextsLoading || isWorkflowBusy}
              error={tenantPageError}
              onLoadMore={() => void loadMoreTenants()}
            />
            <label htmlFor="hospital-select">Hospital</label>
            <select id="hospital-select" value={selectedHospitalId} onChange={event => changeHospital(event.target.value)} disabled={!selectedTenantId || hospitalsLoading || hospitals.length === 0 || isWorkflowBusy}>
              <option value="">Select a hospital</option>
              {hospitals.map(hospital => <option key={hospital.id} value={hospital.id}>{hospital.name}{hospital.code ? ` · ${hospital.code}` : ""}</option>)}
            </select>
            <ContextDirectoryPagination
              page={hospitalPage}
              totalPages={hospitalTotalPages}
              totalCount={hospitalTotalCount}
              itemLabel="hospitals"
              loading={hospitalsLoadingMore}
              disabled={!selectedTenantId || hospitalsLoading || isWorkflowBusy}
              error={hospitalPageError}
              onLoadMore={() => void loadMoreHospitals()}
            />
            <DepartmentContextSelector
              departments={departments}
              selectedDepartmentId={selectedDepartmentId}
              loading={departmentsLoading}
              error={departmentsError}
              disabled={!selectedHospitalId || isWorkflowBusy}
              onChange={changeDepartment}
            />
            <ContextDirectoryPagination
              page={departmentPage}
              totalPages={departmentTotalPages}
              totalCount={departmentTotalCount}
              itemLabel="departments"
              loading={departmentsLoadingMore}
              disabled={!selectedHospitalId || departmentsLoading || isWorkflowBusy}
              error={departmentPageError}
              onLoadMore={() => void loadMoreDepartments()}
            />
          </div>
          {contextsLoading && <p className="inline-status" role="status">Loading your active tenant memberships…</p>}
          {contextsError && <p className="inline-error" role="alert">{contextsError}</p>}
          {tenantSelectionError && <p className="inline-status" role="status">{tenantSelectionError}</p>}
          {!contextsLoading && !contextsError && contexts.length === 0 && !platformOperatorLoading && !isPlatformOperator && !localPlatformBootstrapEnabled && <p className="inline-status">No active tenant membership was found for this identity. Contact your HeapCare administrator or <a href="https://heapcare.in/demo" target="_blank" rel="noopener noreferrer">request demo credentials</a>.</p>}
          {!contextsLoading && !contextsError && contexts.length === 0 && !platformOperatorLoading && isPlatformOperator && <p className="inline-status">Platform operator access is active. Use Platform tenants to provision and manage customer tenants.</p>}
          {!contextsLoading && !contextsError && contexts.length === 0 && localPlatformBootstrapEnabled && !platformOperatorLoading && !platformOperatorError && !isPlatformOperator && <p className="inline-status">No active tenant membership is available yet. If you recently accepted an invitation, wait for your HeapCare administrator to activate your organization and then refresh.</p>}
          {selectedContext && <p className="context-scope">Role: <strong>{selectedContext.role}</strong> · {selectedContext.scopes.map(scope => scope.scopeType).join(", ")} scope</p>}
          {hospitalsLoading && <p className="inline-status" role="status">Loading hospitals available to this membership…</p>}
          {hospitalsError && <p className="inline-error" role="alert">{hospitalsError}</p>}
          {selectedTenantId && !hospitalsLoading && !hospitalsError && hospitals.length === 0 && <p className="inline-status">No hospitals are available in the selected tenant or within your assigned scope.</p>}
          {departmentsLoading && selectedHospitalId && <p className="inline-status" role="status">Loading departments available to this membership…</p>}
          {departmentsError && <p className="inline-error" role="alert">{departmentsError}</p>}
          {selectedHospitalId && !departmentsLoading && !departmentsError && departments.length === 0 && <p className="inline-status">No departments are available in the selected hospital context.</p>}
        </section>

        {canReadPatients && openPatientWorkspaces.length > 0 &&
          (activeSection === "reception" || activeSection === "appointment-management" || activeSection === "queue") && (
            <PatientWorkspaceTabs
              patients={openPatientWorkspaces}
              activePatientId={selectedPatient?.id ?? null}
              disabled={isWorkflowBusy}
              limitReached={patientWorkspaceLimitReached}
              onSelectPatient={activatePatientWorkspace}
              onClosePatient={closePatientWorkspace}
            />
          )}

        {canViewOverview && selectedHospital && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "overview"}><HospitalOverview
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospital.id}
          hospitalName={selectedHospital.name}
          departments={departments}
          preferredDepartmentId={selectedDepartmentId}
          onDepartmentChange={changeDepartment}
          timeZoneId={hospitalTimeZone}
          canReadAppointments={canReadAppointments}
          canPublishAvailability={canPublishAvailability}
          canReadQueue={canReadQueue}
          canManageQueue={canManageQueue}
          canReadCollection={canReadDailyCollection}
          canReadBilling={canReadBilling}
          canManageBilling={hasPermission("billing.invoice.manage")}
          canReadPatients={canReadPatients}
          canRegisterPatients={canRegisterPatients}
          canReadClinical={isClinicalWorkspace}
          canManageClinicalEncounter={hasPermission("encounter.manage")}
          canOpenAdmissions={canReadInpatientRequests}
          primaryRole={selectedContext?.role ?? ""}
          canReadStaff={canReadStaff}
          canReadFacilities={canReadFacilities}
          canReadIdentifierPolicy={canReadIdentifierPolicy}
          canReadBillingCatalogue={hasPermission("billing.invoice.read")}
          canManageMemberships={canManageMemberships}
          onOpenClinicalWorkItem={(queueEntryId, departmentId, businessDate) => {
            changeDepartment(departmentId);
            setQueueDate(businessDate);
            setClinicalQueueHandoff({ queueEntryId, departmentId, businessDate, tenantId: selectedTenantId, hospitalId: selectedHospitalId });
          }}
          onOpenBillingWorkItem={(departmentId, businessDate, visit) => {
            changeDepartment(departmentId);
            setQueueDate(businessDate);
            setBillingWorkHandoff(visit ? { ...visit, departmentId, businessDate, tenantId: selectedTenantId, hospitalId: selectedHospitalId } : null);
          }}
          isActive={activeSection === "overview"}
        /></div>}

        {localPlatformBootstrapEnabled && !platformOperatorLoading && !platformOperatorError && !isPlatformOperator && !contextsLoading && !contextsError && contexts.length===0 && user && <details className="search-panel local-bootstrap-disclosure"><summary>First-time local installation? Set up the initial platform operator</summary><PlatformOnboarding user={user} onComplete={async()=>{const page=await getCurrentUserTenantContexts(apiBaseUrl??"",user.access_token);setContexts(page.items);setSelectedTenantId(page.items[0]?.tenantId??"");}}/></details>}

        {isPlatformOperator && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "platform-tenants"}><PlatformTenantManagement
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          currentIssuer={String(user.profile.iss ?? "")}
          onBusyChange={setPlatformBusy}
        /></div>}

        {canReadFacilities && selectedContext && selectedTenantId && <div className="workspace-route" hidden={activeSection !== "facilities"}><FacilityManagement
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospital={selectedHospital}
          departments={departments}
          departmentsLoading={departmentsLoading}
          permissions={effectiveContextPermissions}
          scopes={selectedContext.scopes ?? []}
          canReadSiteRegistry={canReadSiteRegistry}
          canWriteSiteRegistry={canWriteSiteRegistry}
          canReadAssets={canReadAssets}
          canManageAssets={canManageAssets}
          canReadAssetServiceHistory={canReadAssetServiceHistory}
          canRecordAssetServiceHistory={canRecordAssetServiceHistory}
          onRefreshHospitals={refreshHospitals}
          onRefreshDepartments={refreshDepartments}
          onBusyChange={setFacilityBusy}
        /></div>}

        {(canReadVendors || canManageVendors) && selectedHospital && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "vendors"}><ProcurementVendorWorkspace
          key={`${selectedTenantId}:${selectedHospital.id}`}
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospital.id}
          hospitalName={selectedHospital.name}
          canRead={canReadVendors}
          canManage={canManageVendors}
          isActive={activeSection === "vendors"}
          onBusyChange={setProcurementBusy}
        /></div>}

        {(canReadRequisitions || canManageRequisitions) && selectedHospital && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "requisitions"}><ProcurementRequisitionWorkspace
          key={`${selectedTenantId}:${selectedHospital.id}`}
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospital.id}
          hospitalName={selectedHospital.name}
          canRead={hasPermission("procurement.requisition.read")}
          canManage={canManageRequisitions}
          permissions={effectiveContextPermissions}
          isActive={activeSection === "requisitions"}
          onBusyChange={setProcurementBusy}
        /></div>}

        {canAccessPharmacy && selectedHospital && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "pharmacy"}><PharmacyWorkspace
          key={`${selectedTenantId}:${selectedHospital.id}`}
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospital.id}
          hospitalName={selectedHospital.name}
          permissions={effectiveContextPermissions}
          isActive={activeSection === "pharmacy"}
          onBusyChange={setProcurementBusy}
        /></div>}

        {(canReadStaff || canManageStaff) && selectedHospital && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "staff-management"}><StaffManagement
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospital.id}
          hospitalName={selectedHospital.name}
          departments={departments}
          departmentsLoading={departmentsLoading}
          canRead={canReadStaff}
          canManage={canManageStaff}
          permissions={effectiveContextPermissions}
          canReadAccounts={canManageMemberships}
          onBusyChange={setStaffManagementBusy}
          onDirectoryChanged={() => setStaffDirectoryRevision(current => current + 1)}
        /></div>}

        {canAccessIdentifierPolicy && selectedHospital && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "mrn-policy"}><PatientIdentifierPolicyManagement
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospital.id}
          hospitalName={selectedHospital.name}
          canRead={canReadIdentifierPolicy}
          canManage={canManageIdentifierPolicy}
          onBusyChange={setIdentifierPolicyBusy}
        /></div>}

        {canManageMemberships && selectedContext && selectedTenantId && <div className="workspace-route" hidden={activeSection !== "memberships"}><TenantMembershipManagement
          key={selectedTenantId}
          isActive={activeSection === "memberships"}
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          currentIssuer={String(user.profile.iss ?? "")}
          currentSubject={String(user.profile.sub ?? "")}
          permissions={effectiveContextPermissions}
          scopes={selectedContext.scopes ?? []}
          hospitals={hospitals}
          roleRevision={tenantRoleRevision}
          onBusyChange={setMembershipBusy}
        /></div>}

        {canReadAudit && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "audit"}>
          <AuditEventWorkspace
            key={selectedTenantId}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            canRead={canReadAudit}
            isActive={activeSection === "audit"}
          />
        </div>}

        {canManageRoleDefinitions && selectedContext && selectedTenantId && <div className="workspace-route" hidden={activeSection !== "roles"}><TenantRoleManagement
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          permissions={effectiveContextPermissions}
          scopes={selectedContext.scopes ?? []}
          onBusyChange={setRoleManagementBusy}
          onRolesChanged={() => setTenantRoleRevision(value => value + 1)}
        /></div>}

        {canReadPatients && <div className="workspace-route" hidden={activeSection !== "reception"}>
          <ReceptionWorkspace
            hasSelectedHospital={!!selectedHospitalId}
            canRegisterPatients={canRegisterPatients}
            canStartWalkIn={canManageQueue}
            canAccessQueue={canReadQueue || canManageQueue}
            bookedAppointment={bookedAppointment}
            queueEntry={queueEntry}
            patientSearchMode={patientSearchMode}
            patientQuery={patientQuery}
            searchLoading={searchLoading}
            isWorkflowBusy={isWorkflowBusy}
            canReadPatientIdentifiers={canReadPatientIdentifiers}
            searchError={searchError}
            hasSearched={hasSearched}
            patientPage={patientPage}
            patientTotal={patientTotal}
            patientTotalPages={patientTotalPages}
            patients={patients}
            selectedPatientId={selectedPatient?.id}
            matchedPatientIdentifier={matchedPatientIdentifier}
            canBookAppointments={canManageAppointments}
            onSearchModeChange={mode => {
              patientSearchRequestId.current += 1;
              setSearchLoading(false);
              setPatientSearchMode(mode);
              setPatientQuery("");
              setMatchedPatientIdentifier(null);
              setHasSearched(false);
              setPatients([]);
              setPatientTotal(0);
              setPatientTotalPages(0);
              setSearchError("");
            }}
            onQueryChange={query => {
              patientSearchRequestId.current += 1;
              setSearchLoading(false);
              setPatientQuery(query);
              setMatchedPatientIdentifier(null);
              setHasSearched(false);
              setPatients([]);
              setPatientTotal(0);
              setPatientTotalPages(0);
              setSearchError("");
            }}
            onSearch={handlePatientSearch}
            onSelectPatient={activatePatientWorkspace}
          />
        </div>}


        {canManageAppointments && <div className="workspace-route" hidden={activeSection !== "appointment-management"}>
          <AppointmentBookingWorkspace hasSelectedPatient={!!selectedPatient && canReadPatients} canReturnToReception={canReadPatients} canStartWalkIn={canManageQueue} canAccessQueue={canReadQueue || canManageQueue} selectedPatientName={selectedPatient && canReadPatients ? patientName(selectedPatient) : ""} departments={departments} selectedDepartmentId={selectedDepartmentId} selectedDepartmentName={selectedDepartment?.name || ""} departmentsLoading={departmentsLoading} departmentsError={departmentsError} isWorkflowBusy={isWorkflowBusy} appointmentDate={appointmentDate} availabilityLoading={availabilityLoading} availabilitySearchComplete={availabilitySearchComplete} availabilityError={availabilityError} availabilitySessions={availabilitySessions} selectedSessionId={selectedSessionId} slotsLoading={slotsLoading} slots={slots} selectedSlotStart={selectedSlotStart} selectedSessionTimeZoneId={selectedSession?.timeZoneId} hospitalTimeZoneId={hospitalTimeZone} bookedAppointment={bookedAppointment} appointmentReason={appointmentReason} bookingLoading={bookingLoading} bookingError={bookingError} checkInLoading={checkInLoading} checkInError={checkInError} queueEntry={queueEntry}
            onDepartmentChange={value=>{changeDepartment(value);setAvailabilitySessions([]);setAvailabilitySearchComplete(false);setAvailabilityError("");setSlots([]);setSelectedSessionId("");setSelectedSlotStart("");setBookedAppointment(null);setQueueEntry(null);}}
            onAppointmentDateChange={value=>{setAppointmentDate(value);setAvailabilitySessions([]);setAvailabilitySearchComplete(false);setAvailabilityError("");setSlots([]);setSelectedSessionId("");setSelectedSlotStart("");}}
            onLoadAvailability={loadAvailability} onSelectSession={selectAvailabilitySession} onSelectSlot={setSelectedSlotStart} onSubmit={handleBookAppointment} onAppointmentReasonChange={setAppointmentReason} onCheckIn={handleAppointmentCheckIn}
          />
        </div>}

        {(canReadAppointments || canManageAppointments || canPublishAvailability) && selectedTenantId && selectedHospitalId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "appointment-management"}><AppointmentManagement
          key={`${selectedTenantId}:${selectedHospitalId}:${selectedDepartmentId}:${hospitalTimeZone}`}
          baseUrl={apiBaseUrl}
          accessToken={user.access_token}
          tenantId={selectedTenantId}
          hospitalId={selectedHospitalId}
          hospitalTimeZoneId={hospitalTimeZone}
          departments={departments}
          departmentsLoading={departmentsLoading}
          preferredDepartmentId={selectedDepartmentId}
          isActive={activeSection === "appointment-management"}
          onDepartmentChange={changeDepartment}
          canRead={canReadAppointments}
          canManage={canManageAppointments}
          canReadStaff={canReadStaff}
          canPublishAvailability={canPublishAvailability}
          staffRevision={staffDirectoryRevision}
          onBusyChange={setAppointmentManagementBusy}
          onAppointmentUpdated={updated => {
            if (bookedAppointment?.id !== updated.id) return;
            setBookedAppointment(updated);
            if (updated.status.toLowerCase() === "cancelled") {
              setAvailabilitySessions([]);
              setAvailabilitySearchComplete(false);
              setAvailabilityError("");
              setSelectedSessionId("");
              setSlots([]);
              setSelectedSlotStart("");
              setBookingError("");
              setCheckInError("");
              setQueueEntry(null);
              clearQueueResults();
            }
          }}
        /></div>}

        {(canManageQueue || canReadQueue) && selectedTenantId && selectedHospitalId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "queue"}>
          <QueueWorkspace hasSelectedPatient={!!selectedPatient && canReadPatients} canReturnToReception={canReadPatients} canCheckInAppointment={canManageAppointments} canOpenConsultation={isClinicalWorkspace} selectedPatientName={selectedPatient && canReadPatients ? patientName(selectedPatient) : ""} selectedDepartmentName={selectedDepartment?.name || ""} selectedDepartmentId={selectedDepartmentId} departments={departments} departmentsLoading={departmentsLoading} isWorkflowBusy={isWorkflowBusy} isActive={activeSection === "queue"} hospitalTimeZone={hospitalTimeZone} walkInLoading={walkInLoading} walkInError={walkInError} queueEntry={queueEntry} bookedAppointment={bookedAppointment} queueDate={queueDate} queueLoading={queueLoading} queueLoadingMore={queueLoadingMore} queueSearchComplete={queueSearchComplete} queueError={queueError} queuePage={queuePage} queueTotalCount={queueTotalCount} queueTotalPages={queueTotalPages} canManageQueue={canManageQueue} canReadQueue={canReadQueue} queueEntries={queueEntries} queueActionReason={queueActionReason} queueActionError={queueActionError} queueActionLoadingId={queueActionLoadingId}
            onHospitalTimeZoneChange={setHospitalTimeZone} onWalkIn={handleWalkIn} onDepartmentChange={changeDepartment} onQueueDateChange={value=>{setQueueDate(value);clearQueueResults();}} onLoadQueue={loadQueue} onLoadMoreQueue={()=>void loadQueue(queuePage + 1,true)} onQueueActionReasonChange={setQueueActionReason} onQueueAction={handleQueueAction}
            onOpenConsultation={(entry)=>{changeDepartment(entry.departmentId);setQueueDate(entry.queueDateLocal);setClinicalQueueHandoff({queueEntryId:entry.id,departmentId:entry.departmentId,businessDate:entry.queueDateLocal,tenantId:selectedTenantId,hospitalId:selectedHospitalId});navigate("/clinical#clinical");}}
          />
        </div>}

        {canReadBilling && selectedTenantId && selectedHospitalId && user && <div className="workspace-route" hidden={activeSection !== "billing"}><BillingWorkspace key={`${selectedTenantId}:${selectedHospitalId}:${selectedDepartmentId}`} baseUrl={apiBaseUrl} accessToken={user.access_token} tenantId={selectedTenantId} hospitalId={selectedHospitalId} hospitalName={selectedHospital?.name ?? ""} departments={departments} departmentsLoading={departmentsLoading} permissions={effectiveContextPermissions} preferredDepartmentId={selectedDepartmentId} preferredBusinessDate={queueDate} onBusinessDateChange={setQueueDate} handoffVisit={billingWorkHandoff} onHandoffResolved={(target) => setBillingWorkHandoff(current => current && current.tokenNumber === target.tokenNumber && current.checkedInAtUtc === target.checkedInAtUtc && current.departmentId === target.departmentId && current.businessDate === target.businessDate ? null : current)} onDepartmentChange={changeDepartment} isActive={activeSection === "billing"}/></div>}

        {isClinicalWorkspace && selectedTenantId && selectedHospitalId && user && <div className="workspace-route" hidden={activeSection !== "clinical"}><ClinicalWorkspace key={`${selectedTenantId}:${selectedHospitalId}:${selectedDepartmentId}`} baseUrl={apiBaseUrl} accessToken={user.access_token} tenantId={selectedTenantId} hospitalId={selectedHospitalId} departments={departments} departmentsLoading={departmentsLoading} permissions={effectiveContextPermissions} isActive={activeSection === "clinical"} preferredDepartmentId={selectedDepartmentId} preferredBusinessDate={queueDate} timeZoneId={hospitalTimeZone} onDepartmentChange={changeDepartment} onBusinessDateChange={setQueueDate} onBusyChange={setClinicalBusy} handoffQueueEntryId={clinicalQueueHandoff?.queueEntryId ?? null} onHandoffResolved={(queueEntryId) => setClinicalQueueHandoff(current => current?.queueEntryId === queueEntryId ? null : current)} onAdmissionRequestEncounterChange={reportAdmissionRequestEncounter}/></div>}
        {admissionRequestContext &&
          activeSection === "clinical" &&
          isClinicalWorkspace &&
          effectiveContextPermissions.includes("inpatient.admission.request") &&
          admissionRequestContext.tenantId === selectedTenantId &&
          admissionRequestContext.hospitalId === selectedHospitalId &&
          user &&
          admissionRequestContext.accessToken === user.access_token &&
          apiBaseUrl && (
            <div className="workspace-route">
              <InpatientAdmissionRequestPanel
                baseUrl={apiBaseUrl}
                accessToken={user.access_token}
                tenantId={selectedTenantId}
                hospitalId={selectedHospitalId}
                encounter={admissionRequestContext.encounter}
                departments={departments}
              />
            </div>
          )}
        {canAccessDiagAcute && selectedTenantId && selectedHospitalId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "diagnostics-acute"}>
          <DiagnosticsAcuteWorkspace
            key={`diag:${selectedTenantId}:${selectedHospitalId}`}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            hospitalId={selectedHospitalId}
            permissions={effectiveContextPermissions}
          />
        </div>}
        {canAccessNursing && selectedTenantId && selectedHospitalId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "nursing"}>
          <NursingMarWorkspace
            key={`nursing:${selectedTenantId}:${selectedHospitalId}`}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            hospitalId={selectedHospitalId}
            permissions={effectiveContextPermissions}
          />
        </div>}
        {canAccessEcosystem && selectedTenantId && selectedHospitalId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "ecosystem-interop"}>
          <Wave4EcosystemWorkspace
            key={`w4:${selectedTenantId}:${selectedHospitalId}`}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            hospitalId={selectedHospitalId}
            permissions={effectiveContextPermissions}
          />
        </div>}
        {canAccessEnterpriseOps && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "enterprise-ops"}>
          <Wave3OperationsWorkspace
            key={`w3:${selectedTenantId}:${selectedHospitalId}`}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            hospitalId={selectedHospitalId}
            permissions={effectiveContextPermissions}
          />
        </div>}
        {canAccessGovernance && selectedTenantId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "governance"}>
          <GovernanceAndFacilityOpsWorkspace
            key={`gov:${selectedTenantId}:${selectedHospitalId}`}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            hospitalId={selectedHospitalId}
            permissions={effectiveContextPermissions}
          />
        </div>}
        {canReadInpatientRequests && selectedTenantId && selectedHospitalId && user && apiBaseUrl && <div className="workspace-route" hidden={activeSection !== "admissions"}>
          <InpatientAdmissionDesk
            key={JSON.stringify({
              tenantId: selectedTenantId,
              hospitalId: selectedHospitalId,
              roleAssignments: selectedContext?.roleAssignments ?? selectedContext?.scopes ?? [],
              permissions: effectiveContextPermissions
            })}
            baseUrl={apiBaseUrl}
            accessToken={user.access_token}
            tenantId={selectedTenantId}
            hospitalId={selectedHospitalId}
            departments={departments}
            permissions={effectiveContextPermissions}
          />
        </div>}

        {canRegisterPatients && <div className="workspace-route" hidden={activeSection !== "patient-registration"}>
          <PatientRegistrationWorkspace
            hospitalSelected={!!selectedHospitalId}
            hospitalTimeZoneId={hospitalTimeZone}
            canReturnToReception={canReadPatients}
            givenName={registrationGivenName}
            middleName={registrationMiddleName}
            familyName={registrationFamilyName}
            dateOfBirth={registrationDob}
            duplicateLoading={duplicateLoading}
            duplicateError={duplicateError}
            duplicateCheck={duplicateCheck}
            duplicateAcknowledged={duplicateAcknowledged}
            registrationLoading={registrationLoading}
            registrationError={registrationError}
            registrationSuccess={registrationSuccess}
            onGivenNameChange={value => { setRegistrationGivenName(value); resetRegistrationReview(); }}
            onMiddleNameChange={value => { setRegistrationMiddleName(value); resetRegistrationReview(); }}
            onFamilyNameChange={value => { setRegistrationFamilyName(value); resetRegistrationReview(); }}
            onDateOfBirthChange={value => { setRegistrationDob(value); resetRegistrationReview(); }}
            onCheckDuplicates={handleDuplicateCheck}
            onDuplicateAcknowledgedChange={setDuplicateAcknowledged}
            onSubmit={handlePatientRegistration}
          />
        </div>}
      </>}

      {!user && !sessionLoading && <section className="hero"><label>YOUR HOSPITAL, ONE WORKSPACE</label><h2>Good care starts with<br/><em>connected workflows.</em></h2><p>Sign in with your hospital identity to access the work areas assigned to you.</p><p className="hero-cta-row"><a className="hero-demo-link" href="https://heapcare.in/demo" target="_blank" rel="noopener noreferrer">Need demo credentials? Request a Demo →</a><Link className="hero-secondary-link" to="/forgot-password">Forgot password?</Link><a className="hero-secondary-link" href="https://heapcare.in/mobile" target="_blank" rel="noopener noreferrer">Download Android App</a></p><div className="symbol" aria-hidden="true">✚</div></section>}
      <footer className="pagefoot">HeapCare · Hospital information workspace <span>API authorization is enforced on every request.</span></footer>
      <SignInLoadingOverlay visible={signingIn} onCancel={() => setSigningIn(false)} />
    </main>
  </div>;
}

export function App() {
  return <Routes>
    <Route path="/auth/callback" element={<Callback/>}/>
    <Route path="/auth/silent-callback" element={<SilentCallback/>}/>
    <Route path="/accept-invitation" element={<InvitationAcceptance/>}/>
    <Route path="/forgot-password" element={<ForgotPasswordPage/>}/>
    <Route path="/reset-password" element={<ResetPasswordPage/>}/>
    <Route path="*" element={<Workspace/>}/>
  </Routes>;
}
