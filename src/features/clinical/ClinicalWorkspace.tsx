import { useEffect,useRef,useState } from "react";
import { PatientChartLongitudinalPanel } from "./PatientChartLongitudinalPanel";
import { ActionPrerequisiteHint } from "../../components/ActionPrerequisiteHint";
import { formatDateTimeInTimeZone } from "../../utils/dateTime";
import { getTodayBusinessDate } from "../../utils/businessDate";
import { formatEncounterStatusLabel } from "../../utils/clinicalStatus";
import { ClinicalJourneyGuide } from "./ClinicalJourneyGuide";
import { MyAppointmentsPreview } from "./MyAppointmentsPreview";
import { ClinicalQueueRow } from "./ClinicalQueueRow";
import { resolveClinicalHandoffEntry } from "./clinicalHandoff";
import { PatientHistoryTimeline } from "./PatientHistoryTimeline";
import { HistoricalEncounterNote } from "./HistoricalEncounterNote";
import { PrescriptionWorkspace } from "./PrescriptionWorkspace";
import { PatientPrescriptionHistory } from "./PatientPrescriptionHistory";
import { PatientChartNavigation, type PatientChartSection } from "./PatientChartNavigation";
import { SyntheticDiagnosisCatalogueDemo, isSyntheticDiagnosisDemoEnabled } from "./SyntheticDiagnosisCatalogueDemo";
import { ClinicalAssistPanel } from "./ClinicalAssistPanel";
import {
  ApiError,
  listQueue,
  getOpdEncounterForQueue,
  getOpdPatientHistoricalEncounter,
  getDepartmentPatient,
  listOpdPatientClinicalHistory,
  listOpdPatientPrescriptionHistory,
  createOpdEncounterFromQueue,
  updateOpdEncounterNote,
  signOpdEncounter,
  addOpdEncounterAmendment,
  closeOpdEncounter,
  cancelOpdEncounter,
  type OpdEncounter,
  type OpdEncounterNoteInput,
  type OpdEncounterHistoryItem,
  type OpdEncounterHistoryNote,
  type OpdPrescriptionHistoryItem,
  type Patient,
  type Department,
  type QueueEntry
} from "../../api/heapcare";

interface ClinicalWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  departments: Department[];
  departmentsLoading: boolean;
  permissions: string[];
  isActive?: boolean;
  preferredDepartmentId: string;
  preferredBusinessDate?: string;
  timeZoneId?: string;
  onDepartmentChange: (departmentId: string) => void;
  onBusinessDateChange?: (businessDate: string) => void;
  onBusyChange: (busy: boolean) => void;
  handoffQueueEntryId?: string | null;
  onHandoffResolved?: (queueEntryId: string) => void;
  onAdmissionRequestEncounterChange?: (encounter: Pick<OpdEncounter, "id" | "status"> | null) => void;
}

function isRetryableClinicalReadError(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 429 || error.status >= 500;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The request could not be completed. Try again.";
}

function patientName(patient: Patient): string {
  return [patient.givenName,patient.middleName,patient.familyName].filter(Boolean).join(" ");
}

