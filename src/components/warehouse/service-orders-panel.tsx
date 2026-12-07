"use client";
import { Ui } from "@/components/ui/ui-text";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  FileDown,
  Plus,
  ScanBarcode,
  Trash2,
  ArrowLeft,
  MessageSquarePlus,
  Package,
  Wrench,
  Activity,
  ClipboardCheck,
  Lock,
  LockOpen,
  Stamp,
  BadgeCheck,
  MessageCircle,
  ChevronDown,
  Loader2,
} from "lucide-react";
import { ServicePricingSummary } from "@/components/service-orders/service-pricing-summary";
import { Button } from "@/components/ui/button";
import { CameraButton } from "@/components/media/camera-capture";
import { SearchInput } from "@/components/ui/search-input";
import {
  DesktopTable,
  ResponsiveDataList,
} from "@/components/ui/responsive-data-list";
import { SortableTable } from "@/components/ui/sortable-table";
import { matchByScanFields } from "@/lib/scan/match-local";
import type { ScanResult } from "@/lib/scan/lookup";
import { useScanResolved } from "@/lib/scan/use-scan-resolved";
import { ReadOnlyBanner } from "@/components/warehouse/read-only-banner";
import { getSession } from "@/lib/auth";
import { usePermissions, useSessionAccess } from "@/lib/auth/use-permissions";
import { getClientEquipment, getClients } from "@/lib/clients/storage";
import { getServiceContracts } from "@/lib/contracts/storage";
import { contractLabel, type ServiceContract } from "@/lib/contracts/types";
import type { Client, ClientEquipment } from "@/lib/clients/types";
import { catalogModelLabel } from "@/lib/inventory/product-label";
import { getInventoryItems } from "@/lib/inventory/storage";
import type { InventoryItem } from "@/lib/inventory/types";
import {
  downloadServiceDeliveryPdf,
  downloadServiceHospitalPdf,
  downloadServiceQuotePdf,
  downloadServiceWorkOrderPdf,
} from "@/lib/service-orders/pdf";
import {
  addLinkedEquipment,
  addServiceOrderFunctionTest,
  addServiceOrderInstrument,
  addServiceOrderNote,
  applyChecklistTemplate,
  createServiceOrder,
  deleteServiceOrder,
  deleteServiceOrderDocument,
  deleteServiceOrderImage,
  getChecklistTemplates,
  getServiceOrder,
  getServiceOrders,
  removeLinkedEquipment,
  removeServiceOrderInstrument,
  replaceServiceOrderLines,
  setServiceOrderStatus,
  updateChecklistItem,
  updateFunctionTestMeasurement,
  updateServiceOrder,
  uploadServiceOrderDocument,
  uploadServiceOrderImage,
  setServiceOrderLock,
} from "@/lib/service-orders/storage";
import { getBiomedicalInstruments } from "@/lib/biomedical-instruments/storage";
import { isActorServiceAdvisor, listStaffMembers, type StaffMember } from "@/lib/users/staff";
import { StaffSelect } from "@/components/warehouse/staff-select";
import {
  createQualitySurveyFromOrder,
  getQualitySurveysForOrder,
  markSurveySent,
  surveyWhatsAppHref,
} from "@/lib/quality/storage";
import {
  surveyAverage,
  surveyStatusLabel,
  type QualitySurvey,
} from "@/lib/quality/types";
import { ServiceImageLightbox } from "@/components/warehouse/service-image-lightbox";
import {
  biomedicalInstrumentTypeLabel,
  type BiomedicalInstrument,
} from "@/lib/biomedical-instruments/types";
import {
  createServiceOrderRequisition,
  getServiceOrderRequisitions,
} from "@/lib/service-orders/requisition-storage";
import {
  requisitionStatusLabel,
  type ServiceOrderRequisition,
} from "@/lib/service-orders/requisitions";
import { downloadRequisitionPdf } from "@/lib/service-orders/requisition-pdf";
import { openStoredFileOnMobile } from "@/lib/print/open-pdf";
import { ApplySupplyKitBar } from "@/components/warehouse/apply-supply-kit";
import {
  ServiceCatalogPicker,
  ServiceLineStockCell,
} from "@/components/service-orders/service-catalog-picker";
import { getSupplyKits, type KitServiceLine } from "@/lib/kits/storage";
import { serviceLineKindForCategory, type SupplyKit } from "@/lib/kits/types";
import {
  getInventoryStock,
  type InventoryStock,
} from "@/lib/inventory/tracking";
import {
  CHECKLIST_RESULTS,
  DEFAULT_SERVICE_PRICING,
  FUNCTION_TEST_RESULTS,
  IMAGE_STAGES,
  LINKED_EQUIPMENT_RELATIONS,
  SERVICE_LINE_STATUSES,
  SERVICE_ORDER_STATUSES,
  SERVICE_TYPES,
  checklistItemsByKind,
  clampPercent,
  computeServiceTotals,
  formatValidInterval,
  hasValidInterval,
  inferEquipmentKind,
  isHospitalSignedDocument,
  isImageDocumentFile,
  lineAmount,
  parseOptionalNumber,
  preferChecklistTemplate,
  pricingFromOrder,
  serviceLineKindLabel,
  serviceOrderStatusLabel,
  serviceTypeLabel,
  timeInStatus,
  type ServicePricing,
  type ChecklistResult,
  type ChecklistTemplate,
  type ImageStage,
  type ServiceLineKind,
  type ServiceOrder,
  type ServiceOrderInput,
  type ServiceOrderLineInput,
  type ServiceOrderStatus,
  type ServiceType,
} from "@/lib/service-orders/types";
import { cn } from "@/lib/utils";

const fieldClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none";

type DetailTab =
  | "recepcion"
  | "diagnostico"
  | "pruebas"
  | "servicios"
  | "mensajes"
  | "entrega";

type DraftLine = ServiceOrderLineInput & { key: string };

