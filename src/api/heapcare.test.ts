import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import type { TenantMembershipScopeInput } from "./heapcare";
import { createPatientIdentifierPolicy, getPatientIdentifierPolicy } from "./heapcare";
import { addStaffAssignment, createStaffProfile, endStaffAssignment, setStaffProfileActive, updateStaffProfile } from "./heapcare";
import { cancelAppointment, createAvailabilitySession, listAppointments, listStaffProfiles, rescheduleAppointment } from "./heapcare";
import { activatePlatformTenant,bootstrapPlatformOperator,closePlatformTenant,createDepartment,createHospital,createPlatformTenant,getPlatformOperatorStatus,listPlatformTenants,provisionInitialTenantAdministrator,suspendPlatformTenant } from "./heapcare";
import { createBed, createRoom, createWard, deleteBed, deleteDepartment, deleteHospital, deleteRoom, deleteWard, getDepartment, getHospital, listBeds, listRooms, listWards, updateBed, updateDepartment, updateHospital, updateRoom, updateWard } from "./heapcare";
import { createTenantMembership, createTenantRoleAssignment, deactivateTenantMembership, expireTenantRoleAssignment, listTenantMemberships, listTenantRoleAssignments, listTenantRoleAssignmentHistory, reactivateTenantMembership, revokeTenantRoleAssignment, updateTenantMembership, updateTenantRoleAssignmentScopes } from "./heapcare";
import {
  acknowledgePharmacyHandoff,
  cancelOpdPrescription,
  createOpdPrescriptionDraft,
  listMedicationCatalogue,
  listOpdPrescriptionsForEncounter,
  rejectPharmacyHandoff,
  signOpdPrescription,
  updateOpdPrescriptionDraft
} from "./heapcare";
import { addOpdEncounterAmendment,cancelOpdEncounter,closeOpdEncounter,createOpdEncounterFromQueue,getDepartmentPatient,getHospitalPatient,getInvoiceForVisit,listBillingPayments,listOpdPatientClinicalHistory,listOpdPatientPrescriptionHistory,getOpdEncounterForQueue,signOpdEncounter,updateOpdEncounterNote,assignPatientMedicalRecordNumber,findPatientByMrn,bookAppointment,checkInAppointment,checkPatientDuplicateCandidates,createWalkIn,getAppointmentSlots,getCurrentUserTenantContexts,getHospitals,listAvailabilitySessions,listDepartments,listQueue,registerPatient,searchPatients,transitionQueueEntry } from "./heapcare";

