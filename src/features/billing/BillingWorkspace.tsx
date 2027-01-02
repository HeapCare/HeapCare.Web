import { useCallback,useEffect,useRef,useState } from "react";
import type { FormEvent } from "react";
import { ActionPrerequisiteHint } from "../../components/ActionPrerequisiteHint";
import { BillingRevenueCyclePanels } from "./BillingRevenueCyclePanels";
import { formatDateTimeInTimeZone } from "../../utils/dateTime";
import { buildInvoiceHtml, openPrintableHtmlWindow } from "../../utils/brandedPdf";
import { buildUpiPaymentLink } from "../../utils/upiAndWhatsApp";
import { computeTpaClaimSummary, type TpaPreAuthStatus } from "../../utils/tpaAndPharmacy";
import { calculateGstLine } from "../../utils/gstAndConsent";
import { resolveBillingHandoffEntry, type BillingHandoffTarget } from "./billingHandoff";
import {
  ApiError,
  createBillingInvoice,
  createBillingServiceItem,
  getBillingInvoicePatientIdentity,
  getBillingReceipt,
  getDailyCollectionReport,
  getInvoiceForVisit,
  listBillingPayments,
  listBillingServiceItems,
  listQueue,
  recordBillingPayment,
  searchBillingPatientLedger,
  type BillingInvoice,
  type BillingInvoicePatientIdentity,
  type BillingPatientLedgerPage,
  type BillingPayment,
  type BillingReceipt,
  type BillingServiceItem,
  type DailyCollectionReport,
  type Department,
  type QueueEntry
} from "../../api/heapcare";

type BillingJourneyState = "complete" | "current" | "waiting" | "blocked";

interface BillingJourneyStep {
  key: string;
  title: string;
  description: string;
  state: BillingJourneyState;
  status: string;
}