function money(value: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function statusTone(status: ServiceOrderStatus) {
  switch (status) {
    case "entregado":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200";
    case "terminado":
      return "bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200";
    case "en_proceso":
    case "diagnostico":
      return "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200";
    case "espera_refacciones":
      return "bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200";
    case "cotizacion":
    case "borrador":
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
    case "recibido":
      return "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200";
    case "cancelado":
      return "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function emptyForm(): ServiceOrderInput {
  return {
    orderKind: "servicio",
    status: "recibido",
    priority: "normal",
    serviceType: "diagnostico",
    clientId: null,
    clientName: "",
    contactName: "",
    contactPhone: "",
    contactEmail: "",
    equipmentId: null,
    equipmentName: "",
    equipmentBrand: "",
    equipmentModel: "",
    equipmentSerial: "",
    equipmentLocation: "",
    contractId: null,
    contractNumber: "",
    deliveredBy: "",
    technician: "",
    advisor: "",
    checklistTemplateId: null,
    functionTestTemplateId: null,
    receptionAt: new Date().toISOString().slice(0, 10),
    promisedAt: "",
    nextServiceAt: "",
    faultReported: "",
    generalObservations: "",
    diagnosisNotes: "",
    serviceNotes: "",
    underWarranty: false,
    authorized: false,
    taxRate: 16,
    discount: 0,
  };
}

function newDraftLine(kind: ServiceLineKind = "insumos"): DraftLine {
  return {
    key: crypto.randomUUID(),
    lineKind: kind,
    productId: null,
    description: "",
    quantity: 1,
    unit: "pza",
    unitPrice: 0,
    lineStatus: "pendiente",
    notes: "",
  };
}

export function ServiceOrdersPanel({
  initialOrderId = null,
}: {
  initialOrderId?: string | null;
}) {
  const {
    canWrite,
    canCreate,
    canDelete,
    canExport,
    canApprove,
  } = usePermissions("ordenes_servicio");
  const { canWrite: canWriteQuality } = usePermissions("calidad");
  const { can } = useSessionAccess();
  const canViewPrices = can("precios.view");
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [equipment, setEquipment] = useState<ClientEquipment[]>([]);
  const [contracts, setContracts] = useState<ServiceContract[]>([]);
  const [instrumentsCatalog, setInstrumentsCatalog] = useState<
    BiomedicalInstrument[]
  >([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [products, setProducts] = useState<InventoryItem[]>([]);
  const [stockByProduct, setStockByProduct] = useState<Map<string, InventoryStock> | null>(
    null
  );
  const [kits, setKits] = useState<SupplyKit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [scanHint, setScanHint] = useState("");
  const [statusFilter, setStatusFilter] = useState<ServiceOrderStatus | "todas">(
    "todas"
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);
  const [showReception, setShowReception] = useState(false);
  const [form, setForm] = useState<ServiceOrderInput>(emptyForm);
  const [detailTab, setDetailTab] = useState<DetailTab>("recepcion");
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [pricingDraft, setPricingDraft] = useState<ServicePricing>(DEFAULT_SERVICE_PRICING);
  const [note, setNote] = useState("");
  const [imageStage, setImageStage] = useState<ImageStage>("recepcion");
  const [docsOpen, setDocsOpen] = useState(false);
  const [docsMenuPos, setDocsMenuPos] = useState<{
    top: number;
    right: number;
  } | null>(null);
  const [linkedEqId, setLinkedEqId] = useState("");
  const [linkedRelation, setLinkedRelation] = useState<string>(
    LINKED_EQUIPMENT_RELATIONS[1]?.id ?? "Monitor asociado"
  );
  const [linkedNotes, setLinkedNotes] = useState("");
  const [usedInstrumentId, setUsedInstrumentId] = useState("");
  const [usedInstrumentNotes, setUsedInstrumentNotes] = useState("");
  const [newTestLabel, setNewTestLabel] = useState("");
  const [newTestMin, setNewTestMin] = useState("");
  const [newTestMax, setNewTestMax] = useState("");
  const [newTestUnit, setNewTestUnit] = useState("");
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const [orderRequisitions, setOrderRequisitions] = useState<
    ServiceOrderRequisition[]
  >([]);
  const [orderSurveys, setOrderSurveys] = useState<QualitySurvey[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const docsButtonRef = useRef<HTMLDivElement>(null);
  const docsMenuRef = useRef<HTMLDivElement>(null);
  const openedFromQuery = useRef<string | null>(null);
  const session = getSession();
  const actor = session?.username ?? "usuario";

  const selected = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId]
  );

  const technicians = useMemo(
    () => staff.filter((member) => member.isTechnician),
    [staff]
  );
  const advisors = useMemo(
    () => staff.filter((member) => member.isServiceAdvisor),
    [staff]
  );
  const isAdvisor = isActorServiceAdvisor(staff, session) || canApprove;
  const canEdit = canWrite && !selected?.locked;

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const [list, tpls, clientList, inventory, instruments, staffList, contractList, kitList] =
        await Promise.all([
          getServiceOrders(),
          getChecklistTemplates(),
          getClients(),
          getInventoryItems({ kind: "producto" }),
          getBiomedicalInstruments(),
          listStaffMembers().catch(() => [] as StaffMember[]),
          getServiceContracts().catch(() => [] as ServiceContract[]),
          getSupplyKits().catch(() => [] as SupplyKit[]),
        ]);
      setOrders(list);
      setTemplates(tpls);
      setClients(clientList);
      setContracts(contractList);
      setProducts(inventory);
      setInstrumentsCatalog(instruments);
      setStaff(staffList);
      setKits(kitList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar órdenes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  useEffect(() => {
    if (detailTab !== "servicios" || stockByProduct) return;
    let active = true;
    getInventoryStock()
      .then((map) => {
        if (active) setStockByProduct(map);
      })
      .catch(() => {
        if (active) setStockByProduct(new Map());
      });
    return () => {
      active = false;
    };
  }, [detailTab, stockByProduct]);

  useEffect(() => {
    if (!form.clientId) {
      setEquipment([]);
      return;
    }
    void getClientEquipment(form.clientId)
      .then(setEquipment)
      .catch(() => setEquipment([]));
  }, [form.clientId]);

  useEffect(() => {
    if (!selectedId) {
      setOrderRequisitions([]);
      setOrderSurveys([]);
      return;
    }
    let active = true;
    void getServiceOrder(selectedId)
      .then((fresh) => {
        if (!active || !fresh) return;
        setOrders((rows) => {
          const exists = rows.some((row) => row.id === fresh.id);
          return exists
            ? rows.map((row) => (row.id === fresh.id ? fresh : row))
            : [fresh, ...rows];
        });
      })
      .catch(() => {});
    void getServiceOrderRequisitions({ serviceOrderId: selectedId })
      .then((rows) => {
        if (active) setOrderRequisitions(rows);
      })
      .catch(() => {
        if (active) setOrderRequisitions([]);
      });
    void getQualitySurveysForOrder(selectedId)
      .then((rows) => {
        if (active) setOrderSurveys(rows);
      })
      .catch(() => {
        if (active) setOrderSurveys([]);
      });
    return () => {
      active = false;
    };
  }, [selectedId, selected?.updatedAt]);

  useEffect(() => {
    if (!selected) return;
    setDraftLines(
      selected.lines.map((line) => ({
        key: line.id,
        lineKind: line.lineKind,
        productId: line.productId,
        description: line.description,
        quantity: line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        discountPercent: line.discountPercent,
        lineStatus: line.lineStatus,
        notes: line.notes,
      }))
    );
    setPricingDraft(pricingFromOrder(selected));
  }, [selected?.id, selected?.updatedAt]);

  const counts = useMemo(() => {
    const map = Object.fromEntries(
      SERVICE_ORDER_STATUSES.map((s) => [s.id, 0])
    ) as Record<ServiceOrderStatus, number>;
    for (const order of orders) map[order.status] += 1;
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "todas" && order.status !== statusFilter) return false;
      if (!q) return true;
      return [
        order.folio,
        order.clientName,
        order.equipmentName,
        order.equipmentSerial,
        order.contractNumber,
        order.technician,
        order.contactPhone,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [orders, query, statusFilter]);

  const onOrderScan = useCallback(
    ({ raw, result }: { raw: string; result: ScanResult }) => {
      if (showReception || selectedId) return;
      const order = matchByScanFields(
        orders,
        raw,
        (item) => [item.folio, item.equipmentSerial, item.contractNumber],
        result
      );
      if (!order) {
        setQuery(raw.trim());
        setScanHint(
          `Código leído sin coincidencia exacta (${raw.trim() || "vacío"}). Filtrado por la lectura.`
        );
        return;
      }
      setQuery(order.equipmentSerial || order.folio);
      setStatusFilter("todas");
      setSelectedId(order.id);
      setScanHint(`Escaneada: ${order.folio}${order.equipmentSerial ? ` · Serie ${order.equipmentSerial}` : ""}`);
    },
    [orders, showReception, selectedId]
  );
  useScanResolved(onOrderScan, { enabled: !showReception && !selectedId });

  const pricedLines = useMemo(
    () => draftLines.filter((line) => line.description.trim()),
    [draftLines]
  );

  const servicesDirty = useMemo(() => {
    if (!selected) return false;
    const saved = selected.lines.map((line) => [
      line.lineKind,
      line.description,
      Number(line.quantity),
      Number(line.unitPrice),
      clampPercent(line.discountPercent),
      line.lineStatus,
    ]);
    const draft = pricedLines.map((line) => [
      line.lineKind,
      line.description.trim(),
      Number(line.quantity),
      Number(line.unitPrice),
      clampPercent(line.discountPercent),
      line.lineStatus ?? "pendiente",
    ]);
    return (
      JSON.stringify(saved) !== JSON.stringify(draft) ||
      JSON.stringify(pricingFromOrder(selected)) !== JSON.stringify(pricingDraft)
    );
  }, [selected, pricedLines, pricingDraft]);

  const verificationTemplates = useMemo(
    () => templates.filter((tpl) => tpl.listKind !== "funcionamiento"),
    [templates]
  );
  const functionTemplates = useMemo(
    () => templates.filter((tpl) => tpl.listKind === "funcionamiento"),
    [templates]
  );

  function templatesForEquipment(name: string, brand: string, model: string) {
    const kind = inferEquipmentKind(name, brand, model);
    return {
      checklistTemplateId:
        preferChecklistTemplate(verificationTemplates, kind, name, brand, model)
          ?.id ?? null,
      functionTestTemplateId:
        preferChecklistTemplate(functionTemplates, kind, name, brand, model)
          ?.id ?? null,
    };
  }

  function patchEquipmentFields(
    patch: Partial<
      Pick<
        ServiceOrderInput,
        "equipmentName" | "equipmentBrand" | "equipmentModel"
      >
    >
  ) {
    setForm((f) => {
      const next = { ...f, ...patch };
      const tpl = templatesForEquipment(
        next.equipmentName ?? "",
        next.equipmentBrand ?? "",
        next.equipmentModel ?? ""
      );
      return {
        ...next,
        checklistTemplateId: tpl.checklistTemplateId,
        functionTestTemplateId: tpl.functionTestTemplateId,
      };
    });
  }

  useLayoutEffect(() => {
    if (!docsOpen) {
      setDocsMenuPos(null);
      return;
    }
    function updateDocsMenuPosition() {
      const button = docsButtonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      setDocsMenuPos({
        top: rect.bottom + 8,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
    updateDocsMenuPosition();
    window.addEventListener("resize", updateDocsMenuPosition);
    window.addEventListener("scroll", updateDocsMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateDocsMenuPosition);
      window.removeEventListener("scroll", updateDocsMenuPosition, true);
    };
  }, [docsOpen]);

  useEffect(() => {
    if (!docsOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        docsButtonRef.current?.contains(target) ||
        docsMenuRef.current?.contains(target)
      ) {
        return;
      }
      setDocsOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDocsOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [docsOpen]);

  function openReception(asQuote: boolean) {
    const defaults = templatesForEquipment("", "", "");
    setForm({
      ...emptyForm(),
      orderKind: asQuote ? "cotizacion" : "servicio",
      status: asQuote ? "cotizacion" : "recibido",
      checklistTemplateId: defaults.checklistTemplateId,
      functionTestTemplateId: defaults.functionTestTemplateId,
      createdBy: actor,
    });
    setShowReception(true);
    setSelectedId(null);
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!canCreate) return;
    if (!form.clientName?.trim() && !form.clientId) {
      setError("Selecciona o escribe un cliente.");
      return;
    }
    try {
      setError("");
      const created = await createServiceOrder({
        ...form,
        createdBy: actor,
        lines: [],
      });
      await reload();
      setShowReception(false);
      setSelectedId(created.id);
      setDetailTab("recepcion");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la orden.");
    }
  }

  async function saveReceptionFields() {
    if (!selected || !canEdit) return;
    try {
      const updated = await updateServiceOrder(selected.id, {
        ...formFromOrder(selected),
        ...form,
        createdBy: actor,
        lines: undefined,
      });
      await reload();
      setForm(formFromOrder(updated));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    }
  }

  function formFromOrder(order: ServiceOrder): ServiceOrderInput {
    return {
      orderKind: order.orderKind,
      status: order.status,
      priority: order.priority,
      serviceType: order.serviceType,
      clientId: order.clientId,
      clientName: order.clientName,
      contactName: order.contactName,
      contactPhone: order.contactPhone,
      contactEmail: order.contactEmail,
      equipmentId: order.equipmentId,
      equipmentName: order.equipmentName,
      equipmentBrand: order.equipmentBrand,
      equipmentModel: order.equipmentModel,
      equipmentSerial: order.equipmentSerial,
      equipmentLocation: order.equipmentLocation,
      contractId: order.contractId,
      contractNumber: order.contractNumber,
      deliveredBy: order.deliveredBy,
      technician: order.technician,
      advisor: order.advisor,
      checklistTemplateId: order.checklistTemplateId,
      functionTestTemplateId: order.functionTestTemplateId,
      receptionAt: order.receptionAt.slice(0, 10),
      promisedAt: order.promisedAt.slice(0, 10),
      nextServiceAt: (order.nextServiceAt ?? "").slice(0, 10),
      deliveredAt: order.deliveredAt.slice(0, 10),
      faultReported: order.faultReported,
      generalObservations: order.generalObservations,
      diagnosisNotes: order.diagnosisNotes,
      serviceNotes: order.serviceNotes,
      underWarranty: order.underWarranty,
      authorized: order.authorized,
      closed: order.closed,
    };
  }

  function openDetail(order: ServiceOrder) {
    setSelectedId(order.id);
    setShowReception(false);
    setForm(formFromOrder(order));
    setDetailTab("recepcion");
    setDocsOpen(false);
    setPreviewImageIndex(null);
  }

  useEffect(() => {
    if (!initialOrderId || openedFromQuery.current === initialOrderId) return;
    const order = orders.find((item) => item.id === initialOrderId);
    if (!order) return;
    openedFromQuery.current = initialOrderId;
    openDetail(order);
  }, [initialOrderId, orders]);

  async function onToggleLock() {
    if (!selected || !isAdvisor) return;
    const next = !selected.locked;
    if (
      next &&
      !window.confirm(
        "Al candar la orden ya no se podrá modificar. ¿Continuar?"
      )
    ) {
      return;
    }
    try {
      setError("");
      await setServiceOrderLock(selected.id, next, actor);
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar el candado."
      );
    }
  }

  async function changeStatus(status: ServiceOrderStatus) {
    if (!selected || !canEdit) return;
    try {
      await setServiceOrderStatus(selected.id, status, actor);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar estatus.");
    }
  }

  async function changeStatusFromTable(order: ServiceOrder, status: ServiceOrderStatus) {
    if (!canWrite || order.locked || status === order.status) return;
    if (
      status === "cancelado" &&
      !window.confirm(`¿Marcar la orden ${order.folio} como cancelada?`)
    ) {
      return;
    }
    setError("");
    setStatusSavingId(order.id);
    setOrders((rows) =>
      rows.map((row) =>
        row.id === order.id
          ? { ...row, status, updatedAt: new Date().toISOString() }
          : row
      )
    );
    try {
      await setServiceOrderStatus(order.id, status, actor);
      const fresh = await getServiceOrder(order.id);
      if (fresh) {
        setOrders((rows) => rows.map((row) => (row.id === fresh.id ? fresh : row)));
      }
    } catch (err) {
      setOrders((rows) => rows.map((row) => (row.id === order.id ? order : row)));
      setError(
        err instanceof Error
          ? err.message
          : `No se pudo cambiar el estatus de ${order.folio}.`
      );
    } finally {
      setStatusSavingId(null);
    }
  }

  async function sendQualitySurveyForOrder() {
    if (!selected || !canWriteQuality) return;
    setError("");
    try {
      const client = clients.find((row) => row.id === selected.clientId);
      const created = await createQualitySurveyFromOrder(
        {
          id: selected.id,
          folio: selected.folio,
          clientId: selected.clientId,
          clientName: selected.clientName || client?.name || "",
          contactName:
            selected.contactName || client?.contactName || "",
          contactPhone: selected.contactPhone || client?.phone || "",
        },
        session?.fullName || actor
      );
      const sent = await markSurveySent(created.id);
      setOrderSurveys((rows) => [
        sent,
        ...rows.filter((row) => row.id !== sent.id),
      ]);
      window.open(surveyWhatsAppHref(sent), "_blank");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo crear la encuesta de calidad."
      );
    }
  }

  async function saveLines() {
    if (!selected || !canEdit) return;
    try {
      await replaceServiceOrderLines(selected.id, pricedLines, pricingDraft);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar partidas.");
    }
  }

  async function requestWarehouse() {
    if (!selected || !canEdit) return;
    try {
      setError("");
      await replaceServiceOrderLines(selected.id, pricedLines, pricingDraft);
      await reload();
      const latest = (await getServiceOrders()).find((o) => o.id === selected.id);
      if (!latest) throw new Error("No se pudo recargar la orden.");

      const requestable = latest.lines.filter(
        (line) =>
          Boolean(line.productId) &&
          (line.lineStatus === "pendiente" || line.lineStatus === "solicitado") &&
          line.lineKind !== "mano_obra" &&
          line.lineKind !== "otro"
      );

      const alreadyOpen = new Set(
        (
          await getServiceOrderRequisitions({ serviceOrderId: latest.id })
        ).flatMap((req) =>
          req.status === "cancelada" || req.status === "surtida"
            ? []
            : req.lines.map((l) => l.serviceOrderLineId).filter(Boolean)
        )
      );

      const fresh = requestable.filter((line) => !alreadyOpen.has(line.id));
      if (!fresh.length) {
        setError(
          "No hay partidas nuevas del catálogo para solicitar. Agrega productos y guárdalos primero."
        );
        return;
      }

      const created = await createServiceOrderRequisition({
        serviceOrderId: latest.id,
        requestedBy: actor,
        notes: `Solicitud desde ${latest.folio}`,
        lines: fresh.map((line) => ({
          serviceOrderLineId: line.id,
          productId: line.productId!,
          description: line.description,
          quantity: line.quantity,
          unit: line.unit,
        })),
      });
      setOrderRequisitions(
        await getServiceOrderRequisitions({ serviceOrderId: latest.id })
      );
      await reload();
      setError("");
      window.alert(
        `Solicitud ${created.folio} enviada a almacén (${created.lines.length} línea(s)).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo solicitar a almacén."
      );
    }
  }

  async function onChecklistResult(
    itemId: string,
    result: ChecklistResult
  ) {
    if (!canEdit) return;
    try {
      await updateChecklistItem(itemId, result);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el punto.");
    }
  }

  async function onFunctionTestValue(
    itemId: string,
    measuredValue: string
  ) {
    if (!selected || !canEdit) return;
    const item = selected.checklist.find((c) => c.id === itemId);
    if (!item) return;
    try {
      await updateFunctionTestMeasurement(item, measuredValue);
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el valor."
      );
    }
  }

  async function onAddFunctionTestPoint() {
    if (!selected || !canEdit || !newTestLabel.trim()) return;
    try {
      const minValue = parseOptionalNumber(newTestMin);
      const maxValue = parseOptionalNumber(newTestMax);
      if (newTestMin.trim() && minValue == null) {
        setError("El mínimo del intervalo no es un número válido.");
        return;
      }
      if (newTestMax.trim() && maxValue == null) {
        setError("El máximo del intervalo no es un número válido.");
        return;
      }
      setError("");
      await addServiceOrderFunctionTest({
        orderId: selected.id,
        label: newTestLabel.trim(),
        unit: newTestUnit,
        minValue,
        maxValue,
        createdBy: actor,
      });
      setNewTestLabel("");
      setNewTestMin("");
      setNewTestMax("");
      setNewTestUnit("");
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo agregar el punto."
      );
    }
  }

  async function onApplyTemplate(templateId: string) {
    if (!selected || !canEdit) return;
    try {
      const tpl = templates.find((item) => item.id === templateId);
      await applyChecklistTemplate(selected.id, templateId, actor);
      if (tpl?.listKind === "funcionamiento") {
        setForm((f) => ({ ...f, functionTestTemplateId: templateId }));
      } else {
        setForm((f) => ({ ...f, checklistTemplateId: templateId }));
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo aplicar plantilla.");
    }
  }

  async function onUploadImage(file: File) {
    if (!selected || !canEdit) return;
    try {
      await uploadServiceOrderImage({
        orderId: selected.id,
        stage: imageStage,
        file,
        uploadedBy: actor,
      });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir la imagen.");
    }
  }

  async function onDeleteImage(imageId: string) {
    if (!selected || !canEdit) return;
    const image = selected.images.find((i) => i.id === imageId);
    if (!image) return;
    try {
      await deleteServiceOrderImage(image);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la imagen.");
    }
  }

  async function onAddLinkedEquipment() {
    if (!selected || !canEdit) return;
    const eq = equipment.find((e) => e.id === linkedEqId);
    if (!eq && !linkedEqId) {
      setError("Selecciona un equipo del cliente para ligarlo.");
      return;
    }
    try {
      setError("");
      await addLinkedEquipment({
        orderId: selected.id,
        equipmentId: eq?.id ?? null,
        equipmentName: eq?.name ?? "",
        equipmentBrand: eq?.brand ?? "",
        equipmentModel: eq?.model ?? "",
        equipmentSerial: eq?.serialNumber ?? "",
        equipmentLocation: eq?.location ?? "",
        relationLabel: linkedRelation,
        notes: linkedNotes,
        createdBy: actor,
      });
      setLinkedEqId("");
      setLinkedNotes("");
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo ligar el equipo."
      );
    }
  }

  async function onRemoveLinkedEquipment(linkId: string) {
    if (!canEdit) return;
    if (!confirm("¿Quitar este equipo ligado de la orden?")) return;
    try {
      setError("");
      await removeLinkedEquipment(linkId, actor);
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo quitar el equipo ligado."
      );
    }
  }

  async function onAddUsedInstrument() {
    if (!selected || !canEdit) return;
    const inst = instrumentsCatalog.find((i) => i.id === usedInstrumentId);
    if (!inst) {
      setError("Selecciona un simulador o analizador del catálogo.");
      return;
    }
    if (!inst.serialNumber.trim()) {
      setError(
        "El instrumento seleccionado no tiene número de serie. Complétalo en Biomédica → Simuladores y analizadores."
      );
      return;
    }
    try {
      setError("");
      await addServiceOrderInstrument({
        orderId: selected.id,
        instrumentId: inst.id,
        instrumentType: inst.instrumentType,
        instrumentName: inst.name,
        instrumentBrand: inst.brand,
        instrumentModel: inst.model,
        instrumentSerial: inst.serialNumber,
        usageNotes: usedInstrumentNotes,
        createdBy: actor,
      });
      setUsedInstrumentId("");
      setUsedInstrumentNotes("");
      await reload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo agregar el instrumento a la orden."
      );
    }
  }

  async function onRemoveUsedInstrument(linkId: string) {
    if (!canEdit) return;
    if (!confirm("¿Quitar este instrumento de la orden?")) return;
    try {
      setError("");
      await removeServiceOrderInstrument(linkId, actor);
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo quitar el instrumento."
      );
    }
  }

  async function onUploadSafetyPdf(file: File) {
    if (!selected || !canEdit) return;
    try {
      setError("");
      await uploadServiceOrderDocument({
        orderId: selected.id,
        file,
        docType: "seguridad_electrica",
        title: "Examen de seguridad eléctrica",
        uploadedBy: actor,
      });
      await reload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo subir el PDF de seguridad eléctrica."
      );
    }
  }

  async function onUploadSignedOrder(files: FileList | File[]) {
    if (!selected || !canEdit) return;
    const list = Array.from(files);
    if (!list.length) return;
    try {
      setError("");
      for (const file of list) {
        await uploadServiceOrderDocument({
          orderId: selected.id,
          file,
          docType: "orden_firmada",
          title: "Orden firmada y sellada (hospital)",
          uploadedBy: actor,
        });
      }
      await reload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo subir la documentación firmada."
      );
    }
  }

  async function onDeleteDocument(docId: string) {
    if (!selected || !canEdit) return;
    const doc = selected.documents.find((d) => d.id === docId);
    if (!doc) return;
    try {
      await deleteServiceOrderDocument(doc);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el PDF.");
    }
  }

  async function sendNote() {
    if (!selected || !canEdit || !note.trim()) return;
    try {
      await addServiceOrderNote(selected.id, note, actor, true);
      setNote("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la nota.");
    }
  }

  async function removeOrder(id: string) {
    if (!canDelete) return;
    const order = orders.find((item) => item.id === id);
    if (order?.locked) {
      setError("Esta orden está cerrado y ya no se puede modificar.");
      return;
    }
    const folio = order?.folio ? ` ${order.folio}` : "";
    if (!confirm(`¿Eliminar la orden de servicio${folio}? Esta acción no se puede deshacer.`)) {
      return;
    }
    try {
      await deleteServiceOrder(id);
      if (selectedId === id) setSelectedId(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar.");
    }
  }

  function pickClient(clientId: string) {
    const client = clients.find((c) => c.id === clientId);
    setForm((f) => ({
      ...f,
      clientId: clientId || null,
      clientName: client?.name ?? "",
      contactName: client?.contactName ?? f.contactName,
      contactPhone: client?.phone ?? f.contactPhone,
      contactEmail: client?.email ?? f.contactEmail,
      equipmentId: null,
      equipmentName: "",
      equipmentBrand: "",
      equipmentModel: "",
      equipmentSerial: "",
      equipmentLocation: "",
      contractId: null,
      contractNumber: "",
    }));
  }

  function applyContract(contractId: string) {
    const contract = contracts.find((item) => item.id === contractId);
    setForm((current) => ({
      ...current,
      contractId: contract?.id ?? null,
      contractNumber: contract?.contractNumber ?? "",
    }));
  }

  function pickEquipment(equipmentId: string) {
    const eq = equipment.find((e) => e.id === equipmentId);
    const contract = eq?.contractId
      ? contracts.find((item) => item.id === eq.contractId)
      : null;
    const name = eq?.name ?? "";
    const brand = eq?.brand ?? "";
    const model = eq?.model ?? "";
    const tpl = templatesForEquipment(name, brand, model);
    setForm((f) => ({
      ...f,
      equipmentId: equipmentId || null,
      equipmentName: name,
      equipmentBrand: brand,
      equipmentModel: model,
      equipmentSerial: eq?.serialNumber ?? "",
      equipmentLocation: eq?.location ?? "",
      contractId: contract?.id ?? null,
      contractNumber: contract?.contractNumber ?? "",
      checklistTemplateId: tpl.checklistTemplateId,
      functionTestTemplateId: tpl.functionTestTemplateId,
    }));
  }

  const productById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of products) map.set(item.id, item);
    return map;
  }, [products]);

  function addCatalogProduct(item: InventoryItem) {
    setDraftLines((rows) => {
      const existing = rows.find((row) => row.productId === item.id);
      if (existing) {
        return rows.map((row) =>
          row.key === existing.key
            ? { ...row, quantity: Number(row.quantity) + 1 }
            : row
        );
      }
      return [
        ...rows,
        {
          ...newDraftLine(serviceLineKindForCategory(item.category)),
          productId: item.id,
          description: item.name,
          unit: item.unit || "pza",
          unitPrice: Number(item.unitPrice) || 0,
        },
      ];
    });
  }

  function applyKitLines(lines: KitServiceLine[]) {
    setDraftLines((rows) => {
      const next = rows.map((row) => ({ ...row }));
      for (const line of lines) {
        const existing = next.find(
          (row) => row.productId && row.productId === line.productId
        );
        if (existing) {
          existing.quantity = Number(existing.quantity) + Number(line.quantity);
          if (line.notes && !existing.notes) existing.notes = line.notes;
        } else {
          next.push({
            key: crypto.randomUUID(),
            lineKind: line.lineKind,
            productId: line.productId,
            description: line.description,
            quantity: line.quantity,
            unit: line.unit,
            unitPrice: line.unitPrice,
            lineStatus: "pendiente",
            notes: line.notes,
          });
        }
      }
      return next;
    });
  }

  if (showReception) {
    return (
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        {!canCreate ? <ReadOnlyBanner visible /> : null}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#3B46A5]">
              Recepción de equipo médico
            </h2>
            <p className="text-sm text-muted-foreground">
              Alta rápida de orden o cotización de servicio.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => setShowReception(false)}>
            Regresar
          </Button>
        </div>
        {error ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <form onSubmit={onCreate} className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-muted-foreground"><Ui>Cliente</Ui></span>
            <div className="flex gap-2">
              <select
                className={fieldClass}
                value={form.clientId ?? ""}
                onChange={(e) => pickClient(e.target.value)}
              >
                <option value="">Seleccionar cliente…</option>
                {clients
                  .filter((c) => c.isActive)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
              <input
                className={fieldClass}
                placeholder="Nombre libre"
                value={form.clientName ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, clientName: e.target.value, clientId: null }))
                }
              />
            </div>
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-muted-foreground">Equipo médico</span>
            <select
              className={fieldClass}
              value={form.equipmentId ?? ""}
              onChange={(e) => pickEquipment(e.target.value)}
              disabled={!form.clientId}
            >
              <option value="">
                {form.clientId ? "Seleccionar equipo del cliente…" : "Primero elige cliente"}
              </option>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name} · {eq.brand} {eq.model} · {eq.serialNumber}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-muted-foreground">Contrato (opcional)</span>
            <select
              className={fieldClass}
              value={form.contractId ?? ""}
              onChange={(e) => applyContract(e.target.value)}
            >
              <option value="">Sin contrato</option>
              {contracts.map((contract) => (
                <option key={contract.id} value={contract.id}>
                  {contractLabel(contract)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Nombre del equipo</span>
            <input
              className={fieldClass}
              value={form.equipmentName ?? ""}
              onChange={(e) =>
                patchEquipmentFields({ equipmentName: e.target.value })
              }
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Marca / modelo</span>
            <div className="grid grid-cols-2 gap-2">
              <input
                className={fieldClass}
                placeholder="Marca"
                value={form.equipmentBrand ?? ""}
                onChange={(e) =>
                  patchEquipmentFields({ equipmentBrand: e.target.value })
                }
              />
              <input
                className={fieldClass}
                placeholder="Modelo"
                value={form.equipmentModel ?? ""}
                onChange={(e) =>
                  patchEquipmentFields({ equipmentModel: e.target.value })
                }
              />
            </div>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground"><Ui>Serie</Ui></span>
            <input
              className={fieldClass}
              value={form.equipmentSerial ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, equipmentSerial: e.target.value }))}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Persona que entrega</span>
            <input
              className={fieldClass}
              value={form.deliveredBy ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, deliveredBy: e.target.value }))}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Fecha recepción</span>
            <input
              type="date"
              className={fieldClass}
              value={form.receptionAt ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, receptionAt: e.target.value }))}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Próximo servicio</span>
            <input
              type="date"
              className={fieldClass}
              value={form.nextServiceAt ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, nextServiceAt: e.target.value }))}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Tipo de servicio</span>
            <select
              className={fieldClass}
              value={form.serviceType}
              onChange={(e) =>
                setForm((f) => ({ ...f, serviceType: e.target.value as ServiceType }))
              }
            >
              {SERVICE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">
              Checklist de verificación
            </span>
            <select
              className={fieldClass}
              value={form.checklistTemplateId ?? ""}
              onChange={(e) =>
                setForm((f) => ({ ...f, checklistTemplateId: e.target.value || null }))
              }
            >
              <option value="">Sin checklist de verificación</option>
              {verificationTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">
              Pruebas de funcionamiento
            </span>
            <select
              className={fieldClass}
              value={form.functionTestTemplateId ?? ""}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  functionTestTemplateId: e.target.value || null,
                }))
              }
            >
              <option value="">Sin pruebas de funcionamiento</option>
              {functionTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <StaffSelect
            label="Técnico"
            value={form.technician ?? ""}
            options={technicians}
            emptyLabel="Seleccionar técnico…"
            onChange={(value) => setForm((f) => ({ ...f, technician: value }))}
          />
          <StaffSelect
            label="Asesor de servicios"
            value={form.advisor ?? ""}
            options={advisors}
            emptyLabel="Seleccionar asesor…"
            onChange={(value) => setForm((f) => ({ ...f, advisor: value }))}
          />
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Prioridad</span>
            <select
              className={fieldClass}
              value={form.priority}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  priority: e.target.value as "normal" | "urgente",
                }))
              }
            >
              <option value="normal">Normal</option>
              <option value="urgente">Urgente</option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={Boolean(form.underWarranty)}
              onChange={(e) =>
                setForm((f) => ({ ...f, underWarranty: e.target.checked }))
              }
            />
            Cubierta por garantía
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-muted-foreground">
              Falla reportada por el cliente
            </span>
            <textarea
              className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              value={form.faultReported ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, faultReported: e.target.value }))}
            />
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setShowReception(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!canCreate}
              className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
            ><Ui>Guardar</Ui></Button>
          </div>
        </form>
      </section>
    );
  }

  if (selected) {
    const verificationItems = checklistItemsByKind(
      selected.checklist,
      "verificacion"
    );
    const functionItems = checklistItemsByKind(
      selected.checklist,
      "funcionamiento"
    );
    const equipmentKind = inferEquipmentKind(
      selected.equipmentName,
      selected.equipmentBrand,
      selected.equipmentModel
    );
    const suggestedVerification =
      preferChecklistTemplate(
        verificationTemplates,
        equipmentKind,
        selected.equipmentName,
        selected.equipmentBrand,
        selected.equipmentModel
      ) ?? null;
    const suggestedFunction =
      preferChecklistTemplate(
        functionTemplates,
        equipmentKind,
        selected.equipmentName,
        selected.equipmentBrand,
        selected.equipmentModel
      ) ?? null;
    const tabs: { id: DetailTab; label: string }[] = [
      { id: "recepcion", label: "Recepción" },
      { id: "diagnostico", label: `Diagnóstico (${verificationItems.length})` },
      {
        id: "pruebas",
        label: `Pruebas de funcionamiento (${functionItems.length})`,
      },
      { id: "servicios", label: `Servicios (${selected.lines.length})` },
      { id: "mensajes", label: `Mensajes (${selected.events.length})` },
      { id: "entrega", label: "Entrega" },
    ];

    const linkedIds = new Set(
      selected.linkedEquipment
        .map((l) => l.equipmentId)
        .filter((id): id is string => Boolean(id))
    );
    const linkableEquipment = equipment.filter(
      (eq) => eq.id !== selected.equipmentId && !linkedIds.has(eq.id)
    );
    const usedInstrumentIds = new Set(
      (selected.instruments ?? [])
        .map((i) => i.instrumentId)
        .filter((id): id is string => Boolean(id))
    );
    const availableInstruments = instrumentsCatalog.filter(
      (inst) => !usedInstrumentIds.has(inst.id)
    );

    return (
      <section className="w-full max-w-full min-w-0 space-y-4 overflow-x-hidden">
        {!canEdit ? (
          <ReadOnlyBanner
            visible
            message={
              selected.locked
                ? "Esta orden está cerrado por el asesor de servicios. Ya no se puede modificar."
                : undefined
            }
          />
        ) : null}
        {error ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex w-full max-w-full min-w-0 flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
          <div className="min-w-0 flex-1">
            <button
              type="button"
              className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
              onClick={() => setSelectedId(null)}
            >
              <ArrowLeft className="size-3.5" /> Lista de órdenes
            </button>
            <h2 className="break-words text-lg font-semibold [overflow-wrap:anywhere]">
              {form.clientName || selected.clientName || "Sin cliente"}
            </h2>
            <p className="break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {[selected.equipmentName, selected.equipmentBrand, selected.equipmentModel]
                .filter(Boolean)
                .join(" · ")}
              {selected.equipmentSerial ? ` · Serie ${selected.equipmentSerial}` : ""}
              {selected.contractNumber ? ` · Contrato ${selected.contractNumber}` : ""}
            </p>
            {selected.linkedEquipment.length > 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Ligados:{" "}
                {selected.linkedEquipment
                  .map(
                    (l) =>
                      `${l.relationLabel}${l.equipmentName ? ` (${l.equipmentName})` : ""}`
                  )
                  .join(" · ")}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div ref={docsButtonRef} className={cn(!canExport && "hidden")}>
              <Button
                type="button"
                variant="outline"
                aria-expanded={docsOpen}
                onClick={() => setDocsOpen((v) => !v)}
              >
                <FileDown className="size-4" /> Opciones PDF
                <ChevronDown className="size-3.5 opacity-70" />
              </Button>
              {docsOpen && canExport && docsMenuPos && typeof document !== "undefined"
                ? createPortal(
                    <div
                      ref={docsMenuRef}
                      className="fixed z-[120] w-72 rounded-xl border border-border bg-card p-2 shadow-lg"
                      style={{
                        top: docsMenuPos.top,
                        right: docsMenuPos.right,
                      }}
                    >
                      <button
                        type="button"
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                        onClick={() => {
                          downloadServiceQuotePdf(selected);
                          setDocsOpen(false);
                        }}
                      >
                        Cotización para cliente
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                        onClick={() => {
                          downloadServiceWorkOrderPdf(selected);
                          setDocsOpen(false);
                        }}
                      >
                        Orden de trabajo / calidad
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                        onClick={() => {
                          void downloadServiceHospitalPdf(selected);
                          setDocsOpen(false);
                        }}
                      >
                        <span className="block">Orden de servicio</span>
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          Para el hospital · firmas en blanco
                        </span>
                      </button>
                      <button
                        type="button"
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                        onClick={() => {
                          downloadServiceDeliveryPdf(selected);
                          setDocsOpen(false);
                        }}
                      >
                        Acta de entrega
                      </button>
                    </div>,
                    document.body
                  )
                : null}
            </div>
            {canEdit ? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive"
                onClick={() => void removeOrder(selected.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid w-full max-w-full min-w-0 gap-4 overflow-x-hidden lg:grid-cols-[1fr_280px]">
          <div className="w-full max-w-full min-w-0 space-y-4 overflow-x-hidden rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
            <div className="flex flex-wrap gap-1 border-b border-border pb-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm transition-colors",
                    detailTab === tab.id
                      ? "bg-[linear-gradient(135deg,rgba(0,191,255,0.18),rgba(59,70,165,0.22))] font-medium"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {detailTab === "recepcion" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground"><Ui>Cliente</Ui></span>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      className={fieldClass}
                      value={form.clientId ?? ""}
                      disabled={!canEdit}
                      onChange={(e) => pickClient(e.target.value)}
                    >
                      <option value="">Seleccionar cliente…</option>
                      {clients
                        .filter((c) => c.isActive || c.id === form.clientId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {!c.isActive ? " (inactivo)" : ""}
                          </option>
                        ))}
                    </select>
                    <input
                      className={fieldClass}
                      placeholder="Nombre libre"
                      value={form.clientName ?? ""}
                      disabled={!canEdit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          clientName: e.target.value,
                          clientId: null,
                        }))
                      }
                    />
                  </div>
                  {(form.clientId ?? null) !== (selected.clientId ?? null) ||
                  (form.clientName ?? "") !== (selected.clientName ?? "") ? (
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      Al guardar se actualiza el cliente de la orden
                      {selected.linkedEquipment.length
                        ? " y se quitan los equipos ligados del cliente anterior"
                        : ""}
                      .
                    </span>
                  ) : null}
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Contacto</span>
                  <input
                    className={fieldClass}
                    value={form.contactName ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, contactName: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Teléfono</span>
                  <input
                    className={fieldClass}
                    value={form.contactPhone ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, contactPhone: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground">Correo</span>
                  <input
                    className={fieldClass}
                    type="email"
                    value={form.contactEmail ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, contactEmail: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground">Equipo médico</span>
                  <select
                    className={fieldClass}
                    value={form.equipmentId ?? ""}
                    disabled={!canEdit || !form.clientId}
                    onChange={(e) => pickEquipment(e.target.value)}
                  >
                    <option value="">
                      {form.clientId
                        ? "Seleccionar equipo del cliente…"
                        : "Primero elige cliente"}
                    </option>
                    {equipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name} · {eq.brand} {eq.model} · {eq.serialNumber}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground">Falla reportada</span>
                  <textarea
                    className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={form.faultReported ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, faultReported: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground">
                    Observaciones generales
                  </span>
                  <textarea
                    className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={form.generalObservations ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, generalObservations: e.target.value }))
                    }
                  />
                </label>
                <StaffSelect
                  label="Técnico"
                  value={form.technician ?? ""}
                  options={technicians}
                  disabled={!canEdit}
                  emptyLabel="Seleccionar técnico…"
                  onChange={(value) =>
                    setForm((f) => ({ ...f, technician: value }))
                  }
                />
                <StaffSelect
                  label="Asesor de servicios"
                  value={form.advisor ?? ""}
                  options={advisors}
                  disabled={!canEdit}
                  emptyLabel="Seleccionar asesor…"
                  onChange={(value) =>
                    setForm((f) => ({ ...f, advisor: value }))
                  }
                />
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Entrega aproximada</span>
                  <input
                    type="date"
                    className={fieldClass}
                    value={form.promisedAt ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, promisedAt: e.target.value }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">
                    Fecha de próximo servicio
                  </span>
                  <input
                    type="date"
                    className={fieldClass}
                    value={form.nextServiceAt ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, nextServiceAt: e.target.value }))
                    }
                  />
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    Se agenda sola en el calendario de servicio.
                  </span>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground"><Ui>Tipo</Ui></span>
                  <select
                    className={fieldClass}
                    value={form.serviceType}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        serviceType: e.target.value as ServiceType,
                      }))
                    }
                  >
                    {SERVICE_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-muted-foreground">Contrato (opcional)</span>
                  <select
                    className={fieldClass}
                    value={form.contractId ?? ""}
                    disabled={!canEdit}
                    onChange={(e) => applyContract(e.target.value)}
                  >
                    <option value="">Sin contrato</option>
                    {contracts.map((contract) => (
                      <option key={contract.id} value={contract.id}>
                        {contractLabel(contract)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm">
                  <input
                    type="checkbox"
                    checked={Boolean(form.underWarranty)}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, underWarranty: e.target.checked }))
                    }
                  />
                  Cubierta por garantía
                </label>

                <div className="sm:col-span-2 space-y-3 rounded-xl border border-border bg-muted/20 p-3">
                  <div>
                    <h3 className="text-sm font-medium"><Ui>Equipos ligados</Ui></h3>
                    <p className="text-xs text-muted-foreground">
                      Monitores, ventiladores u otros equipos asociados al principal
                      (por ejemplo monitor ↔ máquina de anestesia).
                    </p>
                  </div>

                  {selected.linkedEquipment.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Ningún equipo ligado aún.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.linkedEquipment.map((link) => (
                        <li
                          key={link.id}
                          className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium">
                              {link.relationLabel}
                              {link.equipmentName ? ` · ${link.equipmentName}` : ""}
                            </p>
                            <p className="text-muted-foreground">
                              {[link.equipmentBrand, link.equipmentModel]
                                .filter(Boolean)
                                .join(" ")}
                              {link.equipmentSerial
                                ? ` · Serie ${link.equipmentSerial}`
                                : ""}
                              {link.equipmentLocation
                                ? ` · ${link.equipmentLocation}`
                                : ""}
                            </p>
                            {link.notes ? (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {link.notes}
                              </p>
                            ) : null}
                          </div>
                          {canEdit ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-destructive hover:underline"
                              onClick={() => void onRemoveLinkedEquipment(link.id)}
                            >
                              <Trash2 className="size-3.5" /> Quitar
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canEdit ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block text-sm sm:col-span-2">
                        <span className="mb-1 block text-muted-foreground">
                          Equipo del cliente
                        </span>
                        <select
                          className={fieldClass}
                          value={linkedEqId}
                          onChange={(e) => setLinkedEqId(e.target.value)}
                          disabled={!form.clientId || linkableEquipment.length === 0}
                        >
                          <option value="">
                            {!form.clientId
                              ? "La orden necesita un cliente con equipos"
                              : linkableEquipment.length === 0
                                ? "No hay más equipos disponibles"
                                : "Seleccionar equipo a ligar…"}
                          </option>
                          {linkableEquipment.map((eq) => (
                            <option key={eq.id} value={eq.id}>
                              {eq.name} · {eq.brand} {eq.model} · {eq.serialNumber}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-muted-foreground">
                          Relación
                        </span>
                        <select
                          className={fieldClass}
                          value={linkedRelation}
                          onChange={(e) => setLinkedRelation(e.target.value)}
                        >
                          {LINKED_EQUIPMENT_RELATIONS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-muted-foreground">
                          Notas (opcional)
                        </span>
                        <input
                          className={fieldClass}
                          value={linkedNotes}
                          onChange={(e) => setLinkedNotes(e.target.value)}
                          placeholder="Ej. cable ECG incluido"
                        />
                      </label>
                      <div className="sm:col-span-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!linkedEqId}
                          onClick={() => void onAddLinkedEquipment()}
                        >
                          <Plus className="size-4" /> Agregar equipo ligado
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-medium"><Ui>Imágenes del equipo</Ui></h3>
                      <p className="text-xs text-muted-foreground">
                        Haz clic en una foto para verla en grande.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                        value={imageStage}
                        disabled={!canEdit}
                        onChange={(e) => setImageStage(e.target.value as ImageStage)}
                      >
                        {IMAGE_STAGES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void onUploadImage(file);
                          e.target.value = "";
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={!canEdit}
                        onClick={() => fileRef.current?.click()}
                      >
                        <Camera className="size-4" /> Subir imagen
                      </Button>
                      <CameraButton
                        multiple
                        variant="default"
                        disabled={!canEdit}
                        title="Fotos de la orden de servicio"
                        onCapture={(files) =>
                          void (async () => {
                            for (const file of files) await onUploadImage(file);
                          })()
                        }
                      />
                    </div>
                  </div>
                  {selected.images.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Sin imágenes aún.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                      {selected.images.map((img, index) => (
                        <div
                          key={img.id}
                          className="overflow-hidden rounded-xl border border-border"
                        >
                          <button
                            type="button"
                            className="block w-full"
                            onClick={() => setPreviewImageIndex(index)}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.fileUrl}
                              alt={img.caption || img.stage}
                              className="aspect-square w-full object-cover transition hover:opacity-90"
                            />
                          </button>
                          <div className="flex items-center justify-between gap-1 px-2 py-1 text-xs">
                            <span className="truncate text-muted-foreground">
                              {IMAGE_STAGES.find((s) => s.id === img.stage)?.label}
                            </span>
                            {canEdit ? (
                              <button
                                type="button"
                                className="text-destructive"
                                onClick={() => void onDeleteImage(img.id)}
                              >
                                ×
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {canEdit ? (
                  <div className="sm:col-span-2">
                    <Button
                      type="button"
                      onClick={() => void saveReceptionFields()}
                      className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
                    >
                      Guardar recepción
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {detailTab === "diagnostico" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="block min-w-[220px] flex-1 text-sm">
                    <span className="mb-1 block text-muted-foreground">
                      Plantilla de checklist de verificación
                    </span>
                    <select
                      className={fieldClass}
                      value={
                        form.checklistTemplateId ??
                        suggestedVerification?.id ??
                        ""
                      }
                      disabled={!canEdit}
                      onChange={(e) => {
                        const id = e.target.value;
                        setForm((f) => ({ ...f, checklistTemplateId: id || null }));
                        if (id) void onApplyTemplate(id);
                      }}
                    >
                      <option value="">Seleccionar…</option>
                      {verificationTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.points?.length ? ` (${t.points.length})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">Notas de diagnóstico</span>
                  <textarea
                    className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={form.diagnosisNotes ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, diagnosisNotes: e.target.value }))
                    }
                    onBlur={() => {
                      if (canEdit) void saveReceptionFields();
                    }}
                  />
                </label>
                {verificationItems.length === 0 ? (
                  <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/20">
                    <p className="text-sm text-amber-950 dark:text-amber-100">
                      Esta orden aún no tiene puntos de verificación. Aplica la
                      plantilla del equipo para cargar el checklist completo.
                    </p>
                    {canEdit && suggestedVerification ? (
                      <Button
                        type="button"
                        className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
                        onClick={() =>
                          void onApplyTemplate(suggestedVerification.id)
                        }
                      >
                        <ClipboardCheck className="size-4" />
                        Aplicar {suggestedVerification.name}
                        {suggestedVerification.points?.length
                          ? ` (${suggestedVerification.points.length} puntos)`
                          : ""}
                      </Button>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Elige una plantilla arriba para revisar el estado físico
                        del equipo.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {verificationItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-border bg-background p-3"
                      >
                        <p className="mb-2 text-sm font-medium">{item.label}</p>
                        <div className="flex flex-wrap gap-1">
                          {CHECKLIST_RESULTS.filter((r) => r.id !== "pendiente").map(
                            (r) => (
                              <button
                                key={r.id}
                                type="button"
                                disabled={!canEdit}
                                onClick={() => void onChecklistResult(item.id, r.id)}
                                className={cn(
                                  "rounded-md px-2 py-1 text-xs",
                                  item.result === r.id
                                    ? r.id === "bien"
                                      ? "bg-emerald-600 text-white"
                                      : r.id === "danado"
                                        ? "bg-rose-600 text-white"
                                        : "bg-slate-600 text-white"
                                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                                )}
                              >
                                {r.label}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
                  <div>
                    <h3 className="text-sm font-medium">
                      Simuladores y analizadores usados
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Registra los equipos de prueba utilizados en este servicio
                      (nombre, marca, modelo y número de serie).
                    </p>
                  </div>

                  {(selected.instruments ?? []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Ningún instrumento registrado en esta orden.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {(selected.instruments ?? []).map((inst) => (
                        <li
                          key={inst.id}
                          className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium">
                              {biomedicalInstrumentTypeLabel(inst.instrumentType)}
                              {" · "}
                              {inst.instrumentName || "Sin nombre"}
                            </p>
                            <p className="text-muted-foreground">
                              {[inst.instrumentBrand, inst.instrumentModel]
                                .filter(Boolean)
                                .join(" ")}
                              {inst.instrumentSerial
                                ? ` · Serie ${inst.instrumentSerial}`
                                : " · Sin serie"}
                            </p>
                            {inst.usageNotes ? (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {inst.usageNotes}
                              </p>
                            ) : null}
                          </div>
                          {canEdit ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-destructive hover:underline"
                              onClick={() => void onRemoveUsedInstrument(inst.id)}
                            >
                              <Trash2 className="size-3.5" /> Quitar
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canEdit ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block text-sm sm:col-span-2">
                        <span className="mb-1 block text-muted-foreground">
                          Instrumento del catálogo
                        </span>
                        <select
                          className={fieldClass}
                          value={usedInstrumentId}
                          onChange={(e) => setUsedInstrumentId(e.target.value)}
                          disabled={availableInstruments.length === 0}
                        >
                          <option value="">
                            {availableInstruments.length === 0
                              ? "Sin equipos disponibles (alta en Biomédica → Simuladores)"
                              : "Seleccionar simulador / analizador…"}
                          </option>
                          {availableInstruments.map((inst) => (
                            <option key={inst.id} value={inst.id}>
                              {biomedicalInstrumentTypeLabel(inst.instrumentType)} ·{" "}
                              {inst.name}
                              {inst.brand || inst.model
                                ? ` · ${[inst.brand, inst.model].filter(Boolean).join(" ")}`
                                : ""}
                              {inst.serialNumber
                                ? ` · Serie ${inst.serialNumber}`
                                : " · Sin serie"}
                            </option>
                          ))}
                        </select>
                      </label>
                      {usedInstrumentId ? (
                        <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground sm:col-span-2">
                          {(() => {
                            const inst = instrumentsCatalog.find(
                              (i) => i.id === usedInstrumentId
                            );
                            if (!inst) return null;
                            return (
                              <>
                                <p>
                                  <span className="font-medium text-foreground">
                                    Datos del equipo:
                                  </span>{" "}
                                  {inst.name}
                                </p>
                                <p>
                                  Marca/modelo:{" "}
                                  {[inst.brand, inst.model]
                                    .filter(Boolean)
                                    .join(" ") || "—"}
                                </p>
                                <p>Número de serie: {inst.serialNumber || "—"}</p>
                                <p>
                                  Certificado:{" "}
                                  {inst.certificateNumber ||
                                    (inst.certificateUrl ? "PDF anexado" : "—")}
                                  {inst.certificateExpiresAt
                                    ? ` · vig. ${inst.certificateExpiresAt}`
                                    : ""}
                                </p>
                              </>
                            );
                          })()}
                        </div>
                      ) : null}
                      <label className="block text-sm sm:col-span-2">
                        <span className="mb-1 block text-muted-foreground">
                          Notas de uso (opcional)
                        </span>
                        <input
                          className={fieldClass}
                          value={usedInstrumentNotes}
                          onChange={(e) =>
                            setUsedInstrumentNotes(e.target.value)
                          }
                          placeholder="Ej. Prueba de seguridad eléctrica, canal 1"
                        />
                      </label>
                      <div className="sm:col-span-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!usedInstrumentId}
                          onClick={() => void onAddUsedInstrument()}
                        >
                          <Plus className="size-4" /> Agregar instrumento usado
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {detailTab === "pruebas" ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-900 dark:bg-teal-950/20">
                  <div className="mb-1 flex items-center gap-2">
                    <Activity className="size-4 text-teal-700" />
                    <h3 className="font-medium text-teal-900 dark:text-teal-100">
                      Pruebas de funcionamiento
                    </h3>
                  </div>
                  <p className="text-sm text-teal-800/80 dark:text-teal-200/80">
                    Confirma que el equipo opera correctamente al terminar el
                    servicio. Es independiente del checklist de verificación física.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="block min-w-[220px] flex-1 text-sm">
                    <span className="mb-1 block text-muted-foreground">
                      Plantilla de pruebas de funcionamiento
                    </span>
                    <select
                      className={fieldClass}
                      value={
                        form.functionTestTemplateId ?? suggestedFunction?.id ?? ""
                      }
                      disabled={!canEdit}
                      onChange={(e) => {
                        const id = e.target.value;
                        setForm((f) => ({
                          ...f,
                          functionTestTemplateId: id || null,
                        }));
                        if (id) void onApplyTemplate(id);
                      }}
                    >
                      <option value="">Seleccionar…</option>
                      {functionTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.points?.length ? ` (${t.points.length})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {functionItems.length === 0 ? (
                  <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900 dark:bg-teal-950/20">
                    <p className="text-sm text-teal-950 dark:text-teal-100">
                      No hay pruebas cargadas. Aplica la plantilla sugerida para
                      este equipo.
                    </p>
                    {canEdit && suggestedFunction ? (
                      <Button
                        type="button"
                        className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
                        onClick={() => void onApplyTemplate(suggestedFunction.id)}
                      >
                        <Activity className="size-4" />
                        Aplicar {suggestedFunction.name}
                        {suggestedFunction.points?.length
                          ? ` (${suggestedFunction.points.length} puntos)`
                          : ""}
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {functionItems.map((item) => {
                      const interval = formatValidInterval(
                        item.minValue,
                        item.maxValue,
                        item.unit
                      );
                      const ranged = hasValidInterval(item.minValue, item.maxValue);
                      return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-teal-200 bg-background p-3 dark:border-teal-900"
                      >
                        <p className="mb-1 text-sm font-medium">{item.label}</p>
                        <p className="mb-2 text-xs text-teal-700 dark:text-teal-300">
                          {ranged
                            ? `Intervalo válido: ${interval}`
                            : "Sin intervalo numérico (pasa / no pasa)"}
                        </p>
                        <label className="mb-2 block text-xs">
                          <span className="mb-1 block text-muted-foreground">
                            Valor obtenido
                            {item.unit ? ` (${item.unit})` : ""}
                          </span>
                          <input
                            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                            defaultValue={item.measuredValue}
                            disabled={!canEdit}
                            inputMode="decimal"
                            placeholder={
                              ranged ? "Escribe la medición" : "Valor u observación"
                            }
                            key={`${item.id}-${item.measuredValue}`}
                            onBlur={(e) => {
                              const next = e.target.value.trim();
                              if (next === item.measuredValue) return;
                              void onFunctionTestValue(item.id, next);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                          />
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {FUNCTION_TEST_RESULTS.filter(
                            (r) => r.id !== "pendiente"
                          ).map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => void onChecklistResult(item.id, r.id)}
                              className={cn(
                                "rounded-md px-2 py-1 text-xs",
                                item.result === r.id
                                  ? r.id === "pasa"
                                    ? "bg-emerald-600 text-white"
                                    : r.id === "no_pasa"
                                      ? "bg-rose-600 text-white"
                                      : "bg-slate-600 text-white"
                                  : "bg-muted text-muted-foreground hover:bg-muted/80"
                              )}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}

                {canEdit ? (
                  <div className="space-y-2 rounded-xl border border-dashed border-teal-300 bg-teal-50/40 p-3 dark:border-teal-800 dark:bg-teal-950/10">
                    <h4 className="text-sm font-medium"><Ui>Agregar punto a revisar</Ui></h4>
                    <p className="text-xs text-muted-foreground">
                      Define el parámetro y el intervalo válido. En la orden se
                      captura el valor obtenido.
                    </p>
                    <input
                      className={fieldClass}
                      placeholder="Nombre del punto (ej. SpO2)"
                      value={newTestLabel}
                      onChange={(e) => setNewTestLabel(e.target.value)}
                    />
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        className={fieldClass}
                        inputMode="decimal"
                        placeholder="Mínimo"
                        value={newTestMin}
                        onChange={(e) => setNewTestMin(e.target.value)}
                      />
                      <input
                        className={fieldClass}
                        inputMode="decimal"
                        placeholder="Máximo"
                        value={newTestMax}
                        onChange={(e) => setNewTestMax(e.target.value)}
                      />
                      <input
                        className={fieldClass}
                        placeholder="Unidad (mmHg, %, …)"
                        value={newTestUnit}
                        onChange={(e) => setNewTestUnit(e.target.value)}
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!newTestLabel.trim()}
                      onClick={() => void onAddFunctionTestPoint()}
                    >
                      <Plus className="size-4" /> Agregar punto
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {detailTab === "servicios" ? (
              <div className="space-y-3">
                <ApplySupplyKitBar
                  kits={kits}
                  canEdit={canEdit}
                  serviceType={selected.serviceType}
                  equipmentName={selected.equipmentName}
                  equipmentBrand={selected.equipmentBrand}
                  equipmentModel={selected.equipmentModel}
                  currentLines={draftLines}
                  actor={actor}
                  onApply={(lines) => applyKitLines(lines)}
                  onKitCreated={(kit) =>
                    setKits((rows) =>
                      [kit, ...rows.filter((item) => item.id !== kit.id)].sort(
                        (a, b) => a.name.localeCompare(b.name, "es")
                      )
                    )
                  }
                />
                {canEdit ? (
                  <ServiceCatalogPicker
                    products={products}
                    stockByProduct={stockByProduct}
                    onAdd={addCatalogProduct}
                  />
                ) : null}
                {/* Mobile: fichas compactas */}
                <div className="grid w-full max-w-full min-w-0 gap-2 overflow-x-hidden md:hidden">
                  {draftLines.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border px-3 py-8 text-center text-sm text-muted-foreground">
                      Busca un código o descripción para agregar material a la orden.
                    </p>
                  ) : (
                    draftLines.map((line) => {
                      const product = line.productId
                        ? productById.get(line.productId)
                        : undefined;
                      const partRef = (product?.partNumber || "").trim();
                      return (
                        <article
                          key={line.key}
                          className="w-full max-w-full min-w-0 overflow-hidden rounded-lg border border-border/80 bg-background/60 p-2.5"
                        >
                          <div className="flex min-w-0 items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 overflow-hidden">
                              {partRef ? (
                                <span className="mb-1 inline-flex max-w-full items-center rounded-md bg-[#00BFFF]/12 px-2 py-0.5 font-mono text-xs font-bold tracking-tight text-foreground ring-1 ring-[#00BFFF]/25">
                                  {partRef}
                                </span>
                              ) : null}
                              {product || line.productId ? (
                                <>
                                  <p className="break-words text-sm font-medium [overflow-wrap:anywhere]">
                                    {product?.name || line.description}
                                  </p>
                                  <p className="mt-0.5 break-words font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                                    {product?.sku || "Catálogo"}
                                    {product?.brand ? ` · ${product.brand}` : ""}
                                    {` · ${catalogModelLabel(product?.model)}`}
                                  </p>
                                </>
                              ) : (
                                <div className="space-y-1.5">
                                  {line.lineKind === "mano_obra" ||
                                  line.lineKind === "otro" ? (
                                    <select
                                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-[11px]"
                                      value={line.lineKind}
                                      disabled={!canEdit}
                                      onChange={(e) =>
                                        setDraftLines((rows) =>
                                          rows.map((r) =>
                                            r.key === line.key
                                              ? {
                                                  ...r,
                                                  lineKind: e.target
                                                    .value as ServiceLineKind,
                                                }
                                              : r
                                          )
                                        )
                                      }
                                    >
                                      <option value="mano_obra">Mano de obra</option>
                                      <option value="otro">Línea libre</option>
                                    </select>
                                  ) : (
                                    <p className="text-[11px] text-muted-foreground">
                                      {serviceLineKindLabel(line.lineKind)}
                                    </p>
                                  )}
                                  <input
                                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                                    placeholder="Descripción"
                                    value={line.description}
                                    disabled={!canEdit}
                                    onChange={(e) =>
                                      setDraftLines((rows) =>
                                        rows.map((r) =>
                                          r.key === line.key
                                            ? { ...r, description: e.target.value }
                                            : r
                                        )
                                      )
                                    }
                                  />
                                </div>
                              )}
                            </div>
                            {canEdit ? (
                              <button
                                type="button"
                                className="shrink-0 text-destructive"
                                onClick={() =>
                                  setDraftLines((rows) =>
                                    rows.filter((r) => r.key !== line.key)
                                  )
                                }
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            ) : null}
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <div className="min-w-0">
                              <p className="mb-0.5 text-[11px] text-muted-foreground">
                                Existencia
                              </p>
                              <ServiceLineStockCell
                                item={product}
                                stock={
                                  line.productId
                                    ? stockByProduct?.get(line.productId)
                                    : undefined
                                }
                                requested={Number(line.quantity) || 0}
                              />
                            </div>
                            <label className="min-w-0 text-[11px] text-muted-foreground">
                              Cant
                              <input
                                type="number"
                                min={0.01}
                                step="any"
                                className="mt-0.5 h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                value={line.quantity}
                                disabled={!canEdit}
                                onChange={(e) =>
                                  setDraftLines((rows) =>
                                    rows.map((r) =>
                                      r.key === line.key
                                        ? { ...r, quantity: Number(e.target.value) }
                                        : r
                                    )
                                  )
                                }
                              />
                            </label>
                            {canViewPrices ? (
                              <>
                                <label className="min-w-0 text-[11px] text-muted-foreground">
                                  P. unit.
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    className="mt-0.5 h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                    value={line.unitPrice}
                                    disabled={!canEdit}
                                    onChange={(e) =>
                                      setDraftLines((rows) =>
                                        rows.map((r) =>
                                          r.key === line.key
                                            ? {
                                                ...r,
                                                unitPrice: Number(e.target.value),
                                              }
                                            : r
                                        )
                                      )
                                    }
                                  />
                                </label>
                                <label className="min-w-0 text-[11px] text-muted-foreground">
                                  Desc. %
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="any"
                                    className="mt-0.5 h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                    value={line.discountPercent ?? 0}
                                    disabled={!canEdit}
                                    onChange={(e) =>
                                      setDraftLines((rows) =>
                                        rows.map((r) =>
                                          r.key === line.key
                                            ? {
                                                ...r,
                                                discountPercent: clampPercent(
                                                  e.target.value
                                                ),
                                              }
                                            : r
                                        )
                                      )
                                    }
                                  />
                                </label>
                              </>
                            ) : null}
                            <label className="min-w-0 text-[11px] text-muted-foreground">
                              Estatus
                              <select
                                className="mt-0.5 h-9 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                value={line.lineStatus}
                                disabled={!canEdit}
                                onChange={(e) =>
                                  setDraftLines((rows) =>
                                    rows.map((r) =>
                                      r.key === line.key
                                        ? {
                                            ...r,
                                            lineStatus: e.target
                                              .value as ServiceOrderLineInput["lineStatus"],
                                          }
                                        : r
                                    )
                                  )
                                }
                              >
                                {SERVICE_LINE_STATUSES.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {canViewPrices ? (
                              <div className="min-w-0">
                                <p className="mb-0.5 text-[11px] text-muted-foreground">
                                  Importe
                                </p>
                                <p className="text-xs font-medium">
                                  {money(lineAmount(line))}
                                </p>
                              </div>
                            ) : null}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>

                {/* Desktop: tabla ordenable como entradas */}
                <DesktopTable className="rounded-xl border border-border">
                  <SortableTable className="w-full min-w-[40rem] border-collapse text-sm">
                    <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Referencia</th>
                        <th className="px-3 py-2 font-medium">Producto</th>
                        <th className="px-3 py-2 font-medium">Existencia</th>
                        <th className="px-3 py-2 font-medium">Cant</th>
                        {canViewPrices ? (
                          <>
                            <th className="px-3 py-2 font-medium">P. unit.</th>
                            <th
                              className="px-3 py-2 font-medium"
                              title="Descuento de la partida"
                            >
                              Desc. %
                            </th>
                          </>
                        ) : null}
                        <th className="px-3 py-2 font-medium">Estatus</th>
                        {canViewPrices ? (
                          <th className="px-3 py-2 font-medium">Importe</th>
                        ) : null}
                        <th className="px-2 py-2 font-medium" data-sort="off">
                          <span className="sr-only">Quitar</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {draftLines.length === 0 ? (
                        <tr>
                          <td
                            colSpan={canViewPrices ? 9 : 6}
                            className="px-3 py-8 text-center text-sm text-muted-foreground"
                          >
                            Busca un código o descripción para agregar material a la orden.
                          </td>
                        </tr>
                      ) : (
                        draftLines.map((line) => {
                          const product = line.productId
                            ? productById.get(line.productId)
                            : undefined;
                          const partRef = (product?.partNumber || "").trim();
                          return (
                            <tr
                              key={line.key}
                              className="border-t border-border align-top"
                            >
                              <td
                                className="max-w-[9rem] px-3 py-2 align-middle"
                                data-sort={partRef || product?.sku || line.description}
                              >
                                <span className="inline-flex max-w-full items-center rounded-md bg-[#00BFFF]/12 px-2 py-1 font-mono text-sm font-bold tracking-tight text-foreground ring-1 ring-[#00BFFF]/25">
                                  {partRef || "Sin ref."}
                                </span>
                                {product?.model?.trim() ? (
                                  <span className="mt-1 block text-[11px] text-muted-foreground">
                                    {catalogModelLabel(product.model)}
                                  </span>
                                ) : null}
                              </td>
                              <td
                                className="max-w-[12rem] px-2 py-2"
                                data-sort={`${product?.name || line.description} ${product?.sku || ""}`}
                              >
                                <div className="min-w-0 space-y-1">
                                  {product || line.productId ? (
                                    <>
                                      <p className="font-medium">
                                        {product?.name || line.description}
                                      </p>
                                      <p className="font-mono text-[11px] text-muted-foreground">
                                        {product?.sku || "Catálogo"}
                                        {product?.brand ? ` · ${product.brand}` : ""}
                                        {partRef ? ` · ref. ${partRef}` : ""}
                                      </p>
                                    </>
                                  ) : (
                                    <>
                                      {line.lineKind === "mano_obra" ||
                                      line.lineKind === "otro" ? (
                                        <select
                                          className="h-8 rounded-md border border-input bg-background px-2 text-[11px]"
                                          value={line.lineKind}
                                          disabled={!canEdit}
                                          onChange={(e) =>
                                            setDraftLines((rows) =>
                                              rows.map((r) =>
                                                r.key === line.key
                                                  ? {
                                                      ...r,
                                                      lineKind: e.target
                                                        .value as ServiceLineKind,
                                                    }
                                                  : r
                                              )
                                            )
                                          }
                                        >
                                          <option value="mano_obra">Mano de obra</option>
                                          <option value="otro">Línea libre</option>
                                        </select>
                                      ) : (
                                        <p className="text-[11px] text-muted-foreground">
                                          {serviceLineKindLabel(line.lineKind)}
                                        </p>
                                      )}
                                      <input
                                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                                        placeholder="Descripción"
                                        value={line.description}
                                        disabled={!canEdit}
                                        onChange={(e) =>
                                          setDraftLines((rows) =>
                                            rows.map((r) =>
                                              r.key === line.key
                                                ? {
                                                    ...r,
                                                    description: e.target.value,
                                                  }
                                                : r
                                            )
                                          )
                                        }
                                      />
                                    </>
                                  )}
                                </div>
                              </td>
                              <td
                                className="px-2 py-2"
                                data-sort={product?.quantity ?? -1}
                              >
                                <ServiceLineStockCell
                                  item={product}
                                  stock={
                                    line.productId
                                      ? stockByProduct?.get(line.productId)
                                      : undefined
                                  }
                                  requested={Number(line.quantity) || 0}
                                />
                              </td>
                              <td
                                className="px-2 py-2"
                                data-sort={Number(line.quantity) || 0}
                              >
                                <input
                                  type="number"
                                  min={0.01}
                                  step="any"
                                  className="h-9 w-20 rounded-md border border-input bg-background px-2 text-xs"
                                  value={line.quantity}
                                  disabled={!canEdit}
                                  onChange={(e) =>
                                    setDraftLines((rows) =>
                                      rows.map((r) =>
                                        r.key === line.key
                                          ? {
                                              ...r,
                                              quantity: Number(e.target.value),
                                            }
                                          : r
                                      )
                                    )
                                  }
                                />
                              </td>
                              {canViewPrices ? (
                                <>
                                  <td
                                    className="px-2 py-2"
                                    data-sort={Number(line.unitPrice) || 0}
                                  >
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      className="h-9 w-24 rounded-md border border-input bg-background px-2 text-xs"
                                      value={line.unitPrice}
                                      disabled={!canEdit}
                                      onChange={(e) =>
                                        setDraftLines((rows) =>
                                          rows.map((r) =>
                                            r.key === line.key
                                              ? {
                                                  ...r,
                                                  unitPrice: Number(e.target.value),
                                                }
                                              : r
                                          )
                                        )
                                      }
                                    />
                                  </td>
                                  <td
                                    className="px-2 py-2"
                                    data-sort={clampPercent(line.discountPercent)}
                                  >
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step="any"
                                      className="h-9 w-16 rounded-md border border-input bg-background px-2 text-xs"
                                      value={line.discountPercent ?? 0}
                                      disabled={!canEdit}
                                      onChange={(e) =>
                                        setDraftLines((rows) =>
                                          rows.map((r) =>
                                            r.key === line.key
                                              ? {
                                                  ...r,
                                                  discountPercent: clampPercent(
                                                    e.target.value
                                                  ),
                                                }
                                              : r
                                          )
                                        )
                                      }
                                    />
                                  </td>
                                </>
                              ) : null}
                              <td className="px-2 py-2" data-sort={line.lineStatus}>
                                <select
                                  className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                                  value={line.lineStatus}
                                  disabled={!canEdit}
                                  onChange={(e) =>
                                    setDraftLines((rows) =>
                                      rows.map((r) =>
                                        r.key === line.key
                                          ? {
                                              ...r,
                                              lineStatus: e.target
                                                .value as ServiceOrderLineInput["lineStatus"],
                                            }
                                          : r
                                      )
                                    )
                                  }
                                >
                                  {SERVICE_LINE_STATUSES.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              {canViewPrices ? (
                                <td
                                  className="px-3 py-2 text-xs"
                                  data-sort={lineAmount(line)}
                                >
                                  {money(lineAmount(line))}
                                  {clampPercent(line.discountPercent) > 0 ? (
                                    <span className="block text-[10px] text-muted-foreground line-through">
                                      {money(
                                        Number(line.quantity) * Number(line.unitPrice)
                                      )}
                                    </span>
                                  ) : null}
                                </td>
                              ) : null}
                              <td className="px-2 py-2" data-sort="off">
                                {canEdit ? (
                                  <button
                                    type="button"
                                    className="text-destructive"
                                    onClick={() =>
                                      setDraftLines((rows) =>
                                        rows.filter((r) => r.key !== line.key)
                                      )
                                    }
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </SortableTable>
                </DesktopTable>
                {canEdit ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraftLines((rows) => [
                          ...rows,
                          {
                            ...newDraftLine("mano_obra"),
                            description: "Mano de obra",
                          },
                        ])
                      }
                    >
                      <Plus className="size-3.5" /> Mano de obra
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraftLines((rows) => [...rows, newDraftLine("otro")])
                      }
                    >
                      <Plus className="size-3.5" /> Línea libre
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
                      onClick={() => void saveLines()}
                    >
                      Guardar partidas
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void requestWarehouse()}
                    >
                      <Package className="size-3.5" /> Solicitar a almacén
                    </Button>
                  </div>
                ) : null}
                {orderRequisitions.length ? (
                  <div className="rounded-xl border border-border bg-muted/20 p-3">
                    <p className="mb-2 text-sm font-medium">
                      Solicitudes a almacén
                    </p>
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      {orderRequisitions.map((req) => (
                        <li key={req.id} className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">
                            {req.folio}
                          </span>
                          <span>{requisitionStatusLabel(req.status)}</span>
                          <span>
                            {req.lines.length} línea(s) ·{" "}
                            {new Date(req.requestedAt).toLocaleString("es-MX")}
                          </span>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 font-medium text-[#3B46A5] hover:underline"
                            onClick={() =>
                              void downloadRequisitionPdf(req, {
                                printedBy: session
                                  ? { username: session.username, fullName: session.fullName }
                                  : undefined,
                              }).catch((err) =>
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "No se pudo generar el PDF de surtimiento."
                                )
                              )
                            }
                          >
                            <FileDown className="size-3.5" /> <Ui>Imprimir</Ui></button>
                        </li>
                      ))}
                    </ul>
                    <a
                      href="/dashboard/almacen?tab=solicitudes"
                      className="mt-2 inline-block text-xs font-medium text-[#3B46A5] hover:underline"
                    >
                      Abrir bandeja de almacén
                    </a>
                  </div>
                ) : null}
                {canViewPrices ? (
                <ServicePricingSummary
                  key={selected.id}
                  lines={pricedLines}
                  pricing={pricingDraft}
                  onChange={setPricingDraft}
                  canEdit={canEdit}
                  underWarranty={selected.underWarranty}
                  dirty={canEdit && servicesDirty}
                />
                ) : null}
                {canEdit && servicesDirty ? (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className="text-xs text-muted-foreground">
                      Tienes cambios en partidas o en el resumen sin guardar.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDraftLines(
                          selected.lines.map((line) => ({
                            key: line.id,
                            lineKind: line.lineKind,
                            productId: line.productId,
                            description: line.description,
                            quantity: line.quantity,
                            unit: line.unit,
                            unitPrice: line.unitPrice,
                            discountPercent: line.discountPercent,
                            lineStatus: line.lineStatus,
                            notes: line.notes,
                          }))
                        );
                        setPricingDraft(pricingFromOrder(selected));
                      }}
                    >
                      Descartar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
                      onClick={() => void saveLines()}
                    >
                      Guardar cambios
                    </Button>
                  </div>
                ) : null}
                <label className="block text-sm">
                  <span className="mb-1 block text-muted-foreground">
                    Notas del servicio (salen en PDF)
                  </span>
                  <textarea
                    className="min-h-16 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={form.serviceNotes ?? ""}
                    disabled={!canEdit}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, serviceNotes: e.target.value }))
                    }
                    onBlur={() => {
                      if (canEdit) void saveReceptionFields();
                    }}
                  />
                </label>
              </div>
            ) : null}

            {detailTab === "mensajes" ? (
              <div className="space-y-3">
                {canEdit ? (
                  <div className="space-y-2">
                    <textarea
                      className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                      placeholder="Escribe un nuevo mensaje o nota interna…"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <Button type="button" onClick={() => void sendNote()}>
                      <MessageSquarePlus className="size-4" /> <Ui>Enviar</Ui></Button>
                  </div>
                ) : null}
                <ul className="space-y-2">
                  {selected.events.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
                    >
                      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {ev.eventType} · {ev.createdBy || "sistema"}
                        </span>
                        <span>{new Date(ev.createdAt).toLocaleString("es-MX")}</span>
                      </div>
                      <p className="mt-1">{ev.message}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {detailTab === "entrega" ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-border p-4">
                  <h3 className="font-medium"><Ui>Verificación de entrega</Ui></h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Revisa el checklist de verificación, las pruebas de
                    funcionamiento, la evidencia fotográfica y adjunta la orden
                    firmada con sellos del hospital.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-sm">
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-3 py-1 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">
                      <ClipboardCheck className="size-3.5" />
                      Verificación:{" "}
                      {
                        verificationItems.filter((c) => c.result !== "pendiente")
                          .length
                      }
                      /{verificationItems.length}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-3 py-1 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                      <Activity className="size-3.5" />
                      Pruebas:{" "}
                      {functionItems.filter((c) => c.result !== "pendiente").length}
                      /{functionItems.length}
                    </span>
                    <span className="rounded-full bg-muted px-3 py-1">
                      Imágenes: {selected.images.length}
                    </span>
                    <span className="rounded-full bg-muted px-3 py-1">
                      PDFs seguridad:{" "}
                      {
                        selected.documents.filter(
                          (d) => d.docType === "seguridad_electrica"
                        ).length
                      }
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <Stamp className="size-3.5" />
                      Firmada/sellada:{" "}
                      {
                        selected.documents.filter((d) =>
                          isHospitalSignedDocument(d)
                        ).length
                      }
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900 dark:bg-amber-950/20">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-medium">
                        Orden firmada y sellada del hospital
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Sube el escaneo o las fotos de la orden ya firmada, con
                        sello y acuse del personal del hospital. Acepta PDF o
                        imágenes.
                      </p>
                    </div>
                    {canEdit ? (
                      <div className="flex flex-wrap gap-2">
                        <CameraButton
                          multiple
                          size="default"
                          label="Fotografiar orden"
                          title="Orden firmada y sellada"
                          className="h-auto py-2"
                          onCapture={(files) => void onUploadSignedOrder(files)}
                        />
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-background px-3 py-2 text-sm hover:bg-muted">
                          <Stamp className="size-4" />
                          Subir escaneo
                          <input
                            type="file"
                            multiple
                            accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                            className="hidden"
                            onChange={(e) => {
                              const files = e.target.files;
                              if (files?.length) void onUploadSignedOrder(files);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    ) : null}
                  </div>
                  {selected.documents.filter((d) => isHospitalSignedDocument(d))
                    .length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Aún no hay documentación firmada ni sellos del hospital.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.documents
                        .filter((d) => isHospitalSignedDocument(d))
                        .map((doc) => (
                          <li
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {isImageDocumentFile(doc.fileName) ? (
                                <a
                                  href={doc.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="shrink-0"
                                  onClick={(event) =>
                                    openStoredFileOnMobile(event, {
                                      url: doc.fileUrl,
                                      title: doc.title || doc.fileName,
                                      fileName: doc.fileName,
                                    })
                                  }
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={doc.fileUrl}
                                    alt=""
                                    className="h-14 w-14 rounded-md border border-border object-cover"
                                  />
                                </a>
                              ) : (
                                <FileDown className="size-4 shrink-0 text-[#3B46A5]" />
                              )}
                              <div className="min-w-0">
                                <a
                                  href={doc.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-medium text-[#3B46A5] hover:underline"
                                  onClick={(event) =>
                                    openStoredFileOnMobile(event, {
                                      url: doc.fileUrl,
                                      title: doc.title || doc.fileName,
                                      fileName: doc.fileName,
                                    })
                                  }
                                >
                                  {doc.title || doc.fileName}
                                </a>
                                <p className="text-xs text-muted-foreground">
                                  {doc.fileName} ·{" "}
                                  {new Date(doc.createdAt).toLocaleString("es-MX")}
                                </p>
                              </div>
                            </div>
                            {canEdit ? (
                              <button
                                type="button"
                                className="text-xs text-destructive hover:underline"
                                onClick={() => void onDeleteDocument(doc.id)}
                              >
                                Eliminar
                              </button>
                            ) : null}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-border p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-medium">
                        Examen de seguridad eléctrica (PDF)
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        Adjunta el reporte o certificado en PDF.
                      </p>
                    </div>
                    {canEdit ? (
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-background px-3 py-2 text-sm hover:bg-muted">
                        <FileDown className="size-4" />
                        Subir PDF
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void onUploadSafetyPdf(file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    ) : null}
                  </div>
                  {selected.documents.filter(
                    (d) => d.docType === "seguridad_electrica"
                  ).length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Aún no hay PDFs de seguridad eléctrica en esta orden.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.documents
                        .filter((d) => d.docType === "seguridad_electrica")
                        .map((doc) => (
                          <li
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                          >
                            <div>
                              <a
                                href={doc.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium text-[#3B46A5] hover:underline"
                                onClick={(event) =>
                                  openStoredFileOnMobile(event, {
                                    url: doc.fileUrl,
                                    title: doc.title || doc.fileName,
                                    fileName: doc.fileName,
                                    mime: "application/pdf",
                                  })
                                }
                              >
                                {doc.title || doc.fileName}
                              </a>
                              <p className="text-xs text-muted-foreground">
                                {doc.fileName} ·{" "}
                                {new Date(doc.createdAt).toLocaleString("es-MX")}
                              </p>
                            </div>
                            {canEdit ? (
                              <button
                                type="button"
                                className="text-xs text-destructive hover:underline"
                                onClick={() => void onDeleteDocument(doc.id)}
                              >
                                Eliminar
                              </button>
                            ) : null}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {canExport ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => downloadServiceDeliveryPdf(selected)}
                      >
                        <FileDown className="size-4" /> Imprimir entrega
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => downloadServiceWorkOrderPdf(selected)}
                      >
                        PDF calidad
                      </Button>
                    </>
                  ) : null}
                  {canEdit && selected.status !== "entregado" ? (
                    <Button
                      type="button"
                      className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
                      onClick={() => void changeStatus("entregado")}
                    >
                      Marcar entregado
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <aside className="w-full max-w-full min-w-0 space-y-3 overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
            <div>
              <p className="text-xs text-muted-foreground">No. Orden</p>
              <p className="break-words font-semibold [overflow-wrap:anywhere]">
                {selected.folio}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground"><Ui>Tipo</Ui></p>
              <p className="text-sm">{serviceTypeLabel(selected.serviceType)}</p>
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground"><Ui>Estatus</Ui></p>
              <select
                className={fieldClass}
                value={selected.status}
                disabled={!canEdit}
                onChange={(e) =>
                  void changeStatus(e.target.value as ServiceOrderStatus)
                }
              >
                {SERVICE_ORDER_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                Tiempo en estatus: {timeInStatus(selected.updatedAt)}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(form.authorized)}
                disabled={!canEdit}
                onChange={(e) => {
                  setForm((f) => ({ ...f, authorized: e.target.checked }));
                  if (canEdit) {
                    void updateServiceOrder(selected.id, {
                      ...formFromOrder(selected),
                      authorized: e.target.checked,
                      createdBy: actor,
                      lines: undefined,
                    }).then(reload);
                  }
                }}
              />
              Autorizado por cliente
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(form.underWarranty)}
                disabled={!canEdit}
                onChange={(e) => {
                  setForm((f) => ({ ...f, underWarranty: e.target.checked }));
                  if (canEdit) {
                    void updateServiceOrder(selected.id, {
                      ...formFromOrder(selected),
                      underWarranty: e.target.checked,
                      createdBy: actor,
                      lines: undefined,
                    }).then(reload);
                  }
                }}
              />
              Cubierta por garantía
            </label>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/20">
              <div className="flex items-start gap-2">
                {selected.locked ? (
                  <Lock className="mt-0.5 size-4 shrink-0 text-amber-800 dark:text-amber-200" />
                ) : (
                  <LockOpen className="mt-0.5 size-4 shrink-0 text-amber-800 dark:text-amber-200" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-amber-950 dark:text-amber-100">
                    {selected.locked ? "Cerrado" : "Candado del asesor"}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900/80 dark:text-amber-200/80">
                    {selected.locked
                      ? `Cerrado por ${selected.lockedBy || "asesor"}${
                          selected.lockedAt
                            ? ` · ${selected.lockedAt}`
                            : ""
                        }. Nadie más puede editarla.`
                      : isAdvisor
                        ? "Al colocar el candado, la orden queda solo de consulta."
                        : "Solo el asesor de servicios puede candar esta orden."}
                  </p>
                  {isAdvisor ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={selected.locked ? "outline" : "default"}
                      className="mt-2"
                      onClick={() => void onToggleLock()}
                    >
                      {selected.locked ? (
                        <>
                          <LockOpen className="size-3.5" /> Quitar candado
                        </>
                      ) : (
                        <>
                          <Lock className="size-3.5" /> Candar orden
                        </>
                      )}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
            {selected.priority === "urgente" ? (
              <span className="inline-flex rounded-full bg-rose-600 px-2 py-0.5 text-xs font-medium text-white">
                Urgente
              </span>
            ) : null}
            {selected.underWarranty ? (
              <span className="inline-flex rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white">
                Garantía
              </span>
            ) : null}
            <div className="space-y-2 border-t border-border pt-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <BadgeCheck className="size-3.5 text-[#3B46A5]" />
                Encuesta de calidad
              </p>
              {orderSurveys.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Esta orden todavía no tiene encuesta ligada.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {orderSurveys.map((survey) => (
                    <li
                      key={survey.id}
                      className="rounded-lg border border-border/70 px-2 py-1.5 text-xs"
                    >
                      <a
                        href="/dashboard/calidad"
                        className="font-medium text-[#3B46A5] hover:underline"
                      >
                        {survey.folio}
                      </a>
                      <span className="text-muted-foreground">
                        {" "}
                        · {surveyStatusLabel(survey.status)}
                        {surveyAverage(survey) != null
                          ? ` · ${surveyAverage(survey)}/5`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {canWriteQuality ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => void sendQualitySurveyForOrder()}
                >
                  <MessageCircle className="size-3.5" />
                  Enviar encuesta WhatsApp
                </Button>
              ) : null}
            </div>
            <div className="space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
              <p>Recepción: {selected.receptionAt || "—"}</p>
              <p>Promesa: {selected.promisedAt || "—"}</p>
              <p>Próximo servicio: {selected.nextServiceAt || "—"}</p>
              <p>Creada: {new Date(selected.createdAt).toLocaleString("es-MX")}</p>
              <p>
                Total:{" "}
                {money(
                  computeServiceTotals(selected.lines, pricingFromOrder(selected)).total
                )}
              </p>
            </div>
          </aside>
        </div>
        {previewImageIndex != null && selected.images[previewImageIndex] ? (
          <ServiceImageLightbox
            images={selected.images}
            index={previewImageIndex}
            onClose={() => setPreviewImageIndex(null)}
            onIndexChange={setPreviewImageIndex}
          />
        ) : null}
      </section>
    );
  }

  return (
    <section className="w-full max-w-full min-w-0 space-y-4 overflow-x-hidden">
      {!canWrite ? <ReadOnlyBanner visible /> : null}
      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Órdenes y cotizaciones de servicio</h2>
          <p className="text-sm text-muted-foreground">
            Equipos médicos · revisión de puntos · evidencias · PDFs
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!canCreate}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={() => openReception(false)}
          >
            <Wrench className="size-4" /> Recepción
          </Button>
          <Button
            type="button"
            disabled={!canCreate}
            className="bg-[linear-gradient(135deg,#00BFFF,#3B46A5)] text-white"
            onClick={() => openReception(true)}
          >
            <Plus className="size-4" /> Cotización
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[#00BFFF]/35 bg-[#00BFFF]/5 px-3 py-2.5 text-sm">
        <ScanBarcode className="mt-0.5 size-4 shrink-0 text-[#00BFFF]" />
        <div>
          <p className="font-medium text-foreground">Lector listo</p>
          <p className="text-xs text-muted-foreground">
            {scanHint ||
              "Escanea folio o serie del equipo para abrir la orden de servicio."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value);
            setScanHint("");
          }}
          scanSearch="true"
          placeholder="Buscar o escanear orden, cliente, serie…"
          className="min-w-[220px] flex-1"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setStatusFilter("todas")}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-medium",
            statusFilter === "todas"
              ? "bg-[#3B46A5] text-white"
              : "bg-muted text-muted-foreground"
          )}
        >
          Todas ({orders.length})
        </button>
        {SERVICE_ORDER_STATUSES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStatusFilter(s.id)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium",
              statusFilter === s.id
                ? "bg-[#3B46A5] text-white"
                : "bg-muted text-muted-foreground"
            )}
          >
            {s.label} ({counts[s.id]})
          </button>
        ))}
      </div>

      <ResponsiveDataList
        emptyMessage={
          loading
            ? "Cargando…"
            : "No hay órdenes. Usa Recepción para crear la primera."
        }
        items={
          loading
            ? []
            : filtered.map((order) => ({
                key: order.id,
                title: order.clientName || "—",
                subtitle: [
                  order.folio,
                  order.equipmentName,
                  order.equipmentSerial,
                ]
                  .filter(Boolean)
                  .join(" · "),
                badge: (
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium",
                      statusTone(order.status)
                    )}
                  >
                    {serviceOrderStatusLabel(order.status)}
                  </span>
                ),
                fields: [
                  {
                    label: "Equipo",
                    value:
                      [
                        order.equipmentBrand,
                        order.equipmentModel,
                        order.equipmentSerial,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Sin datos",
                  },
                  {
                    label: "Tipo",
                    value: serviceTypeLabel(order.serviceType),
                  },
                  {
                    label: "Total",
                    value: money(
                      computeServiceTotals(order.lines, pricingFromOrder(order))
                        .total
                    ),
                  },
                  {
                    label: "Técnico",
                    value: order.technician || "—",
                  },
                ],
                actions: (
                  <>
                    <button
                      type="button"
                      className="inline-flex h-8 w-full min-w-0 items-center justify-center rounded-md border border-border px-1.5 text-[11px] font-medium text-[#3B46A5]"
                      onClick={() => openDetail(order)}
                    >
                      Detalles
                    </button>
                    {canDelete && !order.locked ? (
                      <button
                        type="button"
                        className="inline-flex h-8 w-full min-w-0 items-center justify-center gap-1 rounded-md border border-destructive/30 px-1.5 text-[11px] font-medium text-destructive"
                        onClick={() => void removeOrder(order.id)}
                      >
                        <Trash2 className="size-3 shrink-0" />
                        Borrar
                      </button>
                    ) : null}
                  </>
                ),
              }))
        }
      />

      <DesktopTable className="rounded-2xl border border-border bg-card shadow-sm">
        <SortableTable className="min-w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-3">Cliente</th>
              <th className="px-3 py-3">Equipo</th>
              <th className="px-3 py-3">Partidas</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Identificadores</th>
              <th className="px-3 py-3">Total</th>
              <th className="px-3 py-3">Técnico</th>
              <th className="px-3 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">
                  Cargando…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">
                  No hay órdenes. Usa Recepción para crear la primera.
                </td>
              </tr>
            ) : (
              filtered.map((order) => (
                <tr key={order.id} className="border-t border-border align-top">
                  <td className="px-3 py-3">
                    <p className="font-medium">{order.clientName || "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {order.contactPhone || order.contactName || "—"}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <p>{order.equipmentName || "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {[order.equipmentBrand, order.equipmentModel, order.equipmentSerial]
                        .filter(Boolean)
                        .join(" · ") || "Sin datos"}
                      {order.contractNumber ? ` · Contrato ${order.contractNumber}` : ""}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-xs">
                    {order.lines.length
                      ? order.lines
                          .slice(0, 3)
                          .map((l) => serviceLineKindLabel(l.lineKind))
                          .join(", ")
                      : "N/A"}
                    {order.lines.length > 3 ? "…" : ""}
                  </td>
                  <td className="px-3 py-3">
                    {canWrite && !order.locked ? (
                      <div className="relative inline-flex items-center">
                        <select
                          value={order.status}
                          disabled={statusSavingId === order.id}
                          onChange={(e) =>
                            void changeStatusFromTable(
                              order,
                              e.target.value as ServiceOrderStatus
                            )
                          }
                          aria-label={`Estatus de ${order.folio}`}
                          title="Cambiar estatus"
                          className={cn(
                            "cursor-pointer appearance-none rounded-full border border-transparent py-0.5 pr-6 pl-2 text-xs font-medium outline-none hover:border-current/30 focus:ring-2 focus:ring-[#00BFFF]/40 disabled:cursor-wait disabled:opacity-70",
                            statusTone(order.status)
                          )}
                        >
                          {SERVICE_ORDER_STATUSES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        {statusSavingId === order.id ? (
                          <Loader2 className="pointer-events-none absolute right-1.5 size-3 animate-spin" />
                        ) : (
                          <ChevronDown className="pointer-events-none absolute right-1.5 size-3 opacity-70" />
                        )}
                      </div>
                    ) : (
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                          statusTone(order.status)
                        )}
                      >
                        {serviceOrderStatusLabel(order.status)}
                      </span>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {timeInStatus(order.updatedAt)}
                    </p>
                    {order.priority === "urgente" ? (
                      <span className="mt-1 inline-flex rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Urgente
                      </span>
                    ) : null}
                    {order.underWarranty ? (
                      <span className="mt-1 ml-1 inline-flex rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Garantía
                      </span>
                    ) : null}
                    {order.locked ? (
                      <span className="mt-1 ml-1 inline-flex items-center gap-0.5 rounded bg-amber-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        <Lock className="size-2.5" /> Cerrado
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <button
                      type="button"
                      className="text-[#3B46A5] hover:underline"
                      onClick={() => openDetail(order)}
                    >
                      {order.folio}
                    </button>
                    <p className="text-muted-foreground">
                      {serviceTypeLabel(order.serviceType)}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    {money(computeServiceTotals(order.lines, pricingFromOrder(order)).total)}
                  </td>
                  <td className="px-3 py-3 text-xs">{order.technician || "—"}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                      <button
                        type="button"
                        className="text-xs font-medium text-[#3B46A5] hover:underline"
                        onClick={() => openDetail(order)}
                      >
                        Detalles
                      </button>
                      {canDelete && !order.locked ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs font-medium text-destructive hover:underline"
                          onClick={() => void removeOrder(order.id)}
                        >
                          <Trash2 className="size-3.5" /> Borrar
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </SortableTable>
      </DesktopTable>
    </section>
  );
}