describe("HeapCare API client",()=>{
 const fetchMock=vi.fn();

 beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);});
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

 it("discovers current-user tenant contexts without trusting a tenant header",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[{tenantId:"tenant-1",tenantName:"Hospital Group",tenantSlug:"hospital-group",role:"PatientRegistrar",scopes:[{scopeType:"Hospital",hospitalId:"hospital-1",departmentId:null}],permissions:["patient.read","patient.register"]}],page:1,pageSize:100,totalCount:1,totalPages:1}),{status:200}));
  const contexts=await getCurrentUserTenantContexts("https://api.example.test/","access-token");
  expect(contexts.items[0].permissions).toEqual(["patient.read","patient.register"]);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/me/tenant-contexts?page=1&pageSize=100");
  const headers=new Headers(options.headers);
  expect(headers.get("Authorization")).toBe("Bearer access-token");
  expect(headers.has("X-Tenant-ID")).toBe(false);
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("loads a later hospital directory page with the selected tenant scope",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
   items:[{id:"hospital-101",name:"North Campus",code:"NORTH"}],
   page:2,pageSize:100,totalCount:145,totalPages:2
  }),{status:200}));
  const page=await getHospitals("https://api.example.test","access-token","tenant-123",2);
  expect(page.items[0].id).toBe("hospital-101");
  expect(page.totalPages).toBe(2);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals?page=2&pageSize=100");
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer access-token");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("loads a later department directory page under the selected hospital and tenant",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
   items:[{id:"department-101",hospitalId:"hospital-456",name:"Neurology",code:"NEU"}],
   page:2,pageSize:100,totalCount:120,totalPages:2
  }),{status:200}));
  const page=await listDepartments("https://api.example.test","access-token","tenant-123","hospital-456",2);
  expect(page.items[0].name).toBe("Neurology");
  expect(page.page).toBe(2);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/departments?page=2&pageSize=100");
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer access-token");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("loads a later current-user tenant context page without a tenant header",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
   items:[{tenantId:"tenant-101",tenantName:"North Hospital Group",tenantSlug:"north-group",role:"FacilityViewer",scopes:[],permissions:["facility.read"]}],
   page:2,pageSize:100,totalCount:125,totalPages:2
  }),{status:200}));
  const page=await getCurrentUserTenantContexts("https://api.example.test/","access-token",2);
  expect(page.items[0].tenantId).toBe("tenant-101");
  expect(page.totalPages).toBe(2);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/me/tenant-contexts?page=2&pageSize=100");
  const headers=new Headers(options.headers);
  expect(headers.get("Authorization")).toBe("Bearer access-token");
  expect(headers.has("X-Tenant-ID")).toBe(false);
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("loads an existing invoice by OPD visit without exposing patient identity",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"invoice-1",hospitalId:"hospital-456",queueEntryId:"visit-1",patientId:"patient-1",invoiceNumber:"INV-0001",issuedAtUtc:"2026-11-25T00:00:00Z",status:"PartiallyPaid",subtotal:500,amountPaid:200,balanceDue:300,lines:[]}),{status:200}));
  const invoice=await getInvoiceForVisit("https://api.example.test","access-token","tenant-123","hospital-456","visit-1");
  expect(invoice.status).toBe("PartiallyPaid");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/billing/visits/visit-1/invoice");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("loads invoice payment history with tenant and hospital scope",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([{id:"payment-1",invoiceId:"invoice-1",receiptNumber:"RCT-0001",amount:250,method:"Cash",reference:null,paidAtUtc:"2026-11-25T10:00:00Z"}]),{status:200}));
  const payments=await listBillingPayments("https://api.example.test","access-token","tenant-123","hospital-456","invoice-1");
  expect(payments).toHaveLength(1);
  expect(payments[0].receiptNumber).toBe("RCT-0001");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/billing/invoices/invoice-1/payments");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("loads patient identity through the assigned department scope",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"patient-1",givenName:"Asha",middleName:null,familyName:"Patil",dateOfBirth:null,hospitalId:"hospital-456",registeredAtUtc:"2026-11-25T00:00:00Z"}),{status:200}));
  await getDepartmentPatient("https://api.example.test","access-token","tenant-123","hospital-456","department-789","patient-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patients/departments/department-789/patients/patient-1");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("selects a tenant only through the trusted X-Tenant-ID request header",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:100,totalCount:0,totalPages:0}),{status:200}));
  await getHospitals("https://api.example.test","access-token","tenant-123");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals?page=1&pageSize=100");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("encodes patient search text and scopes the request to the selected hospital",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:25,totalCount:0,totalPages:0}),{status:200}));
  await searchPatients("https://api.example.test","access-token","tenant-123","hospital-456","Asha Patil");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toContain("/api/v1/hospitals/hospital-456/patients?");
  expect(url).toContain("query=Asha+Patil");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("does not expose server response bodies when authorization is denied",async()=>{
  fetchMock.mockResolvedValueOnce(new Response("sensitive server detail",{status:403}));
  await expect(getCurrentUserTenantContexts("https://api.example.test","access-token"))
   .rejects.toMatchObject({status:403,message:"Your account does not have permission for this operation."});
 });

 it("checks duplicate candidates with the selected tenant and hospital context",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({evaluated:true,evaluationMessage:null,candidates:[],hasMoreCandidates:false}),{status:200}));
  await checkPatientDuplicateCandidates("https://api.example.test","access-token","tenant-123","hospital-456",{
   givenName:"Asha",middleName:null,familyName:"Patil",dateOfBirth:"1990-01-02"
  });
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patients/duplicate-candidates");
  expect(options.method).toBe("POST");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(JSON.parse(String(options.body))).toEqual({givenName:"Asha",middleName:null,familyName:"Patil",dateOfBirth:"1990-01-02"});
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("registers a patient only within the selected hospital",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"patient-1",givenName:"Asha",middleName:null,familyName:"Patil",dateOfBirth:null,hospitalId:"hospital-456",registeredAtUtc:"2026-11-24T00:00:00Z"}),{status:201}));
  await registerPatient("https://api.example.test","access-token","tenant-123","hospital-456",{
   givenName:"Asha",middleName:null,familyName:"Patil",dateOfBirth:null
  });
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patients");
  expect(options.method).toBe("POST");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("assigns an MRN using the existing hospital-scoped identifier route",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"identifier-1",patientId:"patient-1",hospitalId:"hospital-456",typeCode:"MRN",value:"HOSP000001",assignedAtUtc:"2026-11-24T00:00:00Z"}),{status:200}));
  await assignPatientMedicalRecordNumber("https://api.example.test","access-token","tenant-123","hospital-456","patient-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patients/patient-1/identifiers/mrn");
  expect(options.method).toBe("POST");
  expect(options.body).toBeUndefined();
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("looks up an exact MRN within the selected hospital and tenant",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
   patient:{id:"patient-1",givenName:"Asha",middleName:null,familyName:"Patil",dateOfBirth:"1988-04-12",hospitalId:"hospital-456",registeredAtUtc:"2026-11-24T00:00:00Z"},
   identifier:{id:"identifier-1",patientId:"patient-1",hospitalId:"hospital-456",typeCode:"MRN",value:"HOSP000001",assignedAtUtc:"2026-11-24T00:00:00Z"}
  }),{status:200}));
  const result=await findPatientByMrn("https://api.example.test","access-token","tenant-123","hospital-456"," HOSP000001 ");
  expect(result.identifier.value).toBe("HOSP000001");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patients/by-mrn/HOSP000001");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("rejects an empty MRN before sending a request",async()=>{
  await expect(findPatientByMrn("https://api.example.test","access-token","tenant-123","hospital-456","  "))
   .rejects.toThrow("Enter a medical record number to search.");
  expect(fetchMock).not.toHaveBeenCalled();
 });
});


describe("appointment and arrival API client",()=>{
 const fetchMock=vi.fn();
 beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);});
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

 it("lists hospital-scoped availability for a local date and optional department",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:50,totalCount:0,totalPages:0}),{status:200}));
  await listAvailabilitySessions("https://api.example.test","access-token","tenant-123","hospital-456","2026-12-10","department-789");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/availability-sessions?date=2026-12-10&page=1&pageSize=50&departmentId=department-789");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("loads slots from the selected availability session",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([{startsAtUtc:"2026-12-10T03:30:00Z",endsAtUtc:"2026-12-10T04:00:00Z",isAvailable:true}]),{status:200}));
  await getAppointmentSlots("https://api.example.test","access-token","tenant-123","hospital-456","session-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/availability-sessions/session-1/slots");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("books an appointment with the selected registered patient and slot",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"appointment-1"}),{status:201}));
  await bookAppointment("https://api.example.test","access-token","tenant-123","hospital-456",{
   availabilitySessionId:"session-1",patientId:"patient-1",slotStartsAtUtc:"2026-12-10T03:30:00Z",reason:"Follow-up"
  });
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/appointments");
  expect(options.method).toBe("POST");
  expect(JSON.parse(String(options.body))).toEqual({
   availabilitySessionId:"session-1",patientId:"patient-1",slotStartsAtUtc:"2026-12-10T03:30:00Z",reason:"Follow-up"
  });
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("checks in an appointment through the server-owned queue-token workflow",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"queue-1",tokenNumber:12,status:"Waiting"}),{status:200}));
  await checkInAppointment("https://api.example.test","access-token","tenant-123","hospital-456","appointment-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/appointments/appointment-1/check-in");
  expect(options.method).toBe("POST");
  expect(options.body).toBeUndefined();
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("creates walk-ins without inventing an appointment or queue token in the client",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"queue-1",tokenNumber:13,status:"Waiting"}),{status:201}));
  await createWalkIn("https://api.example.test","access-token","tenant-123","hospital-456",{
   departmentId:"department-789",patientId:"patient-1",timeZoneId:"Asia/Kolkata"
  });
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/queue/walk-ins");
  expect(JSON.parse(String(options.body))).toEqual({departmentId:"department-789",patientId:"patient-1",timeZoneId:"Asia/Kolkata"});
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });
});


