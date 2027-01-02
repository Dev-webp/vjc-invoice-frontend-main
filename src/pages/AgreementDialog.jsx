// Create / edit an agreement draft. Everything is editable here; once "Create agreement" is pressed the
// agreement is locked on the server and nobody can edit it.
import { useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import { call, fetchFile } from "./agreementApi";
import { formatIndian } from "./amountWords";

const formatPaise = (value) => `₹${(Number(value || 0) / 100).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

// Optional lines: the consultant can switch a line off if the client has no such detail.
const OPTIONAL = [
  ["father_name", "show_father_name", "S/O (father's name)"],
  ["date_of_birth", "show_date_of_birth", "Date of birth", "date"],
  ["occupation", "show_occupation", "Occupation"],
  ["email", "show_email", "Email"],
  ["phone", "show_phone", "Phone number"],
];
const TEMPLATE_FIELDS = {
  VISA_GENERAL: [
    ["country", "Country"], ["visa_type", "Visa type"], ["payment_mode", "Payment mode"],
    ["father_relationship", "Relationship label"], ["other_party_name", "Father/spouse name"],
  ],
  RESUME_MARKETING: [
    ["country", "Country"], ["service_duration_months", "Service duration (months)", "number"],
    ["service_start_date", "Service start date", "date"], ["service_end_date", "Service end date", "date"],
    ["payment_terms", "Payment terms"], ["father_name", "Father name"], ["occupation", "Occupation"],
  ],
  CANADA_DEPENDENT: [
    ["father_relationship", "Relationship label"], ["other_party_name", "Father/spouse name"],
    ["date_of_birth", "Date of birth", "date"],
  ],
  AUSTRALIA_PR: [
    ["father_relationship", "Relationship label"], ["father_name", "Father name"],
    ["date_of_birth", "Date of birth", "date"], ["occupation", "Occupation"],
  ],
  CANADA_PR: [
    ["father_relationship", "Relationship label"], ["other_party_name", "Father/spouse name"],
    ["date_of_birth", "Date of birth", "date"], ["occupation", "Occupation"],
  ],
  GOC_PDF: [
    ["registered_post_address", "Registered post address"],
  ],
};
const SIGNATURE_FIELDS = [
  ["authorized_signatory", "Authorised signatory name and designation"],
  ["witness_one", "Witness 1 name"],
  ["witness_two", "Witness 2 name"],
];
const SIGNATURE_FONT = '"Segoe Script", "Brush Script MT", "Comic Sans MS", cursive';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const cropFromPoints = (start, end) => ({
  x: Math.min(start.x, end.x),
  y: Math.min(start.y, end.y),
  width: Math.abs(end.x - start.x),
  height: Math.abs(end.y - start.y),
});
const restoreDialogFocus = (ref) => {
  setTimeout(() => {
    if (ref.current?.isConnected) ref.current.focus();
  }, 0);
};

const findSignatureBounds = (image) => {
  const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not prepare the signature image for cropping");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let left = canvas.width;
  let top = canvas.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const offset = (y * canvas.width + x) * 4;
      if (pixels[offset + 3] < 24 || Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]) >= 180) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) {
    return { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
  }
  const paddingX = Math.max(8, (right - left + 1) * 0.08);
  const paddingY = Math.max(8, (bottom - top + 1) * 0.12);
  const x = clamp(Math.floor((left - paddingX) / scale), 0, image.naturalWidth - 1);
  const y = clamp(Math.floor((top - paddingY) / scale), 0, image.naturalHeight - 1);
  const rightEdge = clamp(Math.ceil((right + paddingX + 1) / scale), x + 1, image.naturalWidth);
  const bottomEdge = clamp(Math.ceil((bottom + paddingY + 1) / scale), y + 1, image.naturalHeight);
  return { x, y, width: rightEdge - x, height: bottomEdge - y };
};

const trimTransparentCanvas = (source) => {
  const context = source.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not prepare the signature");
  const pixels = context.getImageData(0, 0, source.width, source.height).data;
  let left = source.width;
  let top = source.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if (pixels[(y * source.width + x) * 4 + 3] < 24) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error("Draw or type a signature first");
  const paddingX = Math.max(12, (right - left + 1) * 0.06);
  const paddingY = Math.max(12, (bottom - top + 1) * 0.12);
  const x = clamp(Math.floor(left - paddingX), 0, source.width - 1);
  const y = clamp(Math.floor(top - paddingY), 0, source.height - 1);
  const width = Math.min(source.width - x, Math.ceil(right + paddingX + 1) - x);
  const height = Math.min(source.height - y, Math.ceil(bottom + paddingY + 1) - y);
  const scale = Math.min(1, 900 / Math.max(width, height));
  const output = document.createElement("canvas");
  output.width = Math.max(1, Math.round(width * scale));
  output.height = Math.max(1, Math.round(height * scale));
  const outputContext = output.getContext("2d");
  if (!outputContext) throw new Error("Could not prepare the signature");
  outputContext.drawImage(source, x, y, width, height, 0, 0, output.width, output.height);
  return output.toDataURL("image/png");
};

function ConsultantSignatureDrawDialog({ open, onClose, onUse, returnFocusRef }) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  const clear = () => {
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    drawing.current = false;
    setHasInk(false);
  };
  const close = () => {
    clear();
    onClose();
  };
  const point = (event) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height,
    };
  };
  const startStroke = (event) => {
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);
    const context = canvas.getContext("2d");
    const p = point(event);
    context.strokeStyle = "#111";
    context.fillStyle = "#111";
    context.lineWidth = 7;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.arc(p.x, p.y, context.lineWidth / 2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(p.x, p.y);
    drawing.current = true;
    setHasInk(true);
  };
  const continueStroke = (event) => {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    const p = point(event);
    context.lineTo(p.x, p.y);
    context.stroke();
    context.beginPath();
    context.moveTo(p.x, p.y);
  };
  const useSignature = () => {
    try {
      onUse(trimTransparentCanvas(canvasRef.current));
      close();
    } catch (e) {
      onUse(null, e.message);
      close();
    }
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth
      slotProps={{ transition: { onExited: () => restoreDialogFocus(returnFocusRef) } }}>
      <DialogTitle>Draw consultant signature</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Draw with your mouse, touchscreen or trackpad. Use a clear, dark stroke.
        </Typography>
        <canvas
          ref={canvasRef}
          width={900}
          height={320}
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onPointerUp={() => { drawing.current = false; }}
          onPointerCancel={() => { drawing.current = false; }}
          style={{ display: "block", width: "100%", height: "auto", touchAction: "none", cursor: "crosshair", background: "#fff", border: "1px solid #ccc", borderRadius: 4 }}
          aria-label="Draw signature here"
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={clear} disabled={!hasInk} sx={{ textTransform: "none" }}>Clear</Button>
        <Box sx={{ flex: 1 }} />
        <Button onClick={close} autoFocus sx={{ textTransform: "none" }}>Cancel</Button>
        <Button variant="contained" onClick={useSignature} disabled={!hasInk} sx={{ textTransform: "none" }}>Use drawn signature</Button>
      </DialogActions>
    </Dialog>
  );
}

function ConsultantSignatureTypeDialog({ open, onClose, onUse, returnFocusRef }) {
  const [value, setValue] = useState("");
  const close = () => {
    setValue("");
    onClose();
  };
  const useSignature = () => {
    const text = value.trim();
    if (!text) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 240;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare the typed signature");
      let fontSize = 104;
      context.font = `${fontSize}px ${SIGNATURE_FONT}`;
      const measuredWidth = context.measureText(text).width;
      if (measuredWidth > 1080) {
        fontSize = Math.max(32, fontSize * 1080 / measuredWidth);
        context.font = `${fontSize}px ${SIGNATURE_FONT}`;
      }
      context.fillStyle = "#111";
      context.textBaseline = "middle";
      context.fillText(text, 60, canvas.height / 2);
      onUse(trimTransparentCanvas(canvas));
      close();
    } catch (e) {
      onUse(null, e.message);
      close();
    }
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth
      slotProps={{ transition: { onExited: () => restoreDialogFocus(returnFocusRef) } }}>
      <DialogTitle>Type consultant signature</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Enter the consultant’s name and preview it in a signature-style font.
        </Typography>
        <TextField
          autoFocus
          fullWidth
          label="Consultant name"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 60 } }}
        />
        <Box sx={{ mt: 2, minHeight: 96, px: 2, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", bgcolor: "#fff", border: "1px solid #ddd", borderRadius: 1 }}>
          <Typography sx={{ fontFamily: SIGNATURE_FONT, fontSize: { xs: 32, sm: 44 }, color: "#111", whiteSpace: "nowrap" }}>
            {value.trim() || "Signature preview"}
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} sx={{ textTransform: "none" }}>Cancel</Button>
        <Button variant="contained" onClick={useSignature} disabled={!value.trim()} sx={{ textTransform: "none" }}>Use typed signature</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function AgreementDialog({ lead, invoices, services, agreementId, serviceKeyHint, invoiceIdHint, allowUnmappedTemplate = false, onClose, onChanged }) {
  const [step, setStep] = useState(agreementId ? "form" : "pick");
  const [invoiceId, setInvoiceId] = useState(invoiceIdHint || invoices[0]?.id || "");
  const [serviceKey, setServiceKey] = useState(serviceKeyHint || services[0]?.service_key || "");
  const [branches, setBranches] = useState([{ key: "HYD", label: "Hyderabad" }, { key: "BLR", label: "Bengaluru" }]);
  const [id, setId] = useState(agreementId || null);
  const [f, setF] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [serviceLines, setServiceLines] = useState([]);
  const [applicantIndex, setApplicantIndex] = useState(0);
  const [serviceLineKey, setServiceLineKey] = useState("");
  const [problems, setProblems] = useState([]);
  const [busy, setBusy] = useState(!!agreementId);
  const [err, setErr] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [signatureEditor, setSignatureEditor] = useState(null);
  const [signatureDrawOpen, setSignatureDrawOpen] = useState(false);
  const [signatureTypeOpen, setSignatureTypeOpen] = useState(false);
  const confirmTriggerRef = useRef(null);
  const signatureUploadTriggerRef = useRef(null);
  const signatureDrawTriggerRef = useRef(null);
  const signatureTypeTriggerRef = useRef(null);
  const openNestedDialog = (event, setOpen, triggerRef) => {
    triggerRef.current = event.currentTarget;
    event.currentTarget.blur();
    setOpen(true);
  };
  const apply = (view) => {
    setF(view.agreement.fields);
    setProblems(view.problems || []);
  };

  useEffect(() => {
    if (!agreementId) return;
    call(`/${agreementId}`).then(apply).catch((e) => setErr(e.message)).finally(() => setBusy(false));
  }, [agreementId]);

  useEffect(() => {
    if (step !== "pick" || !invoiceId || !serviceKey) return undefined;
    let active = true;
    call(`/prefill?invoice_id=${invoiceId}&service_key=${encodeURIComponent(serviceKey)}&list_only=true&allow_unmapped_template=${allowUnmappedTemplate}`)
      .then((result) => {
        if (!active) return;
        if (!Array.isArray(result.applicants) || !Array.isArray(result.service_lines)) {
          setApplicants([]);
          setServiceLines([]);
          setServiceLineKey("");
          setErr("Applicant/service allocation data was not returned by the backend. Restart the backend with the latest code and apply the agreement applicant-allocation database migration.");
          return;
        }
        const nextApplicants = result.applicants || [];
        const nextLines = result.service_lines || [];
        setApplicants(nextApplicants);
        setServiceLines(nextLines);
        const selectedApplicant = nextApplicants[0]?.index ?? 0;
        setApplicantIndex(selectedApplicant);
        const assignedLines = nextLines.filter((line) => line.assigned_applicants.includes(selectedApplicant));
        setServiceLineKey(assignedLines[0]?.line_key || "");
        setErr(nextApplicants.length && nextLines.length
          ? ""
          : "This invoice has no complete applicant/service-line assignments. Update the invoice with applicant details and assign the required service lines before creating an agreement.");
      })
      .catch((e) => { if (active) setErr(e.message); });
    return () => { active = false; };
  }, [step, invoiceId, serviceKey, allowUnmappedTemplate]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const applyGeneratedSignature = (dataUrl, error) => {
    if (error) { setErr(error); return; }
    if (!dataUrl) return;
    if (dataUrl.length > 2.5 * 1024 * 1024) { setErr("Signature image is too large — use a shorter signature"); return; }
    set("consultant_signature", dataUrl);
    setErr("");
  };
  const cancelSignatureCrop = () => {
    if (signatureEditor?.url) URL.revokeObjectURL(signatureEditor.url);
    setSignatureEditor(null);
  };
  const pickSignature = (file) => {
    if (!file) { restoreDialogFocus(signatureUploadTriggerRef); return; }
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setErr("Signature must be a PNG or JPG image");
      restoreDialogFocus(signatureUploadTriggerRef);
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const crop = findSignatureBounds(image);
        const displayScale = Math.min(1, 520 / image.naturalWidth, 360 / image.naturalHeight);
        signatureUploadTriggerRef.current?.blur();
        setSignatureEditor({
          image,
          url,
          type: file.type,
          width: image.naturalWidth,
          height: image.naturalHeight,
          displayWidth: Math.round(image.naturalWidth * displayScale),
          displayHeight: Math.round(image.naturalHeight * displayScale),
          crop,
          autoCrop: crop,
          dragStart: null,
        });
        setErr("");
      } catch (e) {
        URL.revokeObjectURL(url);
        setErr(e.message || "Could not prepare that image for cropping");
        restoreDialogFocus(signatureUploadTriggerRef);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setErr("Could not read that image");
      restoreDialogFocus(signatureUploadTriggerRef);
    };
    image.src = url;
  };
  const cropPoint = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width * signatureEditor.width, 0, signatureEditor.width),
      y: clamp((event.clientY - rect.top) / rect.height * signatureEditor.height, 0, signatureEditor.height),
    };
  };
  const drawCrop = (event) => {
    if (!signatureEditor?.dragStart) return;
    const end = cropPoint(event);
    setSignatureEditor((current) => ({ ...current, crop: cropFromPoints(current.dragStart, end) }));
  };
  const finishSignatureCrop = () => {
    if (!signatureEditor) return;
    const { image, type, crop } = signatureEditor;
    try {
      if (crop.width < 8 || crop.height < 8) throw new Error("Select a larger crop area around the signature");
      const scale = Math.min(1, 900 / Math.max(crop.width, crop.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(crop.width * scale));
      canvas.height = Math.max(1, Math.round(crop.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not crop the signature image");
      if (type === "image/jpeg") {
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL(type === "image/png" ? "image/png" : "image/jpeg", 0.92);
      if (dataUrl.length > 2.5 * 1024 * 1024) throw new Error("Signature image is too large — use a smaller crop");
      set("consultant_signature", dataUrl);
      setErr("");
      cancelSignatureCrop();
    } catch (e) {
      setErr(e.message || "Could not crop that image");
    }
  };

  // The selected signature is cropped locally before it is added to the agreement draft.
  const start = async () => {
    setBusy(true); setErr("");
    try {
      const p = await call(`/prefill?invoice_id=${invoiceId}&service_key=${encodeURIComponent(serviceKey)}&applicant_index=${applicantIndex}&service_line_key=${encodeURIComponent(serviceLineKey)}&allow_unmapped_template=${allowUnmappedTemplate}`);
      if (p.existing) {
        if (p.existing.status === "Draft") { setId(p.existing.id); const v = await call(`/${p.existing.id}`); apply(v); setStep("form"); }
        else setErr(`An agreement already exists for this applicant and service (${p.existing.agreement_no || p.existing.status}).`);
        return;
      }
      setBranches(p.branches || branches);
      setF(p.fields);
      setStep("form");
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // Saves the draft (creates it the first time). Returns the agreement id, or null if it failed.
  const save = async () => {
    setErr("");
    try {
      const v = id
        ? await call(`/${id}`, { method: "PUT", body: { fields: f } })
        : await call("", { method: "POST", body: {
          invoice_id: Number(invoiceId),
          service_key: serviceKey,
          applicant_index: applicantIndex,
          service_line_key: serviceLineKey,
          allow_unmapped_template: allowUnmappedTemplate,
          fields: f,
        } });
      setId(v.agreement.id); apply(v); onChanged?.();
      return v.agreement.id;
    } catch (e) { setErr(e.message); setProblems(e.problems || []); return null; }
  };

  const run = (fn) => async () => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  const saveDraft = run(async () => { if (await save()) onClose(); });
  const preview = async () => {
    const previewWindow = window.open("about:blank", "_blank");
    if (!previewWindow) {
      setErr("Allow pop-ups to preview the agreement.");
      return;
    }
    previewWindow.opener = null;
    setBusy(true);
    try {
      const aid = await save();
      if (!aid) { previewWindow.close(); return; }
      await fetchFile(`/${aid}/preview`, { open: true, targetWindow: previewWindow });
    } catch (e) {
      previewWindow.close();
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const create = run(async () => {
    setConfirm(false);
    const aid = await save();
    if (!aid) return;
    try {
      await call(`/${aid}/generate`, { method: "POST" });
      onChanged?.();
      await fetchFile(`/${aid}/pdf`, { name: "agreement.pdf" });
      onClose();
    } catch (e) { setErr(e.message); setProblems(e.problems || []); }
  });

  const text = (k, label, extra = {}) => (
    <TextField key={k} size="small" fullWidth label={label} value={f[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...extra} />
  );
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>
        {step === "pick" ? "Create agreement" : `${services.find((s) => s.service_key === (serviceKey))?.name || "Agreement"} · ${lead.lead_name || ""}`}
      </DialogTitle>
      <DialogContent dividers>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        {problems.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <b>Complete these before creating:</b>
            <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </Alert>
        )}

        {step === "pick" && (
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              {allowUnmappedTemplate
                ? "Choose any agreement template, then select an assigned applicant and invoice service line. Use this when no template is mapped or the mapped template is not the right one."
                : "Choose the agreement template linked to an invoice service, then select its assigned applicant and service line. Create one agreement for each service line."}
            </Typography>
            {invoices.length > 1 && (
              <TextField select size="small" label="Invoice" value={invoiceId} onChange={(e) => {
                setInvoiceId(e.target.value);
                setApplicants([]);
                setServiceLines([]);
                setServiceLineKey("");
              }}>
                {invoices.map((i) => <MenuItem key={i.id} value={i.id}>{i.invoice_number} · ₹{formatIndian(i.total_amount)}</MenuItem>)}
              </TextField>
            )}
            <TextField select size="small" label="Agreement template" value={serviceKey} onChange={(e) => {
              setServiceKey(e.target.value);
              setApplicants([]);
              setServiceLines([]);
              setServiceLineKey("");
            }}>
              {services.map((s) => <MenuItem key={s.service_key} value={s.service_key}>{s.name}</MenuItem>)}
            </TextField>
            {applicants.length > 0 && (
              <>
                <TextField select size="small" label="Applicant" value={applicantIndex}
                  onChange={(e) => {
                    const selected = Number(e.target.value);
                    setApplicantIndex(selected);
                    const firstLine = serviceLines.find((line) => line.assigned_applicants.includes(selected));
                    setServiceLineKey(firstLine?.line_key || "");
                  }}>
                  {applicants.map((person) => (
                    <MenuItem key={person.index} value={person.index}>
                      {person.name} · {person.applicant_type}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField select size="small" label="Assigned invoice service line" value={serviceLineKey}
                  onChange={(e) => setServiceLineKey(e.target.value)}>
                  {serviceLines
                    .filter((line) => line.assigned_applicants.includes(applicantIndex))
                    .map((line) => (
                      <MenuItem key={line.line_key} value={line.line_key}>
                        {line.description} · ₹{formatIndian(line.amount)}
                      </MenuItem>
                    ))}
                </TextField>
              </>
            )}
            {applicants.length === 0 && !err && (
              <Typography variant="body2" color="text.secondary">
                Loading applicant and service-line assignments…
              </Typography>
            )}
          </Stack>
        )}

        {step === "form" && !f && <CircularProgress size={24} />}
        {step === "form" && f && (
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
              <TextField select size="small" label="Branch" value={f.branch_key || "HYD"} onChange={(e) => set("branch_key", e.target.value)}>
                {branches.map((b) => <MenuItem key={b.key} value={b.key}>{b.label}</MenuItem>)}
              </TextField>
              {text("agreement_date", "Agreement date", { type: "date", slotProps: { inputLabel: { shrink: true } } })}
              {text("service_label", "Services opted")}
            </Box>

            <Box>
              <Typography fontWeight={700} sx={{ mb: 1 }}>Applicant information</Typography>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                <TextField size="small" fullWidth label="Customer ID" value={f.customer_id || "-"} disabled />
                <TextField size="small" fullWidth label="Invoice reference" value={f.invoice_reference || "-"} disabled />
                {text("client_name", "Applicant name")}
                <TextField size="small" fullWidth label="Relationship / role" value={f.applicant_role || "-"} disabled />
                {text("father_name", "S/O, D/O or W/O name")}
                {text("date_of_birth", "Date of birth", { type: "date", slotProps: { inputLabel: { shrink: true } } })}
                {text("occupation", "Occupation")}
                {text("email", "Email address", { type: "email" })}
                {text("phone", "Phone number")}
                {text("address", "Residential address", { multiline: true, minRows: 2 })}
                <TextField size="small" fullWidth label="Branch" value={f.branch_name || f.branch_key || "-"} disabled />
                <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                  <Checkbox
                    size="small"
                    checked={!!f.show_passport}
                    onChange={(e) => set("show_passport", e.target.checked)}
                    slotProps={{ input: { "aria-label": "Include passport number in agreement" } }}
                  />
                  {text("passport_number", "Passport number", { disabled: !f.show_passport })}
                </Stack>
              </Box>
            </Box>

            {TEMPLATE_FIELDS[serviceKey] && (
              <Box>
                <Typography fontWeight={700} sx={{ mb: 1 }}>Agreement-specific details</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                  {TEMPLATE_FIELDS[serviceKey].map(([key, label, type]) =>
                    text(key, label, type ? { type, slotProps: { inputLabel: { shrink: true } } } : {}))}
                </Box>
              </Box>
            )}

            {(serviceKey === "GOC" || serviceKey === "GOC_PDF") && (
              <Box>
                <Typography fontWeight={700} sx={{ mb: 1 }}>Client details</Typography>
                <Typography variant="caption" color="text.secondary">Untick a line to leave it off the agreement.</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5, mt: 1 }}>
                  {OPTIONAL.map(([k, show, label, type]) => (
                    <Stack key={k} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                      <Checkbox size="small" checked={!!f[show]} onChange={(e) => set(show, e.target.checked)} />
                      {text(k, label, { type, disabled: !f[show], slotProps: type ? { inputLabel: { shrink: true } } : undefined })}
                    </Stack>
                  ))}
                </Box>
              </Box>
            )}

            {TEMPLATE_FIELDS[serviceKey] && (
              <Box>
                <Typography fontWeight={700} sx={{ mb: 1 }}>Signing details</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                  {SIGNATURE_FIELDS.map(([key, label]) => text(key, label))}
                </Box>
              </Box>
            )}

            <Box>
              <Typography fontWeight={700} sx={{ mb: 1 }}>Consultant signature</Typography>
              <Typography variant="caption" color="text.secondary">
                Optional. Upload an image, draw with a mouse or touchscreen, or type the consultant’s name. Preview the signature before adding it to the agreement.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 1, alignItems: { xs: "flex-start", sm: "center" }, flexWrap: "wrap" }}>
                <input
                  id="consultant-sig-file"
                  type="file"
                  accept="image/png,image/jpeg"
                  style={{ display: "none" }}
                  onChange={(e) => { pickSignature(e.target.files?.[0]); e.target.value = ""; }}
                />
                <Button variant="outlined" size="small" sx={{ textTransform: "none" }} onClick={(event) => {
                  signatureUploadTriggerRef.current = event.currentTarget;
                  document.getElementById("consultant-sig-file").click();
                }}>
                  Upload image
                </Button>
                <Button variant="outlined" size="small" sx={{ textTransform: "none" }}
                  onClick={(event) => openNestedDialog(event, setSignatureDrawOpen, signatureDrawTriggerRef)}>
                  Draw signature
                </Button>
                <Button variant="outlined" size="small" sx={{ textTransform: "none" }}
                  onClick={(event) => openNestedDialog(event, setSignatureTypeOpen, signatureTypeTriggerRef)}>
                  Type signature
                </Button>
                {f.consultant_signature && (
                  <>
                    <Box component="img" src={f.consultant_signature} alt="Consultant signature" sx={{ height: 44, maxWidth: 180, objectFit: "contain", border: "1px solid #ddd", borderRadius: 1, bgcolor: "#fff" }} />
                    <Button size="small" color="error" sx={{ textTransform: "none" }} onClick={() => set("consultant_signature", "")}>Remove</Button>
                  </>
                )}
              </Stack>
            </Box>

            <Box>
              <Typography fontWeight={700} sx={{ mb: 1 }}>Approved invoice amounts</Typography>
              <Alert severity="info" sx={{ mb: 1.5 }}>
                Service charges, approved discounts and codes, Visa / Third-Party Charges, GST, payments received, payment dates, outstanding balance and due dates are fetched from the approved invoice and payment records. For legacy paid invoices without a receipt date, the invoice date is used.
              </Alert>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                {[
                  ["standard_service_fee_paise", "VJC Standard Service Fee", "service_charges"],
                  ["approved_discount_paise", "Approved Discount", "approved_discount"],
                  ["visa_third_party_charges_paise", "Visa / Third-Party Charges", "visa_third_party_charges"],
                  ["net_service_fee_paise", "Net VJC Service Fee", "service_charges"],
                  ["taxable_value_paise", "Taxable Value", "service_charges"],
                  ["gst_amount_paise", f.invoice_breakdown?.gst_label || "Applicable GST", "gst_amount"],
                  ["total_amount_paise", "Total amount", "total_amount"],
                  ["payments_received_paise", "Payments received", "payments_received"],
                  ["outstanding_balance_paise", "Outstanding balance", "outstanding_balance"],
                ].map(([key, label, fallbackKey]) => (
                  <TextField
                    key={key}
                    size="small"
                    fullWidth
                    label={label}
                    value={f.invoice_breakdown?.[key] != null
                      ? formatPaise(f.invoice_breakdown[key])
                      : `₹${formatIndian(f[fallbackKey] ?? 0)}`}
                    disabled
                  />
                ))}
                <TextField
                  size="small"
                  fullWidth
                  label="Approved discount code"
                  value={f.approved_discount_code || "—"}
                  disabled
                />
                <TextField
                  size="small"
                  fullWidth
                  label="Due date"
                  value={f.due_date ? new Date(`${f.due_date}T00:00:00`).toLocaleDateString("en-GB") : "Nil"}
                  disabled
                />
                <TextField
                  size="small"
                  fullWidth
                  label="Payment received date"
                  value={f.paid_date ? new Date(`${f.paid_date}T00:00:00`).toLocaleDateString("en-GB") : "Not recorded"}
                  helperText={!f.paid_date && Number(f.payments_received) > 0
                    ? "Record and verify the actual receipt date in Payments Received."
                    : ""}
                  disabled
                />
              </Box>
            </Box>

            {(serviceKey === "GOC" || serviceKey === "GOC_PDF") && (
              <Box>
                <Typography fontWeight={700} sx={{ mb: 1 }}>Values that change from time to time</Typography>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                  {text("blocked_account_text", `Blocked account amount (page ${serviceKey === "GOC_PDF" ? "3" : "4"})`)}
                  {text("refund_days_text", `Refund clearing time (page ${serviceKey === "GOC_PDF" ? "3" : "4"})`)}
                </Box>
              </Box>
            )}
            <Alert severity="info">The rest of the agreement text is fixed and cannot be changed here. After you press <b>Create agreement</b>, nothing can be edited.</Alert>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5, flexWrap: "wrap", gap: 1 }}>
        <Button onClick={onClose} disabled={busy} sx={{ textTransform: "none" }}>Close</Button>
        {step === "pick" && (
          <Button variant="contained" onClick={start} disabled={busy || !invoiceId || !serviceKey
            || !applicants.some((person) => person.index === applicantIndex) || !serviceLineKey} sx={{ textTransform: "none" }}>
            {busy ? <CircularProgress size={18} /> : "Continue"}
          </Button>
        )}
        {step === "form" && f && (
          <>
            <Button onClick={saveDraft} disabled={busy} sx={{ textTransform: "none" }}>Save draft</Button>
            <Button onClick={preview} disabled={busy} sx={{ textTransform: "none" }}>Preview PDF</Button>
            <Button variant="contained" onClick={(event) => openNestedDialog(event, setConfirm, confirmTriggerRef)}
              disabled={busy} sx={{ textTransform: "none" }}>Create agreement</Button>
          </>
        )}
      </DialogActions>

      <Dialog open={confirm} onClose={() => setConfirm(false)}
        slotProps={{ transition: { onExited: () => restoreDialogFocus(confirmTriggerRef) } }}>
        <DialogTitle>Create this agreement?</DialogTitle>
        <DialogContent>
          <Typography>
            The agreement will be locked. After this nobody can change the details or the amount. If something is wrong later, only the chairman can cancel it and start a new one.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)} autoFocus sx={{ textTransform: "none" }}>Go back</Button>
          <Button variant="contained" onClick={create} sx={{ textTransform: "none" }}>Yes, create it</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!signatureEditor} onClose={cancelSignatureCrop} maxWidth="sm" fullWidth
        slotProps={{ transition: { onExited: () => restoreDialogFocus(signatureUploadTriggerRef) } }}>
        <DialogTitle>Crop consultant signature</DialogTitle>
        {signatureEditor && (
          <>
            <DialogContent>
              {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                We trimmed the surrounding blank space automatically. Drag over the image to adjust the crop; the selected area is what will appear in the agreement.
              </Typography>
              <Box
                onPointerDown={(event) => {
                  const point = cropPoint(event);
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setSignatureEditor((current) => ({ ...current, dragStart: point, crop: { ...point, width: 0, height: 0 } }));
                }}
                onPointerMove={drawCrop}
                onPointerUp={(event) => {
                  drawCrop(event);
                  setSignatureEditor((current) => ({ ...current, dragStart: null }));
                }}
                onPointerCancel={() => setSignatureEditor((current) => ({ ...current, dragStart: null }))}
                sx={{
                  position: "relative",
                  width: signatureEditor.displayWidth,
                  height: signatureEditor.displayHeight,
                  maxWidth: "100%",
                  mx: "auto",
                  overflow: "hidden",
                  cursor: "crosshair",
                  touchAction: "none",
                  userSelect: "none",
                  bgcolor: "#fff",
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Box component="img" src={signatureEditor.url} alt="Signature crop source"
                  draggable={false} sx={{ display: "block", width: "100%", height: "100%", pointerEvents: "none" }} />
                <Box sx={{
                  position: "absolute",
                  left: `${signatureEditor.crop.x / signatureEditor.width * 100}%`,
                  top: `${signatureEditor.crop.y / signatureEditor.height * 100}%`,
                  width: `${signatureEditor.crop.width / signatureEditor.width * 100}%`,
                  height: `${signatureEditor.crop.height / signatureEditor.height * 100}%`,
                  border: "2px solid #1976d2",
                  boxShadow: "0 0 0 9999px rgba(0,0,0,0.42)",
                  boxSizing: "border-box",
                  pointerEvents: "none",
                }} />
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between", mt: 1 }}>
                <Button size="small" onClick={() => setSignatureEditor((current) => ({ ...current, crop: current.autoCrop }))}
                  sx={{ textTransform: "none" }}>Reset auto-crop</Button>
                <Button size="small" onClick={() => setSignatureEditor((current) => ({
                  ...current, crop: { x: 0, y: 0, width: current.width, height: current.height },
                }))} sx={{ textTransform: "none" }}>Use full image</Button>
              </Box>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                Preview on white:
              </Typography>
              <Box sx={{ mt: 0.5, height: 80, position: "relative", overflow: "hidden", bgcolor: "#fff", border: "1px solid #ddd", borderRadius: 1 }}>
                {(() => {
                  const previewScale = Math.min(220 / signatureEditor.crop.width, 64 / signatureEditor.crop.height);
                  const renderedWidth = signatureEditor.width * previewScale;
                  const renderedHeight = signatureEditor.height * previewScale;
                  return (
                    <Box component="img" src={signatureEditor.url} alt="Signature preview"
                      sx={{
                        position: "absolute",
                        width: renderedWidth,
                        height: renderedHeight,
                        left: `calc(50% - ${signatureEditor.crop.x * previewScale + signatureEditor.crop.width * previewScale / 2}px)`,
                        top: `calc(50% - ${signatureEditor.crop.y * previewScale + signatureEditor.crop.height * previewScale / 2}px)`,
                        maxWidth: "none",
                      }} />
                  );
                })()}
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={cancelSignatureCrop} autoFocus sx={{ textTransform: "none" }}>Cancel</Button>
              <Button variant="contained" onClick={finishSignatureCrop}
                disabled={signatureEditor.crop.width < 8 || signatureEditor.crop.height < 8}
                sx={{ textTransform: "none" }}>Use cropped signature</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
      <ConsultantSignatureDrawDialog
        open={signatureDrawOpen}
        onClose={() => setSignatureDrawOpen(false)}
        onUse={applyGeneratedSignature}
        returnFocusRef={signatureDrawTriggerRef}
      />
      <ConsultantSignatureTypeDialog
        open={signatureTypeOpen}
        onClose={() => setSignatureTypeOpen(false)}
        onUse={applyGeneratedSignature}
        returnFocusRef={signatureTypeTriggerRef}
      />
    </Dialog>
  );
}