export function ClinicalWorkspace({baseUrl,accessToken,tenantId,hospitalId,departments,departmentsLoading,permissions,isActive=true,preferredDepartmentId,preferredBusinessDate="",timeZoneId="Asia/Kolkata",onDepartmentChange,onBusinessDateChange=()=>{},onBusyChange,handoffQueueEntryId=null,onHandoffResolved,onAdmissionRequestEncounterChange}:ClinicalWorkspaceProps) {
  const [departmentId,setDepartmentId]=useState("");
  const [queueDate,setQueueDate]=useState(preferredBusinessDate || getTodayBusinessDate(timeZoneId));
  const [queue,setQueue]=useState<QueueEntry[]>([]);
  const [queueLoaded,setQueueLoaded]=useState(false);
  const [loadingQueue,setLoadingQueue]=useState(false);
  const [queueError,setQueueError]=useState("");
  const [handoffTargetId,setHandoffTargetId]=useState<string | null>(null);
  const [handoffNotice,setHandoffNotice]=useState("");
  const lastAutoLoadContext=useRef("");
  const queueRequestVersion=useRef(0);
  const [encounterOpenError,setEncounterOpenError]=useState("");
  const [encounter,setEncounter]=useState<OpdEncounter|null>(null);
  const [clinicalPatient,setClinicalPatient]=useState<Patient|null>(null);
  const [identityConfirmed,setIdentityConfirmed]=useState(false);
  const [activeChartSection,setActiveChartSection]=useState<PatientChartSection>("consultation");
  const [patientHistoryItems,setPatientHistoryItems]=useState<OpdEncounterHistoryItem[]>([]);
  const [patientHistoryTotalCount,setPatientHistoryTotalCount]=useState(0);
  const [patientHistoryPage,setPatientHistoryPage]=useState(1);
  const [patientHistoryLoading,setPatientHistoryLoading]=useState(false);
  const [patientHistoryLoadingMore,setPatientHistoryLoadingMore]=useState(false);
  const [patientHistoryError,setPatientHistoryError]=useState("");
  const [patientHistoryRetryableError,setPatientHistoryRetryableError]=useState(false);
  const [patientHistoryRetryVersion,setPatientHistoryRetryVersion]=useState(0);
  const patientHistoryRequestVersion=useRef(0);
  const [historicalEncounter,setHistoricalEncounter]=useState<OpdEncounterHistoryNote|null>(null);
  const [historicalEncounterLoadingId,setHistoricalEncounterLoadingId]=useState<string|null>(null);
  const [historicalEncounterError,setHistoricalEncounterError]=useState("");
  const historicalEncounterRequestVersion=useRef(0);
  const [prescriptionHistoryItems,setPrescriptionHistoryItems]=useState<OpdPrescriptionHistoryItem[]>([]);
  const [prescriptionHistoryTotalCount,setPrescriptionHistoryTotalCount]=useState(0);
  const [prescriptionHistoryPage,setPrescriptionHistoryPage]=useState(1);
  const [prescriptionHistoryLoading,setPrescriptionHistoryLoading]=useState(false);
  const [prescriptionHistoryLoadingMore,setPrescriptionHistoryLoadingMore]=useState(false);
  const [prescriptionHistoryError,setPrescriptionHistoryError]=useState("");
  const [prescriptionHistoryRetryableError,setPrescriptionHistoryRetryableError]=useState(false);
  const [prescriptionHistoryRetryVersion,setPrescriptionHistoryRetryVersion]=useState(0);
  const prescriptionHistoryRequestVersion=useRef(0);
  const canViewHistoricalPrescriptions=permissions.includes("prescription.read")&&permissions.includes("patient.identity.read");
  const canViewHistoricalNotes=permissions.includes("encounter.read")&&permissions.includes("patient.identity.read");
  const canOpenPrescriptionWorkspace=permissions.includes("prescription.read")||
    permissions.includes("prescription.manage")||
    permissions.includes("prescription.sign")||
    permissions.includes("prescription.cancel");
  const canViewChartPrescriptions=canViewHistoricalPrescriptions||canOpenPrescriptionWorkspace;
  const [openingId,setOpeningId]=useState("");
  const [actionBusy,setActionBusy]=useState(false);
  const [actionError,setActionError]=useState("");
  const [actionSuccess,setActionSuccess]=useState("");
  const [chiefComplaint,setChiefComplaint]=useState("");
  const [history,setHistory]=useState("");
  const [examination,setExamination]=useState("");
  const [assessment,setAssessment]=useState("");
  const [plan,setPlan]=useState("");
  const [cancelReason,setCancelReason]=useState("");
  const [amendmentReason,setAmendmentReason]=useState("");
  const [amendmentContent,setAmendmentContent]=useState("");

  useEffect(()=>{setDepartmentId(current=>departments.some(x=>x.id===preferredDepartmentId)?preferredDepartmentId:departments.some(x=>x.id===current)?current:departments.length===1?departments[0].id:"");},[departments,preferredDepartmentId]);
  useEffect(()=>{if(preferredBusinessDate&&preferredBusinessDate!==queueDate)setQueueDate(preferredBusinessDate);},[preferredBusinessDate,queueDate]);
  useEffect(()=>{
    if(!identityConfirmed||
      (activeChartSection==="visits"&&!canViewHistoricalNotes)||
      (activeChartSection==="prescriptions"&&!canViewChartPrescriptions)){
      setActiveChartSection("consultation");
    }
  },[identityConfirmed,activeChartSection,canViewHistoricalNotes,canViewChartPrescriptions]);
  useEffect(()=>{setHandoffTargetId(null);setHandoffNotice("");},[tenantId,hospitalId,departmentId,queueDate]);
  useEffect(()=>{
    if(!isActive||!handoffTargetId||!queueLoaded)return;
    document.getElementById("clinical-handoff-target")?.scrollIntoView?.({block:"center"});
  },[isActive,handoffTargetId,queueLoaded]);

  useEffect(()=>{
    if(!encounter||encounter.hospitalId!==hospitalId||!identityConfirmed||!clinicalPatient||clinicalPatient.hospitalId!==hospitalId||clinicalPatient.id!==encounter.patientId||!canViewHistoricalNotes){
      patientHistoryRequestVersion.current++;
      historicalEncounterRequestVersion.current++;
      setHistoricalEncounter(null);
      setHistoricalEncounterLoadingId(null);
      setHistoricalEncounterError("");
      setPatientHistoryItems([]);
      setPatientHistoryTotalCount(0);
      setPatientHistoryPage(1);
      setPatientHistoryLoading(false);
      setPatientHistoryLoadingMore(false);
      setPatientHistoryError("");
      setPatientHistoryRetryableError(false);
      return;
    }

    let cancelled=false;
    const requestVersion=++patientHistoryRequestVersion.current;
    setPatientHistoryItems([]);
    setPatientHistoryTotalCount(0);
    setPatientHistoryPage(1);
    setPatientHistoryLoading(true);
    setPatientHistoryError("");
    setPatientHistoryRetryableError(false);

    listOpdPatientClinicalHistory(
      baseUrl,accessToken,tenantId,hospitalId,encounter.patientId,encounter.departmentId,1,25
    ).then(page=>{
      if(cancelled||requestVersion!==patientHistoryRequestVersion.current)return;
      setPatientHistoryItems(page.items);
      setPatientHistoryTotalCount(page.totalCount);
      setPatientHistoryPage(page.page);
    }).catch(error=>{
      if(!cancelled&&requestVersion===patientHistoryRequestVersion.current){
        setPatientHistoryError(getErrorMessage(error));
        setPatientHistoryRetryableError(isRetryableClinicalReadError(error));
      }
    }).finally(()=>{
      if(!cancelled&&requestVersion===patientHistoryRequestVersion.current)setPatientHistoryLoading(false);
    });

    return ()=>{cancelled=true;if(patientHistoryRequestVersion.current===requestVersion)patientHistoryRequestVersion.current++;};
  },[
    baseUrl,accessToken,tenantId,hospitalId,
    encounter?.id,encounter?.patientId,encounter?.departmentId,
    encounter?.status,encounter?.amendments.length,
    clinicalPatient?.id,clinicalPatient?.hospitalId,identityConfirmed,canViewHistoricalNotes,patientHistoryRetryVersion
  ]);
  useEffect(()=>{
    if(!isActive||!encounter||encounter.hospitalId!==hospitalId||!identityConfirmed||
      !clinicalPatient||clinicalPatient.hospitalId!==hospitalId||
      clinicalPatient.id!==encounter.patientId||!canViewHistoricalPrescriptions){
      prescriptionHistoryRequestVersion.current++;
      setPrescriptionHistoryItems([]);
      setPrescriptionHistoryTotalCount(0);
      setPrescriptionHistoryPage(1);
      setPrescriptionHistoryLoading(false);
      setPrescriptionHistoryLoadingMore(false);
      setPrescriptionHistoryError("");
      setPrescriptionHistoryRetryableError(false);
      return;
    }

    let cancelled=false;
    const requestVersion=++prescriptionHistoryRequestVersion.current;
    setPrescriptionHistoryItems([]);
    setPrescriptionHistoryTotalCount(0);
    setPrescriptionHistoryPage(1);
    setPrescriptionHistoryLoading(true);
    setPrescriptionHistoryError("");
    setPrescriptionHistoryRetryableError(false);

    listOpdPatientPrescriptionHistory(
      baseUrl,accessToken,tenantId,hospitalId,encounter.patientId,encounter.departmentId,1,25
    ).then(page=>{
      if(cancelled||requestVersion!==prescriptionHistoryRequestVersion.current)return;
      setPrescriptionHistoryItems(page.items);
      setPrescriptionHistoryTotalCount(page.totalCount);
      setPrescriptionHistoryPage(page.page);
    }).catch(error=>{
      if(!cancelled&&requestVersion===prescriptionHistoryRequestVersion.current){
        setPrescriptionHistoryError(getErrorMessage(error));
        setPrescriptionHistoryRetryableError(isRetryableClinicalReadError(error));
      }
    }).finally(()=>{
      if(!cancelled&&requestVersion===prescriptionHistoryRequestVersion.current){
        setPrescriptionHistoryLoading(false);
      }
    });

    return ()=>{cancelled=true;if(prescriptionHistoryRequestVersion.current===requestVersion)prescriptionHistoryRequestVersion.current++;};
  },[
    baseUrl,accessToken,tenantId,hospitalId,
    encounter?.id,encounter?.patientId,encounter?.departmentId,
    isActive,clinicalPatient?.id,clinicalPatient?.hospitalId,identityConfirmed,canViewHistoricalPrescriptions,prescriptionHistoryRetryVersion
  ]);
  const clinicalQueue=queue.filter(x=>x.status==="InProgress"||x.status==="Completed");
  const canReadClinicalQueue=permissions.includes("encounter.read");
  const canManageEncounter=permissions.includes("encounter.manage");
  const canSignEncounter=permissions.includes("encounter.sign");
  const canAmendEncounter=permissions.includes("encounter.amend");
  const canRequestInpatientAdmission=permissions.includes("inpatient.admission.request");
  useEffect(()=>{
    if(!isActive)return;
    const eligible=!!encounter&&
      (encounter.status==="Signed"||encounter.status==="Closed")&&
      identityConfirmed&&
      !!clinicalPatient&&
      clinicalPatient.hospitalId===hospitalId&&
      clinicalPatient.id===encounter.patientId&&
      canRequestInpatientAdmission;
    onAdmissionRequestEncounterChange?.(eligible?{id:encounter.id,status:encounter.status}:null);
    return ()=>onAdmissionRequestEncounterChange?.(null);
  },[
    isActive,encounter?.id,encounter?.status,encounter?.patientId,
    identityConfirmed,clinicalPatient?.id,clinicalPatient?.hospitalId,
    hospitalId,canRequestInpatientAdmission,onAdmissionRequestEncounterChange
  ]);
  useEffect(()=>{
    historicalEncounterRequestVersion.current++;
    setHistoricalEncounter(null);
    setHistoricalEncounterLoadingId(null);
    setHistoricalEncounterError("");
  },[baseUrl,accessToken,tenantId,hospitalId]);

  useEffect(()=>{
    if(!identityConfirmed||!canViewHistoricalNotes){
      historicalEncounterRequestVersion.current++;
      setHistoricalEncounter(null);
      setHistoricalEncounterLoadingId(null);
      setHistoricalEncounterError("");
    }
  },[identityConfirmed,canViewHistoricalNotes]);
  const editable=encounter?.status==="InProgress"&&identityConfirmed&&canManageEncounter;
  const setBusy=(busy:boolean)=>{setActionBusy(busy);onBusyChange(busy);};
  function clearHistoricalEncounter(){
    historicalEncounterRequestVersion.current++;
    setHistoricalEncounter(null);
    setHistoricalEncounterLoadingId(null);
    setHistoricalEncounterError("");
  }
  function clearEncounterContext(){
    // Invalidate any outstanding history response before removing the selected patient.
    patientHistoryRequestVersion.current++;
    clearHistoricalPrescriptionHistory();
    clearHistoricalEncounter();
    setEncounter(null);
    setClinicalPatient(null);
    setIdentityConfirmed(false);
    setActiveChartSection("consultation");
    setPatientHistoryItems([]);
    setPatientHistoryTotalCount(0);
    setPatientHistoryPage(1);
    setPatientHistoryLoading(false);
    setPatientHistoryLoadingMore(false);
    setPatientHistoryError("");
    setChiefComplaint("");
    setHistory("");
    setExamination("");
    setAssessment("");
    setPlan("");
    setCancelReason("");
    setAmendmentReason("");
    setAmendmentContent("");
    setActionError("");
    setActionSuccess("");
    setEncounterOpenError("");
  }
  function applyEncounter(value:OpdEncounter,patientValue:Patient|null=clinicalPatient,resetIdentity=false){
    setEncounter(value);setClinicalPatient(patientValue);setActiveChartSection("consultation");if(resetIdentity)setIdentityConfirmed(false);setChiefComplaint(value.chiefComplaint??"");setHistory(value.history??"");
    setExamination(value.examination??"");setAssessment(value.assessment??"");setPlan(value.plan??"");
    setCancelReason("");setActionError("");setActionSuccess("");
  }
  async function loadMorePatientHistory(){
    if(!encounter||encounter.hospitalId!==hospitalId||!clinicalPatient||clinicalPatient.hospitalId!==hospitalId||clinicalPatient.id!==encounter.patientId||!identityConfirmed||!canViewHistoricalNotes||
      patientHistoryLoading||patientHistoryLoadingMore||patientHistoryItems.length>=patientHistoryTotalCount)return;
    const nextPage=patientHistoryPage+1;
    const requestVersion=patientHistoryRequestVersion.current;
    setPatientHistoryLoadingMore(true);
    setPatientHistoryError("");
    setPatientHistoryRetryableError(false);
    try{
      const result=await listOpdPatientClinicalHistory(
        baseUrl,accessToken,tenantId,hospitalId,encounter.patientId,encounter.departmentId,nextPage,25
      );
      if(requestVersion!==patientHistoryRequestVersion.current)return;
      setPatientHistoryItems(current=>{
        const known=new Set(current.map(item=>item.id));
        return [...current,...result.items.filter(item=>!known.has(item.id))];
      });
      setPatientHistoryTotalCount(result.totalCount);
      setPatientHistoryPage(result.page);
    }catch(error){if(requestVersion===patientHistoryRequestVersion.current){setPatientHistoryError(getErrorMessage(error));setPatientHistoryRetryableError(isRetryableClinicalReadError(error));}}
    finally{if(requestVersion===patientHistoryRequestVersion.current)setPatientHistoryLoadingMore(false);}
  }

  function clearHistoricalPrescriptionHistory(){
    prescriptionHistoryRequestVersion.current++;
    setPrescriptionHistoryItems([]);
    setPrescriptionHistoryTotalCount(0);
    setPrescriptionHistoryPage(1);
    setPrescriptionHistoryLoading(false);
    setPrescriptionHistoryLoadingMore(false);
    setPrescriptionHistoryError("");
    setPrescriptionHistoryRetryableError(false);
  }
  async function loadMorePrescriptionHistory(){
    if(!isActive||!encounter||encounter.hospitalId!==hospitalId||!clinicalPatient||
      clinicalPatient.hospitalId!==hospitalId||clinicalPatient.id!==encounter.patientId||
      !identityConfirmed||!canViewHistoricalPrescriptions||
      prescriptionHistoryLoading||prescriptionHistoryLoadingMore||
      prescriptionHistoryItems.length>=prescriptionHistoryTotalCount)return;
    const nextPage=prescriptionHistoryPage+1;
    const requestVersion=prescriptionHistoryRequestVersion.current;
    setPrescriptionHistoryLoadingMore(true);
    setPrescriptionHistoryError("");
    setPrescriptionHistoryRetryableError(false);
    try{
      const result=await listOpdPatientPrescriptionHistory(
        baseUrl,accessToken,tenantId,hospitalId,encounter.patientId,encounter.departmentId,nextPage,25
      );
      if(requestVersion!==prescriptionHistoryRequestVersion.current)return;
      setPrescriptionHistoryItems(current=>{
        const known=new Set(current.map(item=>item.id));
        return [...current,...result.items.filter(item=>!known.has(item.id))];
      });
      setPrescriptionHistoryTotalCount(result.totalCount);
      setPrescriptionHistoryPage(result.page);
    }catch(error){
      if(requestVersion===prescriptionHistoryRequestVersion.current){
        setPrescriptionHistoryError(getErrorMessage(error));
      }
    }finally{
      if(requestVersion===prescriptionHistoryRequestVersion.current){
        setPrescriptionHistoryLoadingMore(false);
      }
    }
  }

  async function openHistoricalEncounter(item:OpdEncounterHistoryItem){
    if(!encounter||encounter.hospitalId!==hospitalId||!clinicalPatient||clinicalPatient.hospitalId!==hospitalId||clinicalPatient.id!==encounter.patientId||!identityConfirmed||
      !permissions.includes("encounter.read")||!permissions.includes("patient.identity.read")||
      (item.status!=="Signed"&&item.status!=="Closed"))return;

    const requestVersion=++historicalEncounterRequestVersion.current;
    setHistoricalEncounter(null);
    setHistoricalEncounterLoadingId(item.id);
    setHistoricalEncounterError("");
    try{
      const value=await getOpdPatientHistoricalEncounter(baseUrl,accessToken,tenantId,hospitalId,clinicalPatient.id,item.id);
      if(requestVersion!==historicalEncounterRequestVersion.current)return;
      if(value.id!==item.id||value.hospitalId!==hospitalId||value.departmentId!==item.departmentId||(value.status!=="Signed"&&value.status!=="Closed")){
        throw new Error("This signed visit is no longer available in the current patient context.");
      }
      setHistoricalEncounter(value);
    }catch(error){
      if(requestVersion===historicalEncounterRequestVersion.current)setHistoricalEncounterError(getErrorMessage(error));
    }finally{
      if(requestVersion===historicalEncounterRequestVersion.current)setHistoricalEncounterLoadingId(null);
    }
  }

  async function refreshQueue(){
    const requestVersion=++queueRequestVersion.current;
    const requestedHandoffId=handoffQueueEntryId;
    setHandoffTargetId(null);
    setHandoffNotice(requestedHandoffId ? "Checking the selected visit in the current department worklist…" : "");
    setLoadingQueue(true);setQueueLoaded(false);setQueueError("");clearEncounterContext();
    try{
      const result=await listQueue(baseUrl,accessToken,tenantId,hospitalId,departmentId,queueDate);
      if(requestVersion===queueRequestVersion.current){
        setQueue(result.items);setQueueLoaded(true);
        if(requestedHandoffId){
          const target=resolveClinicalHandoffEntry(result.items,requestedHandoffId);
          if(target){
            setHandoffTargetId(target.id);
            setHandoffNotice(`Token ${target.tokenNumber} from My work is highlighted below. Open the row to continue; patient identity must still be confirmed before chart details appear.`);
          }else{
            setHandoffNotice("The selected item from My work is no longer in the current clinical worklist. Refresh the worklist and confirm its latest status before continuing.");
          }
          onHandoffResolved?.(requestedHandoffId);
        }
      }
    }catch(error){
      if(requestVersion===queueRequestVersion.current){
        setQueue([]);setQueueLoaded(false);setQueueError(getErrorMessage(error));
        if(requestedHandoffId)setHandoffNotice("The selected visit could not be matched because the clinical worklist failed to load. Refresh the worklist before continuing.");
      }
    }finally{
      if(requestVersion===queueRequestVersion.current)setLoadingQueue(false);
    }
  }
  useEffect(()=>{
    if(!isActive){
      lastAutoLoadContext.current="";
      return;
    }
    if(!canReadClinicalQueue||departmentsLoading||!departmentId||!queueDate){
      lastAutoLoadContext.current="";
      setQueue([]);
      setQueueLoaded(false);
      setQueueError("");
      setLoadingQueue(false);
      return;
    }
    const contextKey=`${tenantId}:${hospitalId}:${departmentId}:${queueDate}`;
    if(lastAutoLoadContext.current===contextKey&&!handoffQueueEntryId)return;
    lastAutoLoadContext.current=contextKey;
    void refreshQueue();
  },[isActive,canReadClinicalQueue,departmentsLoading,departmentId,queueDate,tenantId,hospitalId,baseUrl,accessToken,handoffQueueEntryId]);
  // Invalidate pending reads on actual context changes/deactivation, but not when a
  // completed hand-off merely clears its transient queue reference.
  useEffect(()=>()=>{
    queueRequestVersion.current++;
    lastAutoLoadContext.current="";
  },[isActive,departmentId,queueDate,tenantId,hospitalId]);
  async function openEncounter(entry:QueueEntry){
    setOpeningId(entry.id);setBusy(true);clearEncounterContext();
    try{
      let value:OpdEncounter;
      try{value=await getOpdEncounterForQueue(baseUrl,accessToken,tenantId,hospitalId,entry.id);}
      catch(error){
        if(!(error instanceof ApiError)||error.status!==404)throw error;
        if(entry.status!=="InProgress"||!canManageEncounter)throw error;
        try{value=await createOpdEncounterFromQueue(baseUrl,accessToken,tenantId,hospitalId,entry.id);}
        catch(createError){
          if(!(createError instanceof ApiError)||createError.status!==409)throw createError;
          try{value=await getOpdEncounterForQueue(baseUrl,accessToken,tenantId,hospitalId,entry.id);}
          catch(resumeError){if(resumeError instanceof ApiError&&resumeError.status===404)throw createError;throw resumeError;}
        }
      }
      const verifiedPatient=await getDepartmentPatient(baseUrl,accessToken,tenantId,hospitalId,entry.departmentId,value.patientId);
      applyEncounter(value,verifiedPatient,true);
    }catch(error){setEncounterOpenError(getErrorMessage(error));}
    finally{setOpeningId("");setBusy(false);}
  }
  function noteInput():OpdEncounterNoteInput{
    return {chiefComplaint:chiefComplaint.trim()||null,history:history.trim()||null,examination:examination.trim()||null,assessment:assessment.trim()||null,plan:plan.trim()||null};
  }
  async function saveDraft(){
    if(!encounter||!editable)return;
    setBusy(true);setActionError("");setActionSuccess("");
    try{applyEncounter(await updateOpdEncounterNote(baseUrl,accessToken,tenantId,hospitalId,encounter.id,noteInput()));setActionSuccess("Draft note saved.");}
    catch(error){setActionError(getErrorMessage(error));}
    finally{setBusy(false);}
  }
  async function signEncounter(){
    if(!encounter||!editable)return;
    if(!chiefComplaint.trim()||!assessment.trim()){setActionError("Chief complaint and assessment are required before signing.");return;}
    setBusy(true);setActionError("");setActionSuccess("");
    try{
      const saved=await updateOpdEncounterNote(baseUrl,accessToken,tenantId,hospitalId,encounter.id,noteInput());
      let signed:OpdEncounter;
      try{
        signed=await signOpdEncounter(baseUrl,accessToken,tenantId,hospitalId,saved.id);
      }catch(error){
        if(error instanceof ApiError&&error.status===403){
          applyEncounter(saved);
          setActionError("The draft note was saved, but signing was denied. Your account needs an active verified clinician identity, in-date credential and OPD signing privilege for this hospital and department. The encounter remains unsigned.");
          return;
        }
        throw error;
      }
      applyEncounter(signed);setActionSuccess("Encounter signed. The original note is now read-only.");
    }catch(error){setActionError(getErrorMessage(error));}
    finally{setBusy(false);}
  }
  async function closeEncounter(){
    if(!encounter||encounter.status!=="Signed")return;
    setBusy(true);setActionError("");setActionSuccess("");
    try{applyEncounter(await closeOpdEncounter(baseUrl,accessToken,tenantId,hospitalId,encounter.id));setActionSuccess("Encounter closed.");}
    catch(error){setActionError(getErrorMessage(error));}
    finally{setBusy(false);}
  }
  async function cancelEncounter(){
    if(!encounter||!editable)return;
    if(!cancelReason.trim()){setActionError("A cancellation reason is required.");return;}
    setBusy(true);setActionError("");setActionSuccess("");
    try{applyEncounter(await cancelOpdEncounter(baseUrl,accessToken,tenantId,hospitalId,encounter.id,{reason:cancelReason.trim()}));setActionSuccess("Unsigned encounter cancelled.");}
    catch(error){setActionError(getErrorMessage(error));}
    finally{setBusy(false);}
  }
  async function addAmendment(){
    if(!encounter||!(encounter.status==="Signed"||encounter.status==="Closed"))return;
    if(!amendmentReason.trim()||!amendmentContent.trim()){setActionError("Both amendment reason and content are required.");return;}
    setBusy(true);setActionError("");setActionSuccess("");
    try{
      applyEncounter(await addOpdEncounterAmendment(baseUrl,accessToken,tenantId,hospitalId,encounter.id,{reason:amendmentReason.trim(),content:amendmentContent.trim()}));
      setAmendmentReason("");setAmendmentContent("");setActionSuccess("Append-only amendment added.");
    }catch(error){
      if(error instanceof ApiError&&error.status===403){
        setActionError("Amendment was denied. An active verified clinician identity and OPD amendment privilege for this hospital and department are required. The signed record was not changed.");
      }else setActionError(getErrorMessage(error));
    }
    finally{setBusy(false);}
  }
  const clinicalQueuePrerequisite = departmentsLoading
    ? ""
    : !departmentId
      ? departments.length === 0
        ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
        : "Select a department to load the clinical worklist."
      : "";
  const signEncounterPrerequisite = !chiefComplaint.trim()
    ? "Enter a chief complaint before reviewing and signing this encounter."
    : !assessment.trim()
      ? "Enter an assessment before reviewing and signing this encounter."
      : "";
  return <section className="section clinical-section" id="clinical">
    <div className="section-heading"><div><label>CLINICAL WORKSPACE</label><h2>Outpatient consultations</h2><p className="helper-text">Clinical records are separate from queue operations. A ClinicalUser membership may allow permitted OPD draft work. Signing and amendments additionally require a verified clinician identity, current professional credential and active hospital/department clinical privilege.</p></div></div>
    {isSyntheticDiagnosisDemoEnabled(import.meta.env) && <SyntheticDiagnosisCatalogueDemo />}
    <ClinicalJourneyGuide
      queueCount={clinicalQueue.length}
      queueLoading={loadingQueue}
      queueLoaded={queueLoaded}
      queueFailed={Boolean(queueError)}
      encounterStatus={encounter?.status ?? null}
      identityConfirmed={identityConfirmed}
      canManageEncounter={canManageEncounter}
      canSignEncounter={canSignEncounter}
      canRequestInpatientAdmission={canRequestInpatientAdmission}
    />
    {permissions.includes("appointment.read") && <MyAppointmentsPreview
      baseUrl={baseUrl}
      accessToken={accessToken}
      tenantId={tenantId}
      hospitalId={hospitalId}
      departmentId={departmentId}
      departmentName={departments.find(item=>item.id===departmentId)?.name ?? ""}
      businessDate={queueDate}
      timeZoneId={timeZoneId}
      isActive={isActive}
    />}
    <div className="search-panel clinical-panel" role="region" aria-label="Department worklist" aria-busy={loadingQueue}>
      <div className="appointment-grid">
        <div><label htmlFor="clinical-department">Department</label><select id="clinical-department" value={departmentId} onChange={e=>{setDepartmentId(e.target.value);onDepartmentChange(e.target.value);setQueue([]);setQueueLoaded(false);setQueueError("");clearEncounterContext();}} disabled={actionBusy||loadingQueue}><option value="">Select department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}{d.code?" · "+d.code:""}</option>)}</select></div>
        <div><label htmlFor="clinical-queue-date">Queue date</label><input id="clinical-queue-date" type="date" value={queueDate} onChange={e=>{setQueueDate(e.target.value);onBusinessDateChange(e.target.value);setQueue([]);setQueueLoaded(false);setQueueError("");clearEncounterContext();}} disabled={actionBusy||loadingQueue}/></div>
      </div>
      {clinicalQueuePrerequisite && <ActionPrerequisiteHint id="clinical-queue-prerequisite">{clinicalQueuePrerequisite}</ActionPrerequisiteHint>}<div className="registration-actions"><button type="button" aria-describedby={clinicalQueuePrerequisite ? "clinical-queue-prerequisite" : undefined} onClick={refreshQueue} disabled={!departmentId||loadingQueue||actionBusy}>{loadingQueue?"Loading clinical queue…":"Refresh clinical queue"}</button></div>
      <p className="helper-text">The queue view contains operational tokens only. Patient identity and clinical details are not exposed in queue rows.</p>
      {handoffNotice&&<p className="clinical-handoff-notice" role="status">{handoffNotice}</p>}
      {queueError&&<p className="inline-error" role="alert">{queueError}</p>}
      {encounterOpenError&&<p className="inline-error" role="alert">{encounterOpenError}</p>}
      {queue.length>0?<div className="clinical-queue" aria-label="Clinical queue and recent completed visits">
        {clinicalQueue.map(entry=><ClinicalQueueRow
          key={entry.id}
          timeZoneId={timeZoneId}
          entry={entry}
          opening={openingId===entry.id}
          isHandoffTarget={handoffTargetId===entry.id}
          disabled={actionBusy||loadingQueue}
          onOpen={openEncounter}
        />)}
        {clinicalQueue.length===0&&<p className="inline-status">No in-progress consultations or completed visits are available for this department and date.</p>}
      </div>:!loadingQueue&&!queueError&&<p className="inline-status">{queueLoaded?"No in-progress consultations or completed visits are available for the selected department and date. Change the department/date or use Refresh to retry.":"Select an authorized department and date. The worklist loads automatically when both are available."}</p>}
    </div>
    {encounter&&<div className="search-panel encounter-panel">
      <div className="encounter-heading"><div><label>ENCOUNTER RECORD</label><h3>Consultation note</h3><p className="helper-text">Started {formatDateTimeInTimeZone(encounter.startedAtUtc,timeZoneId)}</p></div><span className={"queue-status queue-status-"+encounter.status.toLowerCase()}>{formatEncounterStatusLabel(encounter.status)}</span></div>
      {clinicalPatient&&<div className="clinical-patient-banner"><div><small>HOSPITAL REGISTRATION</small><strong>{patientName(clinicalPatient)}</strong><span>{clinicalPatient.dateOfBirth?"Date of birth: "+clinicalPatient.dateOfBirth:"Date of birth not recorded"}</span></div><span>Patient identity loaded from the selected hospital</span><label className="clinical-identity-confirm"><input type="checkbox" checked={identityConfirmed} onChange={e=>{setIdentityConfirmed(e.target.checked);if(!e.target.checked){clearHistoricalEncounter();clearHistoricalPrescriptionHistory();}}} disabled={actionBusy}/> I have verified the patient identity before documenting</label></div>}
      <p className="helper-text">Patient identity is retrieved through the hospital-scoped patient API. Do not copy clinical note text into general logs, URLs or support messages.</p>
      {!identityConfirmed&&<p className="inline-status" role="status">Verify the patient identity above to view or edit this encounter note.</p>}
      {identityConfirmed&&<>
      <PatientChartNavigation
        activeSection={activeChartSection}
        onChange={setActiveChartSection}
        canViewVisits={canViewHistoricalNotes}
        canViewPrescriptions={canViewChartPrescriptions}
      />
      {activeChartSection==="visits"&&canViewHistoricalNotes&&<section className="patient-chart-section" aria-labelledby="patient-chart-visits-title">
        <h4 id="patient-chart-visits-title">Visit history</h4>
        <PatientHistoryTimeline
          items={patientHistoryItems}
          totalCount={patientHistoryTotalCount}
          loading={patientHistoryLoading}
          loadingMore={patientHistoryLoadingMore}
          error={patientHistoryError}
          canRetry={patientHistoryRetryableError && patientHistoryItems.length === 0}
          onRetry={() => setPatientHistoryRetryVersion(current => current + 1)}
          onLoadMore={loadMorePatientHistory}
          canViewNotes={canViewHistoricalNotes}
          openingNoteId={historicalEncounterLoadingId}
          currentEncounterId={encounter.id}
          onViewNote={openHistoricalEncounter}
          timeZoneId={timeZoneId}
        />
        {historicalEncounterError&&<p className="inline-error" role="alert">{historicalEncounterError}</p>}
        {historicalEncounter&&<HistoricalEncounterNote encounter={historicalEncounter} onClose={clearHistoricalEncounter} timeZoneId={timeZoneId}/>}
      </section>}
      {activeChartSection==="prescriptions"&&canViewChartPrescriptions&&<section className="patient-chart-section" aria-labelledby="patient-chart-prescriptions-title">
        <h4 id="patient-chart-prescriptions-title">Prescriptions</h4>
        {canOpenPrescriptionWorkspace&&<PrescriptionWorkspace
          key={encounter.id}
          baseUrl={baseUrl}
          accessToken={accessToken}
          tenantId={tenantId}
          hospitalId={hospitalId}
          encounter={encounter}
          permissions={permissions}
          onBusyChange={setBusy}
        />}
        {canViewHistoricalPrescriptions&&<PatientPrescriptionHistory
          items={prescriptionHistoryItems}
          totalCount={prescriptionHistoryTotalCount}
          loading={prescriptionHistoryLoading}
          loadingMore={prescriptionHistoryLoadingMore}
          error={prescriptionHistoryError}
          canRetry={prescriptionHistoryRetryableError && prescriptionHistoryItems.length === 0}
          onRetry={() => setPrescriptionHistoryRetryVersion(current => current + 1)}
          onLoadMore={loadMorePrescriptionHistory}
          timeZoneId={timeZoneId}
        />}
      </section>}
      {activeChartSection==="consultation"&&<section className="patient-chart-section" aria-labelledby="patient-chart-consultation-title">
        <h4 id="patient-chart-consultation-title">Current consultation</h4>
        <ClinicalAssistPanel
          patientName={clinicalPatient ? patientName(clinicalPatient) : "Patient"}
          patientMrn={clinicalPatient?.id}
          editable={editable && !actionBusy}
          onApplySoap={(draft) => {
            if (draft.subjective) setChiefComplaint(draft.subjective.slice(0, 500));
            if (draft.objective) setExamination(draft.objective.slice(0, 4000));
            if (draft.assessment) setAssessment(draft.assessment.slice(0, 2000));
            if (draft.plan) setPlan(draft.plan.slice(0, 4000));
          }}
        />
        <div className="clinical-note-grid">
          <div><label htmlFor="clinical-chief">Chief complaint *</label><textarea id="clinical-chief" rows={3} maxLength={500} value={chiefComplaint} onChange={e=>setChiefComplaint(e.target.value)} disabled={!editable||actionBusy}/><small>{chiefComplaint.length}/500</small></div>
          <div><label htmlFor="clinical-history">History</label><textarea id="clinical-history" rows={4} maxLength={4000} value={history} onChange={e=>setHistory(e.target.value)} disabled={!editable||actionBusy}/><small>{history.length}/4000</small></div>
          <div><label htmlFor="clinical-examination">Examination</label><textarea id="clinical-examination" rows={4} maxLength={4000} value={examination} onChange={e=>setExamination(e.target.value)} disabled={!editable||actionBusy}/><small>{examination.length}/4000</small></div>
          <div><label htmlFor="clinical-assessment">Assessment *</label><textarea id="clinical-assessment" rows={3} maxLength={2000} value={assessment} onChange={e=>setAssessment(e.target.value)} disabled={!editable||actionBusy}/><small>{assessment.length}/2000</small></div>
          <div className="clinical-plan"><label htmlFor="clinical-plan">Plan</label><textarea id="clinical-plan" rows={4} maxLength={4000} value={plan} onChange={e=>setPlan(e.target.value)} disabled={!editable||actionBusy}/><small>{plan.length}/4000</small></div>
        </div>
        {editable&&<div className="clinical-actions">{canManageEncounter&&<button type="button" className="clinical-secondary" onClick={saveDraft} disabled={actionBusy}>{actionBusy?"Saving…":"Save draft"}</button>}{canSignEncounter&&<><div className="clinical-sign-action">{signEncounterPrerequisite && <ActionPrerequisiteHint id="clinical-sign-prerequisite">{signEncounterPrerequisite}</ActionPrerequisiteHint>}<button type="button" aria-describedby={signEncounterPrerequisite ? "clinical-sign-prerequisite" : undefined} onClick={signEncounter} disabled={actionBusy||!chiefComplaint.trim()||!assessment.trim()}>Review and sign</button></div></>}</div>}
        {editable&&<div className="clinical-cancel"><label htmlFor="clinical-cancel-reason">Cancellation reason (required to cancel an unsigned encounter)</label><input id="clinical-cancel-reason" value={cancelReason} maxLength={250} onChange={e=>setCancelReason(e.target.value)} disabled={actionBusy}/><button type="button" className="queue-action-danger" onClick={cancelEncounter} disabled={actionBusy||!cancelReason.trim()}>Cancel encounter</button></div>}
        {encounter.status==="Signed"&&canManageEncounter&&<div className="clinical-actions"><button type="button" onClick={closeEncounter} disabled={actionBusy}>{actionBusy?"Closing…":"Close encounter"}</button></div>}
        {(encounter.status==="Signed"||encounter.status==="Closed")&&<div className="amendment-panel">
          <h4>Amendment history</h4>
          {encounter.amendments.length>0?encounter.amendments.map(item=><article className="amendment-item" key={item.id}><strong>{item.reason}</strong><p>{item.content}</p><small>Added {formatDateTimeInTimeZone(item.createdAtUtc,timeZoneId)}</small></article>):<p className="inline-status">No amendments have been added.</p>}
          {canAmendEncounter&&<><label htmlFor="amendment-reason">Amendment reason</label><input id="amendment-reason" value={amendmentReason} maxLength={250} onChange={e=>setAmendmentReason(e.target.value)} disabled={actionBusy}/>
          <label htmlFor="amendment-content">Addendum / correction</label><textarea id="amendment-content" rows={3} maxLength={4000} value={amendmentContent} onChange={e=>setAmendmentContent(e.target.value)} disabled={actionBusy}/>
          <button type="button" onClick={addAmendment} disabled={actionBusy||!amendmentReason.trim()||!amendmentContent.trim()}>Add append-only amendment</button></>}
        </div>}
      </section>}
      </>}
      {actionError&&<p className="inline-error" role="alert">{actionError}</p>}
      {actionSuccess&&<p className="registration-success" role="status">{actionSuccess}</p>}
      {encounter.patientId&&<PatientChartLongitudinalPanel
        baseUrl={baseUrl}
        accessToken={accessToken}
        tenantId={tenantId}
        hospitalId={hospitalId}
        patientId={encounter.patientId}
        permissions={permissions}
      />}
    </div>}
  </section>;
}