describe("department and queue read API client",()=>{ const fetchMock=vi.fn(); beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);}); afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();}); it("loads departments in the selected hospital",async()=>{ fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:100,totalCount:0,totalPages:0}),{status:200})); await listDepartments("https://api.example.test","access-token","tenant-123","hospital-456"); const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit]; expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/departments?page=1&pageSize=100"); expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123"); }); it("loads the queue by department and local date",async()=>{ fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:50,totalCount:0,totalPages:0}),{status:200})); await listQueue("https://api.example.test","access-token","tenant-123","hospital-456","department-789","2026-12-10"); const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit]; expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/queue?departmentId=department-789&date=2026-12-10&page=1&pageSize=50"); expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123"); }); });


describe("queue operation API client",()=>{
 const fetchMock=vi.fn();
 beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);});
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
 it.each(["call","recall","start","complete"] as const)("posts the %s transition within the selected tenant and hospital",async action=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"queue-1",tokenNumber:12,status:"Called"}),{status:200}));
  await transitionQueueEntry("https://api.example.test","access-token","tenant-123","hospital-456","queue-1",action);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`https://api.example.test/api/v1/hospitals/hospital-456/queue/queue-1/${action}`);
  expect(options.method).toBe("POST");
  expect(JSON.parse(String(options.body))).toEqual({});
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });
 it.each(["cancel","noshow"] as const)("sends the required reason for %s",async action=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"queue-1",tokenNumber:12,status:action==="cancel"?"Cancelled":"NoShow"}),{status:200}));
  await transitionQueueEntry("https://api.example.test","access-token","tenant-123","hospital-456","queue-1",action,{reason:"Confirmed with reception"});
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toContain(`/queue/queue-1/${action}`);
  expect(JSON.parse(String(options.body))).toEqual({reason:"Confirmed with reception"});
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });
});


describe("OPD encounter API client",()=>{
 const fetchMock=vi.fn();
 beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);});
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
 const base="https://api.example.test",tenant="tenant-123",hospital="hospital-456",queue="queue-789",encounter="encounter-321";
 const response={id:encounter,status:"InProgress",amendments:[]};
 it("looks up an encounter by queue entry for safe resume",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response),{status:200}));
  await getOpdEncounterForQueue(base,"access-token",tenant,hospital,queue);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/queue/${queue}/encounter`);
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe(tenant);
  expect(options.cache).toBe("no-store");expect(options.credentials).toBe("omit");
 });
 it("creates an encounter from an in-progress queue entry",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response),{status:201}));
  await createOpdEncounterFromQueue(base,"access-token",tenant,hospital,queue);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/queue/${queue}/encounter`);
  expect(options.method).toBe("POST");expect(options.body).toBeUndefined();
 });
 it("updates draft note sections with PUT and tenant scope",async()=>{
  const note={chiefComplaint:"Headache",history:null,examination:null,assessment:"Tension headache",plan:null};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response),{status:200}));
  await updateOpdEncounterNote(base,"access-token",tenant,hospital,encounter,note);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/encounters/${encounter}/note`);
  expect(options.method).toBe("PUT");expect(JSON.parse(String(options.body))).toEqual(note);
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe(tenant);
  expect(options.cache).toBe("no-store");expect(options.credentials).toBe("omit");
 });
 it("signs without client-authored identity data",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...response,status:"Signed"}),{status:200}));
  await signOpdEncounter(base,"access-token",tenant,hospital,encounter);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/encounters/${encounter}/sign`);
  expect(options.method).toBe("POST");expect(options.body).toBeUndefined();
 });
 it("adds append-only amendments with a reason and content",async()=>{
  const amendment={reason:"Correction",content:"Clarification"};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response),{status:200}));
  await addOpdEncounterAmendment(base,"access-token",tenant,hospital,encounter,amendment);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/encounters/${encounter}/amendments`);
  expect(JSON.parse(String(options.body))).toEqual(amendment);
 });
 it("closes a signed encounter",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...response,status:"Closed"}),{status:200}));
  await closeOpdEncounter(base,"access-token",tenant,hospital,encounter);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/encounters/${encounter}/close`);
  expect(options.method).toBe("POST");expect(options.body).toBeUndefined();
 });
 it("cancels only through the reason-bearing API contract",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...response,status:"Cancelled"}),{status:200}));
  await cancelOpdEncounter(base,"access-token",tenant,hospital,encounter,{reason:"Entered in error"});
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe(`${base}/api/v1/hospitals/${hospital}/opd/encounters/${encounter}/cancel`);
  expect(JSON.parse(String(options.body))).toEqual({reason:"Entered in error"});
  });
  it("loads scoped patient history with bounded paging and tenant context",async()=>{
   const page={items:[{id:"encounter-1",departmentId:"department-1",departmentName:"Medicine",status:"Signed",startedAtUtc:"2026-11-20T10:00:00Z",signedAtUtc:"2026-11-20T10:15:00Z",closedAtUtc:null,hasAmendments:false}],page:2,pageSize:50,totalCount:61,totalPages:2};
   fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
   const result=await listOpdPatientClinicalHistory("https://api.example.test","access-token","tenant-123","hospital-456","patient-1","department-1",2,50);
   expect(result.items).toHaveLength(1);
   const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
   expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/opd/patients/patient-1/clinical-history?page=2&pageSize=50&departmentId=department-1");
   expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
   expect(options.cache).toBe("no-store");expect(options.credentials).toBe("omit");
  });
  it("uses the default first page without adding an unselected department filter",async()=>{
   fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:25,totalCount:0,totalPages:0}),{status:200}));
   await listOpdPatientClinicalHistory("https://api.example.test","access-token","tenant-123","hospital-456","patient-1");
   const [url]=fetchMock.mock.calls[0] as [string,RequestInit];
   expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/opd/patients/patient-1/clinical-history?page=1&pageSize=25");
  });
  it("loads bounded, department-scoped historical prescription snapshots from the Patient Chart",async()=>{
   const page={items:[{
    id:"prescription-1",status:"Signed",signedAtUtc:"2026-11-20T10:15:00Z",
    cancelledAtUtc:null,cancellationReason:null,reissueOfPrescriptionId:null,
    items:[{id:"line-1",medicationDisplayName:"Synthetic medicine",genericName:"Synthetic generic",
     brandName:null,dosageForm:"Tablet",strength:"Test strength",dose:"Clinician entered",
     route:"Oral",frequency:"Clinician entered",durationDays:3,quantity:6,instructions:null}]
   }],page:2,pageSize:50,totalCount:61,totalPages:2};
   fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
   const result=await listOpdPatientPrescriptionHistory(
    "https://api.example.test","access-token","tenant-123","hospital-456","patient-1","department-1",2,50
   );
   expect(result.items[0].items[0].medicationDisplayName).toBe("Synthetic medicine");
   const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
   expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/opd/patients/patient-1/prescriptions?page=2&pageSize=50&departmentId=department-1");
   expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
   expect(options.cache).toBe("no-store");
   expect(options.credentials).toBe("omit");
  });
 });