const localBusinessDate=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date());
const BILLING_TIME_ZONE = "Asia/Kolkata";
const money=(value:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(value);
const errorMessage=(error:unknown)=>error instanceof ApiError?error.message:error instanceof Error?error.message:"The billing request could not be completed.";

export function BillingWorkspace({baseUrl,accessToken,tenantId,hospitalId,hospitalName,departments,departmentsLoading,permissions,preferredDepartmentId,preferredBusinessDate,onDepartmentChange,isActive,handoffVisit=null,onHandoffResolved,onBusinessDateChange}:{baseUrl:string;accessToken:string;tenantId:string;hospitalId:string;hospitalName:string;departments:Department[];departmentsLoading:boolean;permissions:string[];preferredDepartmentId:string;preferredBusinessDate?:string;onDepartmentChange:(departmentId:string)=>void;onBusinessDateChange:(businessDate:string)=>void;isActive:boolean;handoffVisit?:BillingHandoffTarget|null;onHandoffResolved?:(target:BillingHandoffTarget)=>void}) {
  const canManageInvoice=permissions.includes("billing.invoice.manage");
  const canReadInvoice=permissions.includes("billing.invoice.read")||canManageInvoice;
  const canReadInvoicePatientIdentity=permissions.includes("billing.invoice.read")&&permissions.includes("billing.patient.identity.read");
  const canManagePayment=permissions.includes("billing.payment.manage");
  const canManageCatalogue=permissions.includes("billing.catalogue.manage");
  const canReadReport=permissions.includes("billing.report.read");
  const [departmentId,setDepartmentId]=useState(preferredDepartmentId);
  const [businessDate,setBusinessDate]=useState(localBusinessDate());
  const [queueEntries,setQueueEntries]=useState<QueueEntry[]>([]);
  const [selectedQueueEntryId,setSelectedQueueEntryId]=useState("");
  const [queueLoading,setQueueLoading]=useState(false);
  const [visitsLoaded,setVisitsLoaded]=useState(false);
  const [serviceItems,setServiceItems]=useState<BillingServiceItem[]>([]);
  const [serviceItemsLoading,setServiceItemsLoading]=useState(canReadInvoice);
  const [serviceItemsError,setServiceItemsError]=useState("");
  const [invoice,setInvoice]=useState<BillingInvoice|null>(null);
  const [invoicePatientIdentity,setInvoicePatientIdentity]=useState<{
    contextKey:string;
    status:"loading"|"loaded"|"unavailable";
    value?:BillingInvoicePatientIdentity;
  }|null>(null);
  const [quantities,setQuantities]=useState<Record<string,number>>({});
  const [paymentAmount,setPaymentAmount]=useState("");
  const [paymentMethod,setPaymentMethod]=useState("Cash");
  const [paymentReference,setPaymentReference]=useState("");
  const [receipt,setReceipt]=useState<BillingReceipt|null>(null);
  const [printTarget,setPrintTarget]=useState<"invoice"|"receipt"|null>(null);
  const [upiOpen,setUpiOpen]=useState(false);
  const [upiId,setUpiId]=useState("");
  const [upiLink,setUpiLink]=useState("");
  const [upiError,setUpiError]=useState("");
  const [tpaOpen,setTpaOpen]=useState(false);
  const [tpaInsurer,setTpaInsurer]=useState("");
  const [tpaPolicy,setTpaPolicy]=useState("");
  const [tpaApproved,setTpaApproved]=useState("");
  const [tpaStatus,setTpaStatus]=useState<TpaPreAuthStatus>("Submitted");
  const [gstOpen,setGstOpen]=useState(false);
  const [gstRate,setGstRate]=useState(12);
  const [gstHsn,setGstHsn]=useState("3004");
  const [payments,setPayments]=useState<BillingPayment[]>([]);
  const [receiptLoadingId,setReceiptLoadingId]=useState("");
  const [dailyReport,setDailyReport]=useState<{contextKey:string;report:DailyCollectionReport}|null>(null);
  const [dailyReportLoading,setDailyReportLoading]=useState(false);
  const [dailyReportError,setDailyReportError]=useState("");
  const dailyReportRequestVersion=useRef(0);
  const dailyReportContextKey=`${tenantId}:${hospitalId}:${businessDate}`;
  const [patientLedgerSearchText,setPatientLedgerSearchText]=useState("");
  const [patientLedgerPage,setPatientLedgerPage]=useState<{contextKey:string;page:BillingPatientLedgerPage}|null>(null);
  const [patientLedgerLoading,setPatientLedgerLoading]=useState(false);
  const [patientLedgerError,setPatientLedgerError]=useState("");
  const patientLedgerRequestVersion=useRef(0);
  const patientLedgerContextKey=`${tenantId}:${hospitalId}:${departmentId}`;
  const [loading,setLoading]=useState(false);
  const [invoiceLookupLoading,setInvoiceLookupLoading]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [handoffNotice,setHandoffNotice]=useState("");
  const [serviceCode,setServiceCode]=useState("");
  const [serviceName,setServiceName]=useState("");
  const [serviceCategory,setServiceCategory]=useState("Consultation");
  const [servicePrice,setServicePrice]=useState("");
  useEffect(()=>{
    if(!printTarget)return;
    const handleAfterPrint=()=>setPrintTarget(null);
    window.addEventListener("afterprint",handleAfterPrint);
    window.print();
    return ()=>window.removeEventListener("afterprint",handleAfterPrint);
  },[printTarget]);

  const lastAutoLoadContext=useRef("");
  const queueLoadVersion=useRef(0);
  const onHandoffResolvedRef=useRef(onHandoffResolved);
  useEffect(()=>{onHandoffResolvedRef.current=onHandoffResolved;},[onHandoffResolved]);

  useEffect(()=>{
    setDepartmentId(current=>{
      if(departments.some(x=>x.id===preferredDepartmentId))return preferredDepartmentId;
      if(departments.some(x=>x.id===current))return current;
      return departments.length===1?departments[0].id:"";
    });
  },[departments,preferredDepartmentId]);

  useEffect(()=>{
    if(preferredBusinessDate&&preferredBusinessDate!==businessDate)setBusinessDate(preferredBusinessDate);
  },[preferredBusinessDate,businessDate]);

  useEffect(()=>{
    dailyReportRequestVersion.current++;
    setDailyReport(null);
    setDailyReportError("");
    setDailyReportLoading(false);
  },[tenantId,hospitalId,businessDate,canReadReport]);

  useEffect(()=>{
    patientLedgerRequestVersion.current++;
    setPatientLedgerPage(null);
    setPatientLedgerError("");
    setPatientLedgerLoading(false);
  },[tenantId,hospitalId,departmentId,canReadInvoicePatientIdentity]);

  useEffect(()=>{
    let active=true;
    if(!canReadInvoice||!hospitalId){
      setServiceItems([]);
      setServiceItemsError("");
      setServiceItemsLoading(false);
      return ()=>{active=false;};
    }
    setServiceItems([]);
    setServiceItemsError("");
    setServiceItemsLoading(true);
    listBillingServiceItems(baseUrl,accessToken,tenantId,hospitalId)
      .then(items=>{if(active)setServiceItems(items);})
      .catch(error=>{if(active){setServiceItems([]);setServiceItemsError(errorMessage(error));}})
      .finally(()=>{if(active)setServiceItemsLoading(false);});
    return ()=>{active=false;};
  },[baseUrl,accessToken,tenantId,hospitalId,canReadInvoice]);

  useEffect(()=>{
    setInvoice(null);setReceipt(null);setPayments([]);setQuantities({});setSelectedQueueEntryId("");setQueueEntries([]);setVisitsLoaded(false);setInvoiceLookupLoading(false);setHandoffNotice("");
  },[departmentId,businessDate]);

  useEffect(()=>{
    // A visit change starts a new billing context. Never carry an unsent
    // payment draft, reconciliation reference or service quantities to another visit.
    setInvoice(null);
    setReceipt(null);
    setPayments([]);
    setQuantities({});
    setPaymentAmount("");
    setPaymentReference("");
    setReceiptLoadingId("");
    setError("");
    setSuccess("");

    if(!selectedQueueEntryId||!canReadInvoice){
      setLoading(false);setInvoiceLookupLoading(false);
      return;
    }

    let active=true;
    setLoading(true);setInvoiceLookupLoading(true);
    getInvoiceForVisit(baseUrl,accessToken,tenantId,hospitalId,selectedQueueEntryId)
      .then(async value=>{
        if(!active)return;
        setInvoice(value);
        const history=await listBillingPayments(baseUrl,accessToken,tenantId,hospitalId,value.id);
        if(active)setPayments(history);
      })
      .catch(error=>{
        if(!active)return;
        if(error instanceof ApiError&&error.status===404){setInvoice(null);setPayments([]);return;}
        setError(errorMessage(error));
      })
      .finally(()=>{if(active){setLoading(false);setInvoiceLookupLoading(false);}});
    return ()=>{active=false;};
  },[baseUrl,accessToken,tenantId,hospitalId,selectedQueueEntryId,canReadInvoice]);

  const invoiceIdentityContextKey=invoice
    ? `${tenantId}:${hospitalId}:${invoice.id}`
    : "";

  useEffect(()=>{
    let active=true;
    if(!invoice||!canReadInvoicePatientIdentity){
      setInvoicePatientIdentity(null);
      return ()=>{active=false;};
    }

    const contextKey=`${tenantId}:${hospitalId}:${invoice.id}`;
    setInvoicePatientIdentity({contextKey,status:"loading"});
    getBillingInvoicePatientIdentity(baseUrl,accessToken,tenantId,hospitalId,invoice.id)
      .then(value=>{
        if(active)setInvoicePatientIdentity({contextKey,status:"loaded",value});
      })
      .catch(()=>{
        // Keep all authorization and existence failures non-disclosing in the UI.
        if(active)setInvoicePatientIdentity({contextKey,status:"unavailable"});
      });

    return ()=>{active=false;};
  },[baseUrl,accessToken,tenantId,hospitalId,invoice?.id,canReadInvoicePatientIdentity]);

  const refreshVisits=useCallback(async()=>{
    if(!canReadInvoice){
      setQueueEntries([]);setSelectedQueueEntryId("");setInvoice(null);setPayments([]);
      setVisitsLoaded(false);setQueueLoading(false);
      setError("This membership does not have billing invoice read access.");
      return;
    }
    if(!departmentId||!businessDate)return;
    const requestVersion=++queueLoadVersion.current;
    const requestedHandoff=handoffVisit&&handoffVisit.departmentId===departmentId&&handoffVisit.businessDate===businessDate?handoffVisit:null;
    setHandoffNotice("");
    setQueueLoading(true);setVisitsLoaded(false);setError("");setSuccess("");setQueueEntries([]);setSelectedQueueEntryId("");setInvoice(null);
    try{
      const page=await listQueue(baseUrl,accessToken,tenantId,hospitalId,departmentId,businessDate);
      if(requestVersion!==queueLoadVersion.current)return;
      const eligible=page.items.filter(x=>x.status==="InProgress"||x.status==="Completed");
      setQueueEntries(eligible);
      setVisitsLoaded(true);
      if(requestedHandoff){
        const match=resolveBillingHandoffEntry(eligible,requestedHandoff);
        if(match){
          setSelectedQueueEntryId(match.id);
          setHandoffNotice(`Token #${match.tokenNumber} from My work is selected. Review the visit and invoice details; no invoice or payment has been created.`);
          onHandoffResolvedRef.current?.(requestedHandoff);
        }else{
          setHandoffNotice(`Token #${requestedHandoff.tokenNumber} from My work could not be matched in the currently loaded Billing list. Confirm the department and date, then reload visits or select a visit manually. No invoice was issued.`);
        }
      }
      if(eligible.length===0)setSuccess("No in-progress or completed visits are available for billing on this date.");
    }catch(error){
      if(requestVersion===queueLoadVersion.current){
        setError(errorMessage(error));
        if(requestedHandoff)setHandoffNotice(`Token #${requestedHandoff.tokenNumber} could not be verified because the Billing visit list failed to load. Retry before issuing an invoice.`);
      }
    }
    finally{
      if(requestVersion===queueLoadVersion.current)setQueueLoading(false);
    }
  },[baseUrl,accessToken,tenantId,hospitalId,departmentId,businessDate,canReadInvoice,handoffVisit]);

  useEffect(()=>{
    if(!isActive){
      lastAutoLoadContext.current="";
      return;
    }
    if(!canReadInvoice||!departmentId||!businessDate){
      lastAutoLoadContext.current="";
      return;
    }
    if(preferredDepartmentId&&departments.some(item=>item.id===preferredDepartmentId)&&departmentId!==preferredDepartmentId)return;
    if(preferredBusinessDate&&businessDate!==preferredBusinessDate)return;
    const contextKey=`${departmentId}:${businessDate}`;
    if(lastAutoLoadContext.current===contextKey&&!handoffVisit)return;
    lastAutoLoadContext.current=contextKey;
    void refreshVisits();
  },[isActive,canReadInvoice,departmentId,businessDate,refreshVisits,preferredDepartmentId,departments,preferredBusinessDate,handoffVisit]);

  async function refreshCatalogue(){
    setServiceItemsLoading(true);
    setServiceItemsError("");
    try{
      const items=await listBillingServiceItems(baseUrl,accessToken,tenantId,hospitalId);
      setServiceItems(items);
    }catch(error){
      setServiceItems([]);
      setServiceItemsError(errorMessage(error));
    }finally{
      setServiceItemsLoading(false);
    }
  }

  async function issueInvoice(){
    if(!selectedQueueEntryId)return;
    const lines=serviceItems.filter(x=>x.isActive&&(quantities[x.id]??0)>0).map(x=>({serviceItemId:x.id,quantity:quantities[x.id]}));
    if(lines.length===0){setError("Select at least one service and quantity.");return;}
    setLoading(true);setError("");setSuccess("");setReceipt(null);
    try{
      const created=await createBillingInvoice(baseUrl,accessToken,tenantId,hospitalId,{queueEntryId:selectedQueueEntryId,lines});
      setInvoice(created);setQuantities({});setSuccess("Invoice issued successfully.");
    }catch(error){setError(errorMessage(error));}
    finally{setLoading(false);}
  }

  async function acceptPayment(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!invoice)return;
    const amount=Number(paymentAmount);
    if(!Number.isFinite(amount)||amount<=0||amount>invoice.balanceDue){setError("Enter a payment amount within the outstanding balance.");return;}
    setLoading(true);setError("");setSuccess("");setReceipt(null);
    try{
      const payment=await recordBillingPayment(baseUrl,accessToken,tenantId,hospitalId,invoice.id,{amount,method:paymentMethod,reference:paymentReference.trim()||null});
      const [updated,receiptValue,history]=await Promise.all([
        getInvoiceForVisit(baseUrl,accessToken,tenantId,hospitalId,selectedQueueEntryId),
        getBillingReceipt(baseUrl,accessToken,tenantId,hospitalId,payment.id),
        listBillingPayments(baseUrl,accessToken,tenantId,hospitalId,invoice.id)
      ]);
      setInvoice(updated);setReceipt(receiptValue);setPayments(history);setPaymentAmount("");setPaymentReference("");
      setSuccess(updated.status==="Paid"?"Invoice fully settled.":"Payment recorded; balance remains outstanding.");
    }catch(error){setError(errorMessage(error));}
    finally{setLoading(false);}
  }

  async function openReceipt(paymentId:string){
    setReceiptLoadingId(paymentId);setError("");
    try{setReceipt(await getBillingReceipt(baseUrl,accessToken,tenantId,hospitalId,paymentId));}
    catch(error){setError(errorMessage(error));}
    finally{setReceiptLoadingId("");}
  }

  async function createService(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setLoading(true);setError("");setSuccess("");
    try{
      await createBillingServiceItem(baseUrl,accessToken,tenantId,hospitalId,{code:serviceCode.trim(),name:serviceName.trim(),category:serviceCategory.trim(),unitPrice:Number(servicePrice),isActive:true});
      await refreshCatalogue();setServiceCode("");setServiceName("");setServicePrice("");setSuccess("Service added to the hospital catalogue.");
    }catch(error){setError(errorMessage(error));}
    finally{setLoading(false);}
  }

  async function loadDailyReport(){
    if(!canReadReport)return;
    const requestVersion=++dailyReportRequestVersion.current;
    const requestContextKey=dailyReportContextKey;
    setDailyReportLoading(true);
    setDailyReportError("");
    try{
      const report=await getDailyCollectionReport(baseUrl,accessToken,tenantId,hospitalId,businessDate,"Asia/Kolkata");
      if(requestVersion===dailyReportRequestVersion.current)setDailyReport({contextKey:requestContextKey,report});
    }catch(error){
      if(requestVersion===dailyReportRequestVersion.current){
        setDailyReport(null);
        setDailyReportError(errorMessage(error));
      }
    }finally{
      if(requestVersion===dailyReportRequestVersion.current)setDailyReportLoading(false);
    }
  }

  async function loadPatientLedgerPage(searchValue:string,pageNumber:number){
    if(!canReadInvoicePatientIdentity||!departmentId)return;
    const searchText=searchValue.trim();
    if(searchText.length<3){
      setPatientLedgerPage(null);
      setPatientLedgerError("Enter at least three characters to search the patient ledger.");
      return;
    }
    const requestVersion=++patientLedgerRequestVersion.current;
    const requestContextKey=patientLedgerContextKey;
    setPatientLedgerLoading(true);
    setPatientLedgerError("");
    try{
      const page=await searchBillingPatientLedger(
        baseUrl,accessToken,tenantId,hospitalId,
        {searchText,departmentId,page:pageNumber,pageSize:25}
      );
      if(requestVersion===patientLedgerRequestVersion.current){
        setPatientLedgerPage({contextKey:requestContextKey,page});
      }
    }catch{
      if(requestVersion===patientLedgerRequestVersion.current){
        setPatientLedgerPage(null);
        setPatientLedgerError("Patient billing ledger is unavailable for your current Hospital/Department access.");
      }
    }finally{
      if(requestVersion===patientLedgerRequestVersion.current)setPatientLedgerLoading(false);
    }
  }

  async function searchPatientLedger(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    await loadPatientLedgerPage(patientLedgerSearchText,1);
  }

  const eligibleSelected=queueEntries.find(x=>x.id===selectedQueueEntryId);
  const selectedDepartmentName=departments.find(item=>item.id===departmentId)?.name ?? "";
  const visitsPrerequisite = departmentsLoading
    ? ""
    : !canReadInvoice
      ? "This membership does not have billing invoice read access. Ask an administrator to review the billing permissions assigned to this role."
      : !departmentId
        ? departments.length === 0
          ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
          : "Choose a department before loading billable visits."
        : "";
  const activeServiceItems = serviceItems.filter(item => item.isActive);
  const contextReady = Boolean(departmentId && businessDate);
  const billingJourneySteps: BillingJourneyStep[] = [
    {
      key: "context",
      title: "Choose a department and date",
      description: contextReady
        ? `${selectedDepartmentName} · ${businessDate}`
        : "Select the department and business date before loading billable visits.",
      state: contextReady ? "complete" : "current",
      status: contextReady ? "Complete" : "Next step"
    },
    {
      key: "visit",
      title: "Load and choose an OPD visit",
      description: !canReadInvoice
        ? "Visit and invoice details are not available because billing invoice read access is not assigned."
        : selectedQueueEntryId
          ? `Token #${eligibleSelected?.tokenNumber ?? ""} is selected. Patient identity remains separate from billing access.`
          : queueLoading
            ? "Loading eligible in-progress and completed visits for this department and date."
            : visitsLoaded && queueEntries.length === 0
              ? "No eligible visits were returned. Confirm the department/date and that Reception has completed the queue workflow."
              : visitsLoaded
                ? `${queueEntries.length} eligible visit(s) are loaded. Select a token in Visit selection.`
                : contextReady
                  ? "Load billable visits, then choose the OPD token to continue."
                  : "Choose the department and date first.",
      state: !canReadInvoice
        ? "blocked"
        : selectedQueueEntryId
          ? "complete"
          : visitsLoaded && queueEntries.length === 0
            ? "blocked"
            : contextReady
              ? "current"
              : "waiting",
      status: !canReadInvoice
        ? "Access needed"
        : selectedQueueEntryId
          ? "Complete"
          : queueLoading
            ? "Loading"
            : visitsLoaded && queueEntries.length === 0
              ? "No visits"
              : contextReady
                ? "Next step"
                : "Waiting"
    },
    {
      key: "invoice",
      title: "Review or issue the invoice",
      description: invoice
        ? `Invoice ${invoice.invoiceNumber} · ${invoice.status.replace(/([a-z0-9])([A-Z])/g, "$1 $2")}.`
        : !selectedQueueEntryId
          ? "Select an eligible OPD visit before reviewing or issuing its invoice."
          : invoiceLookupLoading
            ? "Checking whether an invoice already exists for the selected visit."
            : canManageInvoice
              ? "Review the active service items and quantities, then issue the operational invoice."
              : "Invoice issue permission is not assigned to this membership.",
      state: invoice
        ? "complete"
        : selectedQueueEntryId
          ? canManageInvoice ? "current" : "blocked"
          : "waiting",
      status: invoice
        ? "Complete"
        : selectedQueueEntryId
          ? invoiceLookupLoading ? "Checking" : canManageInvoice ? "Next step" : "Access needed"
          : "Waiting"
    },
    {
      key: "payment",
      title: "Record payment or close the bill",
      description: invoice
        ? invoice.balanceDue <= 0
          ? "The invoice balance is settled. Open a recorded payment from Payment history to view or print its receipt."
          : canManagePayment
            ? `Balance due ${money(invoice.balanceDue)}. Record a payment within the outstanding balance; the receipt is available after it is saved.`
            : `Balance due ${money(invoice.balanceDue)}. Payment recording is not assigned to this membership; hand off to an authorized cashier.`
        : "This step becomes available after an invoice exists for the selected visit.",
      state: invoice
        ? invoice.balanceDue <= 0
          ? "complete"
          : canManagePayment ? "current" : "blocked"
        : "waiting",
      status: invoice
        ? invoice.balanceDue <= 0
          ? "Settled"
          : canManagePayment ? "Next step" : "Access needed"
        : "Waiting"
    }
  ];

  const invoicePrerequisite = !selectedQueueEntryId
    ? "Select an eligible OPD visit before issuing an invoice."
    : serviceItemsLoading || serviceItemsError
      ? ""
      : activeServiceItems.length === 0
      ? "No active billing services are available. Ask a billing catalogue administrator to configure services."
      : !activeServiceItems.some(item => (quantities[item.id] ?? 0) > 0)
        ? "Choose at least one active service and enter a quantity before issuing the invoice."
        : "";
  return <section className="section billing-section" id="billing" data-print-target={printTarget ?? undefined}>
    <div className="section-heading"><div><label>REVENUE OPERATIONS</label><h2>OPD billing and settlement</h2></div></div>
    <div className="billing-panel">
    <div className="billing-journey" role="region" aria-labelledby="billing-journey-title">
      <div className="billing-journey-heading">
        <div>
          <span>WORKFLOW GUIDE</span>
          <h3 id="billing-journey-title">Your billing workflow</h3>
          <p>Follow the steps from an eligible OPD visit to invoice settlement. Billing uses visit tokens here; patient identity remains separately authorized and is not displayed in this workflow.</p>
        </div>
      </div>
      <ol className="billing-journey-steps" aria-label="Billing workflow steps">
        {billingJourneySteps.map((step,index)=>(
          <li className={`billing-journey-step billing-journey-step-${step.state}`} key={step.key} aria-label={`Step ${index+1}: ${step.title}. ${step.status}`}>
            <span className="billing-journey-step-number" aria-hidden="true">{index+1}</span>
            <div className="billing-journey-step-copy">
              <strong>{step.title}</strong>
              <small>{step.description}</small>
              <em>{step.status}</em>
            </div>
          </li>
        ))}
      </ol>
    </div>
      <div className="billing-toolbar">
        <div><label htmlFor="billing-department">Department</label><select id="billing-department" value={departmentId} disabled={loading||queueLoading} onChange={e=>{setDepartmentId(e.target.value);onDepartmentChange(e.target.value);if(handoffVisit)onHandoffResolvedRef.current?.(handoffVisit);}}><option value="">Select department</option>{departments.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <div><label htmlFor="billing-date">Business date</label><input id="billing-date" type="date" value={businessDate} disabled={loading||queueLoading} onChange={e=>{setBusinessDate(e.target.value);onBusinessDateChange(e.target.value);if(handoffVisit)onHandoffResolvedRef.current?.(handoffVisit);}}/></div>
        {visitsPrerequisite && <ActionPrerequisiteHint id="billing-visits-prerequisite">{visitsPrerequisite}</ActionPrerequisiteHint>}<button type="button" aria-describedby={visitsPrerequisite ? "billing-visits-prerequisite" : undefined} onClick={refreshVisits} disabled={!canReadInvoice||!departmentId||queueLoading||loading}>{queueLoading?"Loading visits…":"Load billable visits"}</button>
      </div>
      {error&&<p className="inline-error" role="alert">{error}</p>}
      {success&&<p className="inline-status" role="status">{success}</p>}
      {handoffNotice&&<p className="inline-status" role="status">{handoffNotice}</p>}
      <div className="billing-grid">
        <div className="billing-card">
          <h3>Visit selection</h3>
          <label htmlFor="billing-visit">In-progress or completed visit</label>
          <select id="billing-visit" value={selectedQueueEntryId} onChange={e=>{setSelectedQueueEntryId(e.target.value);setHandoffNotice("");if(handoffVisit)onHandoffResolvedRef.current?.(handoffVisit);}} disabled={queueEntries.length===0}>
            <option value="">Select a visit</option>{queueEntries.map(x=><option key={x.id} value={x.id}>Token #{String(x.tokenNumber).padStart(2,"0")} · {x.status}</option>)}
          </select>
          <p className="helper-text">Patient identity is not exposed in the billing queue selector. The invoice is linked to the selected OPD visit.</p>
          {eligibleSelected&&<p className="billing-meta">Visit token #{eligibleSelected.tokenNumber} · {eligibleSelected.queueDateLocal}</p>}
        </div>
        <div className="billing-card">
          <h3>Service catalogue</h3>
          {serviceItemsLoading
            ? <p className="inline-status" role="status">Loading billing service catalogue…</p>
            : serviceItemsError
              ? <div className="billing-catalogue-error"><p className="inline-error" role="alert">The billing service catalogue could not be loaded: {serviceItemsError}</p><button type="button" onClick={refreshCatalogue} disabled={serviceItemsLoading}>Retry catalogue load</button></div>
              : activeServiceItems.length===0
                ? <p className="helper-text">No active billing services are available. Ask a billing catalogue administrator to configure services.</p>
                : <div className="billing-service-list">{activeServiceItems.map(item=>{const qty=quantities[item.id]??0;const locked=!canManageInvoice||!!invoice||loading;return <div className="billing-service-row" key={item.id}><div><strong>{item.name}</strong><small>{item.code} · {item.category} · {money(item.unitPrice)} each</small>{qty>0&&<small className="billing-line-preview">Line total: {qty} × {money(item.unitPrice)} = <strong>{money(qty*item.unitPrice)}</strong></small>}</div><div className="billing-qty-control"><label htmlFor={"billing-qty-"+item.id}>Qty</label><div className="billing-qty-stepper"><button type="button" className="billing-qty-btn" aria-label={"Decrease quantity for "+item.name} onClick={()=>setQuantities(current=>({...current,[item.id]:Math.max(0,(current[item.id]??0)-1)}))} disabled={locked||qty<=0}>−</button><input id={"billing-qty-"+item.id} aria-label={"Quantity for "+item.name} type="number" min="0" max="100" step="1" value={qty} onChange={e=>setQuantities(current=>({...current,[item.id]:Math.max(0,Math.min(100,Math.floor(Number(e.target.value)||0)))}))} disabled={locked}/><button type="button" className="billing-qty-btn" aria-label={"Increase quantity for "+item.name} onClick={()=>setQuantities(current=>({...current,[item.id]:Math.min(100,(current[item.id]??0)+1)}))} disabled={locked||qty>=100}>+</button></div></div></div>;})}</div>}
          {invoice&&<p className="helper-text">An invoice is already issued for this visit. Quantities are locked until you select another billable visit.</p>}
          {canManageInvoice&&!invoice&&<>{invoicePrerequisite && <ActionPrerequisiteHint id="billing-invoice-prerequisite">{invoicePrerequisite}</ActionPrerequisiteHint>}<button type="button" aria-describedby={invoicePrerequisite ? "billing-invoice-prerequisite" : undefined} onClick={issueInvoice} disabled={!selectedQueueEntryId||loading||serviceItemsLoading||serviceItems.every(x=>!x.isActive||(quantities[x.id]??0)===0)}>{loading?"Issuing…":"Issue invoice"}</button></>}
        </div>
      </div>
      {canManageCatalogue&&<details className="billing-catalogue"><summary>Manage service catalogue</summary><form onSubmit={createService} className="billing-toolbar"><div><label htmlFor="billing-service-code">Service code</label><input id="billing-service-code" value={serviceCode} onChange={e=>setServiceCode(e.target.value)} maxLength={40} required/></div><div><label htmlFor="billing-service-name">Service name</label><input id="billing-service-name" value={serviceName} onChange={e=>setServiceName(e.target.value)} maxLength={160} required/></div><div><label htmlFor="billing-service-category">Category</label><input id="billing-service-category" value={serviceCategory} onChange={e=>setServiceCategory(e.target.value)} maxLength={80} required/></div><div><label htmlFor="billing-service-price">Unit price (INR)</label><input id="billing-service-price" type="number" min="0" step="0.01" value={servicePrice} onChange={e=>setServicePrice(e.target.value)} required/></div><button type="submit" disabled={loading}>Add service</button></form></details>}
      {invoice&&canReadInvoicePatientIdentity&&<section className="billing-patient-identity" aria-label="Authorized patient identity">
        <div className="billing-patient-identity-heading">
          <div>
            <span>MINIMUM-NECESSARY BILLING VIEW</span>
            <h3>Patient identity</h3>
          </div>
          <small>Selected hospital only</small>
        </div>
        {!invoicePatientIdentity||invoicePatientIdentity.contextKey!==invoiceIdentityContextKey||invoicePatientIdentity.status==="loading"
          ? <p className="inline-status" role="status">Loading authorized patient identity…</p>
          : invoicePatientIdentity.status==="unavailable"||!invoicePatientIdentity.value
            ? <p className="helper-text" role="status">Patient identity is unavailable for this invoice in your current access scope.</p>
            : <div className="billing-patient-identity-values">
                <div><span>Patient name</span><strong>{invoicePatientIdentity.value.patientName}</strong></div>
                <div><span>Hospital MRN</span><strong>{invoicePatientIdentity.value.medicalRecordNumber||"Not assigned"}</strong></div>
              </div>}
      </section>}
      {invoice&&<div className="billing-invoice">
        <div className="billing-document-header">
          <div>
            <span className="billing-document-kicker">HEAPCARE · HOSPITAL BILLING</span>
            <h2>{hospitalName || "Hospital"}</h2>
            <p>Hospital billing invoice</p>
          </div>
          <span className="billing-document-type">Invoice</span>
        </div>
        <div className="billing-invoice-heading"><div><label>INVOICE REFERENCE</label><h3>{invoice.invoiceNumber}</h3><small>Issued {new Date(invoice.issuedAtUtc).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})}</small></div><span className={"invoice-status invoice-status-"+invoice.status.toLowerCase()}>{invoice.status}</span></div>
        <div className="billing-document-meta">
          {selectedDepartmentName && <span>Department: {selectedDepartmentName}</span>}
          {eligibleSelected && <span>OPD visit: Token #{String(eligibleSelected.tokenNumber).padStart(2,"0")}</span>}
        </div>
        <div className="billing-lines">{invoice.lines.map(line=><div className="billing-line" key={line.id}><div><strong>{line.description}</strong><small>{line.serviceCode} · Qty {line.quantity} × {money(line.unitPrice)}</small></div><b>{money(line.lineTotal)}</b></div>)}</div>
        <div className="billing-totals"><div><span>Subtotal</span><b>{money(invoice.subtotal)}</b></div><div><span>Paid</span><b>{money(invoice.amountPaid)}</b></div><div className="billing-balance"><span>Balance due</span><b>{money(invoice.balanceDue)}</b></div></div>
        <p className="billing-document-disclaimer">Issued from recorded hospital service charges and invoice line snapshots.</p>
        <div className="billing-document-actions">
          <button type="button" className="billing-print-action" onClick={()=>setPrintTarget("invoice")}>Print invoice</button>
          <button type="button" className="billing-print-action" onClick={()=>{
            const html=buildInvoiceHtml({
              hospitalName:hospitalName||"Hospital",
              invoiceNumber:invoice.invoiceNumber,
              issuedAt:new Date(invoice.issuedAtUtc).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}),
              patientName:invoicePatientIdentity?.value?.patientName||"Patient",
              patientMrn:invoicePatientIdentity?.value?.medicalRecordNumber??undefined,
              status:invoice.status,
              lines:invoice.lines.map(l=>({description:l.description,quantity:l.quantity,unitPrice:l.unitPrice,amount:l.lineTotal})),
              totalAmount:invoice.subtotal,
              amountPaid:invoice.amountPaid,
              balanceDue:invoice.balanceDue,
              upiLink:upiLink||undefined
            });
            const opened=openPrintableHtmlWindow(html);
            if(!opened)setError("Your browser blocked the PDF preview window. Allow pop-ups for this site or use Print invoice → Save as PDF.");
          }}>Download PDF</button>
          {invoice.balanceDue>0&&<button type="button" className="billing-print-action" onClick={()=>{setUpiOpen(v=>!v);setUpiError("");}}>UPI Pay Link</button>}
          <button type="button" className="billing-print-action" onClick={()=>setTpaOpen(v=>!v)}>TPA Pre-Auth</button>
          <button type="button" className="billing-print-action" onClick={()=>setGstOpen(v=>!v)}>GST / HSN</button>
        </div>
        {gstOpen&&(()=>{
          const gst=calculateGstLine({description:invoice.invoiceNumber,hsnCode:gstHsn.trim()||undefined,taxableAmount:invoice.subtotal,gstRatePercent:gstRate});
          return <div className="billing-gst-panel" style={{margin:"12px 0",padding:"14px 16px",border:"1px solid #d5e1ee",borderRadius:"10px",background:"#f8fafc",display:"grid",gap:"10px"}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:"8px",flexWrap:"wrap",alignItems:"center"}}>
              <strong style={{fontSize:"13px",color:"#10243a"}}>GST / HSN Tax Estimate (Preview Only)</strong>
              <small style={{fontSize:"11.5px",color:"#64748b"}}>Not saved on the invoice · Standard OPD consultations (SAC 999312) are typically 0% GST exempt</small>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:"10px",alignItems:"end"}}>
              <div style={{display:"grid",gap:"4px"}}>
                <label htmlFor="billing-gst-hsn" style={{fontSize:"12px",fontWeight:650,color:"#334155"}}>HSN / SAC code</label>
                <input id="billing-gst-hsn" type="text" placeholder="e.g. 999312" value={gstHsn} onChange={e=>setGstHsn(e.target.value)} style={{width:"100%",padding:"8px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}/>
              </div>
              <div style={{display:"grid",gap:"4px"}}>
                <label htmlFor="billing-gst-rate" style={{fontSize:"12px",fontWeight:650,color:"#334155"}}>GST rate</label>
                <select id="billing-gst-rate" value={gstRate} onChange={e=>setGstRate(Number(e.target.value))} style={{width:"100%",padding:"8px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}>
                  <option value={0}>0% GST (Exempt)</option>
                  <option value={5}>5% GST (2.5% CGST + 2.5% SGST)</option>
                  <option value={12}>12% GST (6% CGST + 6% SGST)</option>
                  <option value={18}>18% GST (9% CGST + 9% SGST)</option>
                </select>
              </div>
            </div>
            <div style={{fontSize:"12.5px",color:"#334155"}}>
              Taxable: <strong>{money(gst.taxableAmount)}</strong> · CGST: <strong>{money(gst.cgstAmount)}</strong> · SGST: <strong>{money(gst.sgstAmount)}</strong> · Estimated Gross: <strong style={{color:"#0e827c"}}>{money(gst.grossAmount)}</strong>
            </div>
          </div>;
        })()}
        {tpaOpen&&(()=>{
          const summary=computeTpaClaimSummary({
            insurerName:tpaInsurer.trim()||"Insurer",
            policyNumber:tpaPolicy.trim()||"—",
            totalBillAmount:invoice.subtotal,
            approvedAmount:Number(tpaApproved)||0,
            status:tpaStatus
          });
          return <div className="billing-tpa-panel" style={{margin:"12px 0",padding:"12px 14px",border:"1px solid #d5e1ee",borderRadius:"10px",background:"#f8fafc",display:"grid",gap:"8px"}}>
            <strong style={{fontSize:"13px",color:"#10243a"}}>TPA / Cashless Pre-Auth Estimator</strong>
            <div style={{display:"flex",gap:"8px",flexWrap:"wrap",alignItems:"center"}}>
              <input type="text" placeholder="Insurer / TPA name" value={tpaInsurer} onChange={e=>setTpaInsurer(e.target.value)} style={{flex:"1 1 160px",padding:"7px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}/>
              <input type="text" placeholder="Policy number" value={tpaPolicy} onChange={e=>setTpaPolicy(e.target.value)} style={{flex:"1 1 140px",padding:"7px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}/>
              <input type="number" min="0" max={invoice.subtotal} step="0.01" placeholder="Approved INR" value={tpaApproved} onChange={e=>setTpaApproved(e.target.value)} style={{width:"130px",padding:"7px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}/>
              <select value={tpaStatus} onChange={e=>setTpaStatus(e.target.value as TpaPreAuthStatus)} style={{padding:"7px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}>
                <option value="NotSubmitted">Not Submitted</option>
                <option value="Submitted">Submitted</option>
                <option value="Approved">Approved</option>
                <option value="PartiallyApproved">Partially Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Settled">Settled</option>
              </select>
            </div>
            <div style={{fontSize:"12.5px",color:"#334155"}}>
              Bill: <strong>{money(summary.totalBillAmount)}</strong> · Approved: <strong>{money(summary.approvedAmount)}</strong> · Patient Co-pay: <strong style={{color:"#0e827c"}}>{money(summary.patientCopayAmount)}</strong> · Status: <strong>{summary.status}</strong>
            </div>
          </div>;
        })()}
        {upiOpen&&invoice.balanceDue>0&&<div className="billing-upi-panel" style={{margin:"12px 0",padding:"12px 14px",border:"1px solid #cdeae3",borderRadius:"10px",background:"#f3faf8",display:"grid",gap:"8px"}}>
          <div style={{display:"flex",gap:"8px",flexWrap:"wrap",alignItems:"center"}}>
            <input type="text" placeholder="Hospital UPI ID (e.g. hospital@upi)" value={upiId} onChange={e=>setUpiId(e.target.value)} style={{flex:"1 1 220px",padding:"8px 10px",borderRadius:"8px",border:"1px solid #cbd5e1"}}/>
            <button type="button" onClick={()=>{
              setUpiError("");
              try{
                setUpiLink(buildUpiPaymentLink({upiId,payeeName:hospitalName||"HeapCare Hospital",amount:invoice.balanceDue,note:`Invoice ${invoice.invoiceNumber}`,transactionRef:invoice.invoiceNumber}));
              }catch(err){
                setUpiError(err instanceof Error?err.message:"Invalid UPI details.");
                setUpiLink("");
              }
            }}>Generate link</button>
          </div>
          {upiError&&<p className="inline-error" role="alert" style={{margin:0}}>{upiError}</p>}
          {upiLink&&<div style={{fontSize:"12px",wordBreak:"break-all"}}>
            <strong>UPI URI ({money(invoice.balanceDue)}):</strong> <code>{upiLink}</code>{" "}
            <a href={upiLink} style={{fontWeight:700,color:"#0e827c"}}>Open UPI App</a>
          </div>}
        </div>}
        {canManagePayment&&invoice.balanceDue>0&&<form className="billing-payment-form" onSubmit={acceptPayment}>
          <h3>Record payment</h3>
          <div><label htmlFor="billing-payment-amount">Amount (INR)</label><input id="billing-payment-amount" type="number" min="0.01" max={invoice.balanceDue} step="0.01" value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)} required/></div>
          <div><label htmlFor="billing-payment-method">Method</label><select id="billing-payment-method" value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Card">Card</option><option value="BankTransfer">Bank transfer</option></select></div>
          <div><label htmlFor="billing-payment-reference">Reference (optional)</label><input id="billing-payment-reference" value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={80}/></div>
          <button type="submit" disabled={loading}>{loading?"Recording…":"Record payment"}</button>
        </form>}
        {payments.length>0&&<div className="billing-payment-history">
          <h3>Payment history</h3>
          {payments.map(payment=><div className="billing-payment-history-row" key={payment.id}>
            <div><strong>{payment.receiptNumber}</strong><small>{money(payment.amount)} · {payment.method} · {formatDateTimeInTimeZone(payment.paidAtUtc, BILLING_TIME_ZONE)}</small></div>
            <button type="button" onClick={()=>openReceipt(payment.id)} disabled={loading||receiptLoadingId===payment.id}>{receiptLoadingId===payment.id?"Loading…":"View receipt"}</button>
          </div>)}
        </div>}
        {receipt&&<div className="billing-receipt">
          <div className="billing-document-header">
            <div>
              <span className="billing-document-kicker">HEAPCARE · HOSPITAL BILLING</span>
              <h2>{hospitalName || "Hospital"}</h2>
              <p>Payment receipt for recorded settlement</p>
            </div>
            <span className="billing-document-type">Payment Receipt</span>
          </div>
          <label>PAYMENT RECEIPT</label>
          <strong>{receipt.receiptNumber}</strong>
          <span>Invoice reference: {receipt.invoiceNumber}</span>
          <span>Payment date: {new Date(receipt.paidAtUtc).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})}</span>
          <span>Amount received: {money(receipt.amount)}</span>
          <span>Payment method: {receipt.method}</span>
          {receipt.reference&&<span>Reconciliation reference: {receipt.reference}</span>}
          <p className="billing-document-disclaimer">Confirms recorded payment allocation against the referenced hospital invoice.</p>
          <div className="billing-document-actions"><button type="button" className="billing-print-action" onClick={()=>setPrintTarget("receipt")}>Print receipt</button></div>
        </div>}
      </div>}
    </div>
    {canReadInvoicePatientIdentity&&<section className="billing-patient-ledger" aria-label="Patient-wise billing ledger">
      <div className="billing-patient-ledger-heading">
        <div>
          <label>SCOPED PATIENT SEARCH</label>
          <h3>Patient-wise billing ledger</h3>
          <p>Search by patient name prefix or exact hospital MRN within the selected department.</p>
        </div>
        <small>{hospitalName || "Selected hospital"} · {selectedDepartmentName || "Select department"}</small>
      </div>
      <form className="billing-patient-ledger-form" onSubmit={searchPatientLedger}>
        <div>
          <label htmlFor="billing-patient-ledger-search">Patient name prefix or exact hospital MRN</label>
          <input
            id="billing-patient-ledger-search"
            value={patientLedgerSearchText}
            onChange={event=>{patientLedgerRequestVersion.current++;setPatientLedgerLoading(false);setPatientLedgerSearchText(event.target.value);setPatientLedgerPage(null);setPatientLedgerError("");}}
            maxLength={100}
            autoComplete="off"
            placeholder="Enter at least 3 characters"
          />
        </div>
        <button type="submit" disabled={!departmentId||patientLedgerLoading||patientLedgerSearchText.trim().length<3}>
          {patientLedgerLoading?"Searching…":"Search ledger"}
        </button>
      </form>
      <p className="helper-text">Results are limited to this hospital and the selected department. Names use prefix matching; MRNs use exact matching. Maximum 25 rows per page.</p>
      {patientLedgerError&&<p className="inline-error" role="alert">{patientLedgerError}</p>}
      {patientLedgerLoading&&<p className="inline-status" role="status">{patientLedgerPage?.contextKey===patientLedgerContextKey?"Updating the authorized patient ledger results…":"Searching the authorized patient ledger…"}</p>}
      {patientLedgerPage?.contextKey===patientLedgerContextKey&&(
        <div className="billing-patient-ledger-results" role="region" aria-label="Patient billing ledger results" aria-busy={patientLedgerLoading}>
          {patientLedgerPage.page.items.length===0
            ? <p className="helper-text">No matching invoices were found in this Department.</p>
            : <div className="billing-patient-ledger-table-wrap">
                <table className="billing-patient-ledger-table">
                  <thead><tr><th>Patient</th><th>Hospital MRN</th><th>Invoice</th><th>Issued</th><th>Status</th><th>Subtotal</th><th>Paid</th><th>Balance</th></tr></thead>
                  <tbody>{patientLedgerPage.page.items.map((item,index)=>(
                    <tr key={item.invoiceNumber+":"+index}>
                      <td>{item.patientName}</td>
                      <td>{item.medicalRecordNumber||"Not assigned"}</td>
                      <td>{item.invoiceNumber}</td>
                      <td>{new Date(item.issuedAtUtc).toLocaleDateString("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"})}</td>
                      <td>{item.status}</td>
                      <td>{money(item.subtotal)}</td>
                      <td>{money(item.amountPaid)}</td>
                      <td>{money(item.balanceDue)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>}
          <div className="billing-patient-ledger-pagination">
            <small role="status" aria-live="polite" aria-atomic="true">Showing {patientLedgerPage.page.items.length} of {patientLedgerPage.page.totalCount} matching ledger rows · Page {patientLedgerPage.page.page} of {Math.max(1,Math.ceil(patientLedgerPage.page.totalCount/patientLedgerPage.page.pageSize))}</small>
            <div>
              <button type="button" onClick={()=>void loadPatientLedgerPage(patientLedgerSearchText,patientLedgerPage.page.page-1)} disabled={patientLedgerLoading||patientLedgerPage.page.page<=1}>Previous</button>
              <button type="button" onClick={()=>void loadPatientLedgerPage(patientLedgerSearchText,patientLedgerPage.page.page+1)} disabled={patientLedgerLoading||patientLedgerPage.page.page*patientLedgerPage.page.pageSize>=patientLedgerPage.page.totalCount}>Next</button>
            </div>
          </div>
        </div>
      )}
    </section>}
    {canReadReport&&<div className="billing-report">
      <div><label>DAILY COLLECTION</label><h3>Collection summary</h3><small>Business date: {businessDate}</small></div>
      <button type="button" onClick={loadDailyReport} disabled={dailyReportLoading}>{dailyReportLoading?"Loading…":"Load daily report"}</button>
      {dailyReportError&&<p className="inline-error" role="alert">{dailyReportError}</p>}
      {dailyReportLoading&&<p className="inline-status" role="status">Loading collection report for {businessDate}…</p>}
      {!dailyReportLoading&&dailyReport?.contextKey===dailyReportContextKey
        ? <div className="billing-report-summary"><div><small>Total collected</small><strong>{money(dailyReport.report.totalCollected)}</strong></div><div><small>Payments</small><strong>{dailyReport.report.paymentCount}</strong></div>{Object.entries(dailyReport.report.byMethod).map(([method,total])=><div key={method}><small>{method}</small><strong>{money(total)}</strong></div>)}</div>
        : !dailyReportLoading&&!dailyReportError
          ? <p className="helper-text">No collection report is loaded for {businessDate}. Load the report to view this date’s collections.</p>
          : null}
    </div>}
    {permissions.some(p => p === "billing.charge.manage" || p === "billing.deposit.read" || p === "billing.refund.read" || p === "billing.reconciliation.read") && (
      <BillingRevenueCyclePanels
        baseUrl={baseUrl}
        accessToken={accessToken}
        tenantId={tenantId}
        hospitalId={hospitalId}
        departmentId={departmentId}
        businessDate={businessDate}
        permissions={permissions}
      />
    )}
  </section>;
}