describe("clinical patient identity API client",()=>{
 const fetchMock=vi.fn();
 beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);});
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
 it("loads the registered patient linked to an encounter within the selected hospital",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"patient-1",givenName:"Ravi",middleName:null,familyName:"Deshmukh",dateOfBirth:"1990-01-02",hospitalId:"hospital-456",registeredAtUtc:"2026-11-24T00:00:00Z"}),{status:200}));
  await getHospitalPatient("https://api.example.test","access-token","tenant-123","hospital-456","patient-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patients/patient-1");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");expect(options.credentials).toBe("omit");
 });
});


describe("platform onboarding API client",()=>{
 const fetchMock=vi.fn();
 beforeEach(()=>{vi.stubGlobal("fetch",fetchMock);});
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

 it("discovers only the current authenticated identity's persisted platform operator status",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({isPlatformOperator:false}),{status:200}));
  const result=await getPlatformOperatorStatus("https://api.example.test","access-token");
  expect(result.isPlatformOperator).toBe(false);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/platform/operator/status");
  expect(options.method).toBe("GET");
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer access-token");
  expect(new Headers(options.headers).has("X-Tenant-ID")).toBe(false);
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("lists platform tenants without attaching a customer tenant header",async()=>{
  const page={items:[],page:1,pageSize:50,totalCount:0,totalPages:0};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
  await listPlatformTenants("https://api.example.test","access-token");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/platform/tenants?page=1&pageSize=50");
  expect(options.method).toBe("GET");
  expect(new Headers(options.headers).has("X-Tenant-ID")).toBe(false);
 });

 it("suspends and closes platform tenants through explicit global lifecycle routes",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"tenant-1",status:"Suspended"}),{status:200}));
  await suspendPlatformTenant("https://api.example.test","access-token","tenant-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"tenant-1",status:"Closed"}),{status:200}));
  await closePlatformTenant("https://api.example.test","access-token","tenant-1");
  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(call=>[call[0],call[1].method])).toEqual([
   ["https://api.example.test/api/v1/platform/tenants/tenant-1/suspend","POST"],
   ["https://api.example.test/api/v1/platform/tenants/tenant-1/close","POST"]
  ]);
  for(const [,options] of calls) {
   expect(new Headers(options.headers).has("X-Tenant-ID")).toBe(false);
   expect(JSON.parse(String(options.body))).toEqual({});
  }
 });

 it("bootstraps only through an authenticated no-store platform request",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({status:"Platform operator provisioned"}),{status:201}));
  await bootstrapPlatformOperator("https://api.example.test","access-token","one-time-secret");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/platform/bootstrap/operator");
  expect(options.method).toBe("POST");
  expect(JSON.parse(String(options.body))).toEqual({bootstrapSecret:"one-time-secret"});
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer access-token");
  expect(new Headers(options.headers).has("X-Tenant-ID")).toBe(false);
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("creates tenant and provisions the signed-in identity as initial administrator",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"tenant-1",name:"Hospital Group",slug:"hospital-group",status:"Provisioning"}),{status:201}));
  await createPlatformTenant("https://api.example.test","access-token","Hospital Group","hospital-group");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"membership-1"}),{status:201}));
  await provisionInitialTenantAdministrator("https://api.example.test","access-token","tenant-1","http://keycloak.localhost:8082/realms/heapcare","subject-1");
  const [url,options]=fetchMock.mock.calls[1] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/platform/tenants/tenant-1/initial-administrator");
  expect(JSON.parse(String(options.body))).toEqual({issuer:"http://keycloak.localhost:8082/realms/heapcare",subject:"subject-1"});
  expect(new Headers(options.headers).has("X-Tenant-ID")).toBe(false);
 });

 it("activates tenant and creates hospital and department within its tenant header",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"tenant-1",status:"Active"}),{status:200}));
  await activatePlatformTenant("https://api.example.test","access-token","tenant-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"hospital-1",name:"City Hospital",code:"CITY"}),{status:201}));
  await createHospital("https://api.example.test","access-token","tenant-1","City Hospital","CITY");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"department-1",hospitalId:"hospital-1",name:"General Medicine",code:"GEN"}),{status:201}));
  await createDepartment("https://api.example.test","access-token","tenant-1","hospital-1","General Medicine","GEN");
  const [url,options]=fetchMock.mock.calls[2] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-1/departments");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });
 it("uses hospital and department detail and mutation routes",async()=>{
  const hospital={id:"hospital-1",name:"City Hospital",code:"CITY"};
  const department={id:"department-1",hospitalId:"hospital-1",name:"Medicine",code:"MED"};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(hospital),{status:200}));
  await getHospital("https://api.example.test","access-token","tenant-123","hospital-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(hospital),{status:200}));
  await updateHospital("https://api.example.test","access-token","tenant-123","hospital-1",{name:"City Hospital",code:"CITY"});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(department),{status:200}));
  await getDepartment("https://api.example.test","access-token","tenant-123","hospital-1","department-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(department),{status:200}));
  await updateDepartment("https://api.example.test","access-token","tenant-123","hospital-1","department-1",{name:"Medicine",code:"MED"});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(department),{status:201}));
  await createDepartment("https://api.example.test","access-token","tenant-123","hospital-1","Medicine","MED");

  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(call=>[call[0],call[1].method??"GET"])).toEqual([
   ["https://api.example.test/api/v1/hospitals/hospital-1","GET"],
   ["https://api.example.test/api/v1/hospitals/hospital-1","PUT"],
   ["https://api.example.test/api/v1/hospitals/hospital-1/departments/department-1","GET"],
   ["https://api.example.test/api/v1/hospitals/hospital-1/departments/department-1","PUT"],
   ["https://api.example.test/api/v1/hospitals/hospital-1/departments","POST"]
  ]);
  expect(JSON.parse(String(calls[1][1].body))).toEqual({name:"City Hospital",code:"CITY"});
  expect(JSON.parse(String(calls[3][1].body))).toEqual({name:"Medicine",code:"MED"});
  expect(JSON.parse(String(calls[4][1].body))).toEqual({name:"Medicine",code:"MED"});
  for(const [,options] of calls) expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("lists wards, rooms and beds under their parent resource with tenant scope",async()=>{
  const page={items:[],page:1,pageSize:100,totalCount:0,totalPages:0};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
  await listWards("https://api.example.test","access-token","tenant-123","department-1");
  await listRooms("https://api.example.test","access-token","tenant-123","ward-1");
  await listBeds("https://api.example.test","access-token","tenant-123","room-1");
  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(call=>call[0])).toEqual([
   "https://api.example.test/api/v1/departments/department-1/wards?page=1&pageSize=100",
   "https://api.example.test/api/v1/wards/ward-1/rooms?page=1&pageSize=100",
   "https://api.example.test/api/v1/rooms/room-1/beds?page=1&pageSize=100"
  ]);
  for(const [,options] of calls) expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("creates and updates ward, room and bed records through typed tenant-scoped routes",async()=>{
  const ward={id:"ward-1",departmentId:"department-1",name:"General"};
  const room={id:"room-1",wardId:"ward-1",name:"Room 101"};
  const bed={id:"bed-1",roomId:"room-1",number:"B-101",isActive:true};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(ward),{status:201}));
  await createWard("https://api.example.test","access-token","tenant-123","department-1","General");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(ward),{status:200}));
  await updateWard("https://api.example.test","access-token","tenant-123","department-1","ward-1","General");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(room),{status:201}));
  await createRoom("https://api.example.test","access-token","tenant-123","ward-1","Room 101");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(room),{status:200}));
  await updateRoom("https://api.example.test","access-token","tenant-123","ward-1","room-1","Room 101");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(bed),{status:201}));
  await createBed("https://api.example.test","access-token","tenant-123","room-1",{number:"B-101",isActive:true});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(bed),{status:200}));
  await updateBed("https://api.example.test","access-token","tenant-123","room-1","bed-1",{number:"B-101",isActive:true});
  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(call=>[call[0],call[1].method])).toEqual([
   ["https://api.example.test/api/v1/departments/department-1/wards","POST"],
   ["https://api.example.test/api/v1/departments/department-1/wards/ward-1","PUT"],
   ["https://api.example.test/api/v1/wards/ward-1/rooms","POST"],
   ["https://api.example.test/api/v1/wards/ward-1/rooms/room-1","PUT"],
   ["https://api.example.test/api/v1/rooms/room-1/beds","POST"],
   ["https://api.example.test/api/v1/rooms/room-1/beds/bed-1","PUT"]
  ]);
  expect(JSON.parse(String(calls[0][1].body))).toEqual({name:"General"});
  expect(JSON.parse(String(calls[1][1].body))).toEqual({name:"General"});
  expect(JSON.parse(String(calls[2][1].body))).toEqual({name:"Room 101"});
  expect(JSON.parse(String(calls[3][1].body))).toEqual({name:"Room 101"});
  expect(JSON.parse(String(calls[4][1].body))).toEqual({number:"B-101",isActive:true});
  expect(JSON.parse(String(calls[5][1].body))).toEqual({number:"B-101",isActive:true});
  for(const [,options] of calls) expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("uses DELETE without expecting a response body for every facility level",async()=>{
  fetchMock.mockResolvedValue(new Response(null,{status:204}));
  await deleteHospital("https://api.example.test","access-token","tenant-123","hospital-1");
  await deleteDepartment("https://api.example.test","access-token","tenant-123","hospital-1","department-1");
  await deleteWard("https://api.example.test","access-token","tenant-123","department-1","ward-1");
  await deleteRoom("https://api.example.test","access-token","tenant-123","ward-1","room-1");
  await deleteBed("https://api.example.test","access-token","tenant-123","room-1","bed-1");
  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(call=>[call[0],call[1].method])).toEqual([
   ["https://api.example.test/api/v1/hospitals/hospital-1","DELETE"],
   ["https://api.example.test/api/v1/hospitals/hospital-1/departments/department-1","DELETE"],
   ["https://api.example.test/api/v1/departments/department-1/wards/ward-1","DELETE"],
   ["https://api.example.test/api/v1/wards/ward-1/rooms/room-1","DELETE"],
   ["https://api.example.test/api/v1/rooms/room-1/beds/bed-1","DELETE"]
  ]);
  for(const [,options] of calls) expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });

 it("lists tenant memberships with the selected tenant and bounded pagination",async()=>{
  const page={items:[],page:1,pageSize:50,totalCount:0,totalPages:0};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
  await listTenantMemberships("https://api.example.test","access-token","tenant-123");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/tenant/memberships?page=1&pageSize=50");
  expect(options.method).toBe("GET");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("creates, updates, deactivates and reactivates tenant memberships through tenant-scoped routes",async()=>{
  const membership={id:"membership-1",issuer:"https://identity.example.test",subject:"oidc-subject-123",role:"FacilityViewer",isActive:true,createdAtUtc:"2026-11-26T00:00:00Z",updatedAtUtc:"2026-11-26T00:00:00Z",scopes:[{scopeType:"Hospital" as const,hospitalId:"hospital-1",departmentId:null}]};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(membership),{status:201}));
  await createTenantMembership("https://api.example.test","access-token","tenant-123",{issuer:membership.issuer,subject:membership.subject,role:"FacilityViewer",scopes:membership.scopes});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(membership),{status:200}));
  await updateTenantMembership("https://api.example.test","access-token","tenant-123","membership-1",{role:"FacilityManager",scopes:membership.scopes});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...membership,isActive:false}),{status:200}));
  await deactivateTenantMembership("https://api.example.test","access-token","tenant-123","membership-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(membership),{status:200}));
  await reactivateTenantMembership("https://api.example.test","access-token","tenant-123","membership-1");

  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(call=>[call[0],call[1].method])).toEqual([
   ["https://api.example.test/api/v1/tenant/memberships","POST"],
   ["https://api.example.test/api/v1/tenant/memberships/membership-1","PUT"],
   ["https://api.example.test/api/v1/tenant/memberships/membership-1/deactivate","POST"],
   ["https://api.example.test/api/v1/tenant/memberships/membership-1/reactivate","POST"]
  ]);
  expect(JSON.parse(String(calls[0][1].body))).toEqual({issuer:membership.issuer,subject:membership.subject,role:"FacilityViewer",scopes:membership.scopes});
  expect(JSON.parse(String(calls[1][1].body))).toEqual({role:"FacilityManager",scopes:membership.scopes});
  expect(calls[2][1].body).toBeUndefined();
  expect(calls[3][1].body).toBeUndefined();
  for(const [,options] of calls) expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
 });


 it("loads the hospital-scoped MRN policy without caching",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({hospitalId:"hospital-456",prefix:"CC-AKH",numberLength:6}),{status:200}));
  const policy=await getPatientIdentifierPolicy("https://api.example.test","access-token","tenant-123","hospital-456");
  expect(policy.prefix).toBe("CC-AKH");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patient-identifier-policy");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("creates a hospital MRN policy with validated tenant context",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({hospitalId:"hospital-456",prefix:"CC-AKH",numberLength:6}),{status:201}));
  const policy=await createPatientIdentifierPolicy("https://api.example.test","access-token","tenant-123","hospital-456",{prefix:"CC-AKH",numberLength:6});
  expect(policy.numberLength).toBe(6);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/patient-identifier-policy");
  expect(options.method).toBe("POST");
  expect(JSON.parse(String(options.body))).toEqual({prefix:"CC-AKH",numberLength:6});
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("publishes provider availability with tenant scope and no credential forwarding",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"session-1",hospitalId:"hospital-1",departmentId:"department-1",providerStaffId:"provider-1",localDate:"2026-12-10",startsAtUtc:"2026-12-10T03:30:00Z",endsAtUtc:"2026-12-10T07:30:00Z",slotDurationMinutes:30,timeZoneId:"Asia/Kolkata",createdAtUtc:"2026-11-26T00:00:00Z"}),{status:201}));
  const session=await createAvailabilitySession("https://api.example.test","token","tenant-1","hospital-1",{departmentId:"department-1",providerStaffId:"provider-1",localDate:"2026-12-10",startLocalTime:"09:00",endLocalTime:"13:00",slotDurationMinutes:30,timeZoneId:"Asia/Kolkata"});
  expect(session.id).toBe("session-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-1/availability-sessions");
  expect(options.method).toBe("POST");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("lists appointments with department, date, status and pagination filters",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:2,pageSize:25,totalCount:30,totalPages:2}),{status:200}));
  const result=await listAppointments("https://api.example.test","token","tenant-1","hospital-1","department-1","2026-12-10","2026-12-20","Booked","provider-1",2);
  expect(result.totalPages).toBe(2);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-1/appointments?departmentId=department-1&fromDate=2026-12-10&toDate=2026-12-20&page=2&pageSize=25&status=Booked&providerStaffId=provider-1");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(options.cache).toBe("no-store");
 });

 it("cancels and reschedules appointments through their hospital-scoped actions",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"appointment-1",status:"Cancelled"}),{status:200}));
  await cancelAppointment("https://api.example.test","token","tenant-1","hospital-1","appointment-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"appointment-2",status:"Booked"}),{status:200}));
  await rescheduleAppointment("https://api.example.test","token","tenant-1","hospital-1","appointment-1",{availabilitySessionId:"session-2",patientId:"patient-1",slotStartsAtUtc:"2026-12-10T04:00:00Z",reason:"Follow-up"});
  expect((fetchMock.mock.calls[0][0] as string)).toContain("/appointments/appointment-1/cancel");
  expect((fetchMock.mock.calls[1][0] as string)).toContain("/appointments/appointment-1/reschedule");
  expect(new Headers((fetchMock.mock.calls[1][1] as RequestInit).headers).get("X-Tenant-ID")).toBe("tenant-1");
 });

 it("loads staff profiles using the active tenant context",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({items:[],page:1,pageSize:100,totalCount:0,totalPages:0}),{status:200}));
  const result=await listStaffProfiles("https://api.example.test","token","tenant-1");
  expect(result.items).toEqual([]);
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/staff?page=1&pageSize=100");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
 });

 it("creates a staff profile with the selected hospital assignment",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"staff-1",staffCode:"DOC-01",givenName:"Asha",middleName:null,familyName:"Patil",providerDesignation:"Consultant",isActive:true,createdAtUtc:"",updatedAtUtc:"",assignments:[]}),{status:201}));
  const profile=await createStaffProfile("https://api.example.test","token","tenant-1",{staffCode:"DOC-01",givenName:"Asha",middleName:null,familyName:"Patil",providerDesignation:"Consultant",hospitalId:"hospital-1",departmentId:"department-1",effectiveFrom:"2026-11-26"});
  expect(profile.staffCode).toBe("DOC-01");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/staff/");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(options.credentials).toBe("omit");
 });

 it("updates staff profile and toggles its active state through explicit API actions",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"staff-1",staffCode:"DOC-01",givenName:"Asha",middleName:null,familyName:"Patil",providerDesignation:"Consultant",isActive:true,createdAtUtc:"",updatedAtUtc:"",assignments:[]}),{status:200}));
  await updateStaffProfile("https://api.example.test","token","tenant-1","staff-1",{givenName:"Asha",middleName:null,familyName:"Patil",providerDesignation:"Consultant"});
  fetchMock.mockResolvedValueOnce(new Response("{}",{status:200}));
  await setStaffProfileActive("https://api.example.test","token","tenant-1","staff-1",false);
  expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.test/api/v1/staff/staff-1");
  expect(fetchMock.mock.calls[1][0]).toBe("https://api.example.test/api/v1/staff/staff-1/deactivate");
 });

 it("adds and ends staff assignments with tenant-scoped requests",async()=>{
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"assignment-1",hospitalId:"hospital-1",departmentId:"department-1",effectiveFrom:"2026-11-26",effectiveTo:null,isActive:true}),{status:201}));
  await addStaffAssignment("https://api.example.test","token","tenant-1","staff-1",{hospitalId:"hospital-1",departmentId:"department-1",effectiveFrom:"2026-11-26"});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"assignment-1",hospitalId:"hospital-1",departmentId:"department-1",effectiveFrom:"2026-11-26",effectiveTo:"2026-12-01",isActive:false}),{status:200}));
  const ended=await endStaffAssignment("https://api.example.test","token","tenant-1","staff-1","assignment-1","2026-12-01");
  expect(ended.effectiveTo).toBe("2026-12-01");
  expect((fetchMock.mock.calls[0][0] as string)).toContain("/staff/staff-1/assignments");
  expect((fetchMock.mock.calls[1][0] as string)).toContain("/staff/staff-1/assignments/assignment-1/end");
  expect(new Headers((fetchMock.mock.calls[1][1] as RequestInit).headers).get("X-Tenant-ID")).toBe("tenant-1");
 });
 it("lists and creates independently scoped role assignments with tenant context",async()=>{
  const scope: TenantMembershipScopeInput[]=[{scopeType:"Department",hospitalId:"hospital-1",departmentId:"department-1"}];
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([{id:"assignment-1",roleId:"role-1",roleCode:"FacilityViewer",status:"Active",effectiveFromUtc:"2026-11-29T00:00:00Z",effectiveUntilUtc:null,scopes:scope,reason:"Initial"}]),{status:200}));
  const listed=await listTenantRoleAssignments("https://api.example.test","token","tenant-1","membership-1");
  expect(listed[0].roleCode).toBe("FacilityViewer");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({id:"assignment-2",roleId:"role-2",roleCode:"ClinicalUser",status:"Active",effectiveFromUtc:"2026-11-29T00:00:00Z",effectiveUntilUtc:null,scopes:scope,reason:"Approved clinical duties"}),{status:201}));
  const created=await createTenantRoleAssignment("https://api.example.test","token","tenant-1","membership-1",{roleCode:"ClinicalUser",scopes:scope,effectiveFromUtc:null,effectiveUntilUtc:null,reason:"Approved clinical duties"});
  expect(created.id).toBe("assignment-2");
  expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.test/api/v1/tenant/memberships/membership-1/role-assignments");
  expect(fetchMock.mock.calls[1][0]).toBe("https://api.example.test/api/v1/tenant/memberships/membership-1/role-assignments");
  const [,options]=fetchMock.mock.calls[1] as [string,RequestInit];
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer token");
  expect(JSON.parse(String(options.body))).toMatchObject({roleCode:"ClinicalUser",reason:"Approved clinical duties"});
  expect(options.credentials).toBe("omit");
 });

 it("updates role assignment scopes and exposes explicit revoke and expiry actions",async()=>{
  const assignment={id:"assignment-1",roleId:"role-1",roleCode:"FacilityManager",status:"Active",effectiveFromUtc:"2026-11-29T00:00:00Z",effectiveUntilUtc:null,scopes:[{scopeType:"Department" as const,hospitalId:"hospital-1",departmentId:"department-2"}],reason:"Moved department"};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(assignment),{status:200}));
  const updated=await updateTenantRoleAssignmentScopes("https://api.example.test","token","tenant-1","membership-1","assignment-1",{scopes:assignment.scopes,reason:"Moved department"});
  expect(updated.scopes[0].departmentId).toBe("department-2");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...assignment,status:"Revoked",effectiveUntilUtc:"2026-11-29T01:00:00Z"}),{status:200}));
  const revoked=await revokeTenantRoleAssignment("https://api.example.test","token","tenant-1","membership-1","assignment-1","No longer required");
  expect(revoked.status).toBe("Revoked");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...assignment,status:"Expired"}),{status:200}));
  const expired=await expireTenantRoleAssignment("https://api.example.test","token","tenant-1","membership-1","assignment-1","Scheduled period ended");
  expect(expired.status).toBe("Expired");
  expect((fetchMock.mock.calls[0][0] as string)).toContain("/assignment-1/scopes");
  expect((fetchMock.mock.calls[1][0] as string)).toContain("/assignment-1/revoke");
  expect((fetchMock.mock.calls[2][0] as string)).toContain("/assignment-1/expire");
  const [,revokeOptions]=fetchMock.mock.calls[1] as [string,RequestInit];
  expect(JSON.parse(String(revokeOptions.body))).toEqual({reason:"No longer required"});
  const [,expireOptions]=fetchMock.mock.calls[2] as [string,RequestInit];
  expect(new Headers(expireOptions.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(JSON.parse(String(expireOptions.body))).toEqual({reason:"Scheduled period ended"});
 });

 it("lists append-only role assignment history with tenant context and pagination",async()=>{
  const history={items:[{id:"audit-1",action:"ScopesUpdated",actorIssuer:"https://identity.example.test",actorSubject:"admin-subject",reason:"Department transfer",previousState:{roleCode:"FacilityManager",status:"Active",effectiveFromUtc:"2026-11-28T00:00:00Z",effectiveUntilUtc:null,scopes:[{scopeType:"Department",hospitalId:"hospital-1",departmentId:"department-1"}]},newState:{roleCode:"FacilityManager",status:"Active",effectiveFromUtc:"2026-11-28T00:00:00Z",effectiveUntilUtc:null,scopes:[{scopeType:"Department",hospitalId:"hospital-1",departmentId:"department-2"}]},changedAtUtc:"2026-11-29T10:00:00Z"}],page:1,pageSize:50,totalCount:1,totalPages:1};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(history),{status:200}));
  const result=await listTenantRoleAssignmentHistory("https://api.example.test","token","tenant-1","membership-1","assignment-1");
  expect(result.items[0].action).toBe("ScopesUpdated");
  expect(result.items[0].previousState?.scopes[0].departmentId).toBe("department-1");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/tenant/memberships/membership-1/role-assignments/assignment-1/history?page=1&pageSize=50");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
  expect(new Headers(options.headers).get("Authorization")).toBe("Bearer token");
  expect(options.credentials).toBe("omit");
 });


 it("uses hospital and tenant scope for medication catalogue search",async()=>{
  const page={items:[{id:"med-1",hospitalId:"hospital-1",code:"MED-01",displayName:"Synthetic catalogue item",genericName:"Synthetic generic",brandName:null,dosageForm:"Tablet",strength:"Test strength",defaultRoute:"Oral",isActive:true}],page:1,pageSize:25,totalCount:1,totalPages:1};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(page),{status:200}));
  const result=await listMedicationCatalogue("https://api.example.test","access-token","tenant-123","hospital-456","synthetic medication");
  expect(result.items[0].code).toBe("MED-01");
  const [url,options]=fetchMock.mock.calls[0] as [string,RequestInit];
  expect(url).toBe("https://api.example.test/api/v1/hospitals/hospital-456/medications/catalogue?page=1&pageSize=25&search=synthetic+medication");
  expect(options.method).toBe("GET");
  expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-123");
  expect(options.cache).toBe("no-store");
  expect(options.credentials).toBe("omit");
 });

 it("creates, lists, updates, signs and cancels prescriptions through hospital-scoped routes",async()=>{
  const input={encounterId:"encounter-1",reissueOfPrescriptionId:null,items:[{
    medicationCatalogueItemId:"med-1",dose:"Clinician entered dose",route:"Oral",
    frequency:"Clinician entered frequency",durationDays:3,quantity:3,instructions:null
  }]};
  const draft={id:"rx-1",hospitalId:"hospital-1",departmentId:"department-1",patientId:"patient-1",encounterId:"encounter-1",prescriptionNumber:"RX-0001",status:"Draft",reissueOfPrescriptionId:null,prescriberIssuer:"https://identity.example.test",prescriberSubject:"doctor-sub",prescriberStaffProfileId:"staff-1",createdAtUtc:"2026-12-01T00:00:00Z",signedAtUtc:null,signedByIssuer:null,signedBySubject:null,cancelledAtUtc:null,cancelledByIssuer:null,cancelledBySubject:null,cancellationReason:null,items:[],pharmacyHandoffs:[]};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(draft),{status:201}));
  const created=await createOpdPrescriptionDraft("https://api.example.test","token","tenant-1","hospital-1",input);
  expect(created.status).toBe("Draft");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([draft]),{status:200}));
  expect(await listOpdPrescriptionsForEncounter("https://api.example.test","token","tenant-1","hospital-1","encounter-1")).toHaveLength(1);
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(draft),{status:200}));
  await updateOpdPrescriptionDraft("https://api.example.test","token","tenant-1","hospital-1","rx-1",{items:input.items});
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...draft,status:"Signed",signedAtUtc:"2026-12-01T01:00:00Z",pharmacyHandoffs:[{id:"handoff-1",eventType:"PrescriptionSigned",status:"Pending",createdAtUtc:"2026-12-01T01:00:00Z",acknowledgedAtUtc:null}]}),{status:200}));
  const signed=await signOpdPrescription("https://api.example.test","token","tenant-1","hospital-1","rx-1");
  expect(signed.pharmacyHandoffs[0].status).toBe("Pending");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({...draft,status:"Cancelled",cancellationReason:"Clinician entered reason"}),{status:200}));
  const cancelled=await cancelOpdPrescription("https://api.example.test","token","tenant-1","hospital-1","rx-1",{reason:"Clinician entered reason"});
  expect(cancelled.status).toBe("Cancelled");

  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(([url,options])=>[url,options.method])).toEqual([
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/prescriptions","POST"],
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/encounters/encounter-1/prescriptions","GET"],
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/prescriptions/rx-1","PUT"],
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/prescriptions/rx-1/sign","POST"],
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/prescriptions/rx-1/cancel","POST"]
  ]);
  expect(JSON.parse(String(calls[0][1].body))).toEqual(input);
  expect(JSON.parse(String(calls[2][1].body))).toEqual({items:input.items});
  expect(JSON.parse(String(calls[4][1].body))).toEqual({reason:"Clinician entered reason"});
  for(const [,options] of calls){
    expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
    expect(options.cache).toBe("no-store");
    expect(options.credentials).toBe("omit");
  }
 });

 it("uses the permission-gated M14 pharmacy hand-off decision routes",async()=>{
  const prescription={id:"rx-1",status:"Signed",pharmacyHandoffs:[]};
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(prescription),{status:200}));
  await acknowledgePharmacyHandoff("https://api.example.test","token","tenant-1","hospital-1","rx-1","handoff-1");
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(prescription),{status:200}));
  await rejectPharmacyHandoff("https://api.example.test","token","tenant-1","hospital-1","rx-1","handoff-1",{reason:"Stock unavailable"});

  const calls=fetchMock.mock.calls as [string,RequestInit][];
  expect(calls.map(([url,options])=>[url,options.method])).toEqual([
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/prescriptions/rx-1/pharmacy-handoffs/handoff-1/acknowledge","POST"],
    ["https://api.example.test/api/v1/hospitals/hospital-1/opd/prescriptions/rx-1/pharmacy-handoffs/handoff-1/reject","POST"]
  ]);
  expect(JSON.parse(String(calls[1][1].body))).toEqual({reason:"Stock unavailable"});
  for(const [,options] of calls){
    expect(new Headers(options.headers).get("X-Tenant-ID")).toBe("tenant-1");
    expect(options.cache).toBe("no-store");
    expect(options.credentials).toBe("omit");
  }
 });

});
