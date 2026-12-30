// Agreement for one approved invoice. Opened from the Actions column on Approved Invoices.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import AgreementDialog from "./AgreementDialog";
import { API, call, fetchFile, roleFromToken } from "./agreementApi";

const TEAL = "#0f9b8e";
const COLORS = { Draft: "default", Generated: "warning", Signed: "success", Cancelled: "error" };
const fmt = (v) => (v ? new Date(v).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }) : "");
const MAX = 15 * 1024 * 1024;

function UploadDialog({ agreement, onClose, onDone }) {
  const [method, setMethod] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = (e) => {
    const f = e.target.files?.[0];
    if (f && f.size > MAX) { setErr("The file is larger than 15 MB"); e.target.value = ""; return; }
    setErr(""); setFile(f || null);
  };
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const form = new FormData();
      form.append("method", method);
      form.append("file", file);
      await call(`/${agreement.id}/signed`, { method: "POST", form });
      onDone();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Upload signed agreement</DialogTitle>
      <DialogContent>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Typography variant="body2" sx={{ mb: 1 }}>How was it signed?</Typography>
        <RadioGroup value={method} onChange={(e) => setMethod(e.target.value)}>
          <FormControlLabel value="Physical" control={<Radio />} label="Signed on paper (client came to the office, or signed the printed copy)" />
          <FormControlLabel value="Uploaded" control={<Radio />} label="Client signed and sent it back (scan or photo)" />
        </RadioGroup>
        <Box sx={{ mt: 2 }}>
          <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={pick} />
          <Typography variant="caption" color="text.secondary" display="block">PDF, JPG or PNG, up to 15 MB.</Typography>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={{ textTransform: "none" }}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy || !method || !file} sx={{ textTransform: "none" }}>
          {busy ? <CircularProgress size={18} /> : "Save signed copy"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function CancelDialog({ agreement, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    setBusy(true); setErr("");
    try { await call(`/${agreement.id}/cancel`, { method: "POST", body: { reason } }); onDone(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Cancel {agreement.agreement_no}</DialogTitle>
      <DialogContent>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Typography variant="body2" sx={{ mb: 1.5 }}>A cancelled agreement stays in the record and cannot be used. You can then create a new one.</Typography>
        <TextField fullWidth multiline minRows={2} label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={{ textTransform: "none" }}>Keep it</Button>
        <Button color="error" variant="contained" onClick={submit} disabled={busy || reason.trim().length < 5} sx={{ textTransform: "none" }}>Cancel agreement</Button>
      </DialogActions>
    </Dialog>
  );
}

// invoice: the normalized row from the Approved Invoices table (needs id, invoice_number, customerName, grandTotal).
export default function AgreementPanel({ invoice, onClose }) {
  const [agreements, setAgreements] = useState([]);
  const [services, setServices] = useState([]);
  const [fallbackServices, setFallbackServices] = useState([]);
  const [unmappedServiceLineKeys, setUnmappedServiceLineKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [dlg, setDlg] = useState(null); // { type: 'form'|'upload'|'cancel'|'pick', agreement? }
  const [copiedId, setCopiedId] = useState(null);
  const [copiedKind, setCopiedKind] = useState("");
  const [publicLink, setPublicLink] = useState("");
  const [scanTarget, setScanTarget] = useState(null);
  const [opsSent, setOpsSent] = useState(false);
  const [opsSending, setOpsSending] = useState(false);
  const scanInputRef = useRef(null);
  const isChairman = roleFromToken() === "chairman";
  const isOpsSent = Boolean(invoice.sentToOps || opsSent);

  const load = useCallback(async () => {
    try {
      const [a, options] = await Promise.all([call(`?invoice_id=${invoice.id}`), call(`/services?invoice_id=${invoice.id}`)]);
      setAgreements(a.agreements || []);
      setServices(options.services || []);
      setFallbackServices(options.all_services || []);
      setUnmappedServiceLineKeys(options.unmapped_service_line_keys || []);
      setErr("");
    } catch (x) { setErr(x.message); }
    setLoading(false);
  }, [invoice.id]);
  useEffect(() => {
    let live = true;
    Promise.all([call(`?invoice_id=${invoice.id}`), call(`/services?invoice_id=${invoice.id}`)])
      .then(([a, options]) => {
        if (live) {
          setAgreements(a.agreements || []);
          setServices(options.services || []);
          setFallbackServices(options.all_services || []);
          setUnmappedServiceLineKeys(options.unmapped_service_line_keys || []);
          setErr("");
        }
      })
      .catch((x) => { if (live) setErr(x.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [invoice.id]);

  const act = async (fn) => { try { setErr(""); await fn(); } catch (e) { setErr(e.message); } };
  const sendToOps = async () => {
    setOpsSending(true);
    try {
      setErr("");
      const r = await fetch(`${API}/invoices/${invoice.id}/send-to-ops`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("vjc_invoice_auth")}` },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.success) throw new Error(d.message || `Send to Ops failed (HTTP ${r.status})`);
      setOpsSent(true);
      await load();
    } catch (e) { setErr(e.message); }
    finally { setOpsSending(false); }
  };
  const onScanFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !scanTarget) return;
    const form = new FormData();
    form.append("file", f);
    try { setErr(""); await call(`/${scanTarget}/scan`, { method: "POST", form }); await load(); }
    catch (x) { setErr(x.message); }
    setScanTarget(null);
  };
  const recreate = (a) => act(async () => { const v = await call(`/${a.id}/recreate`, { method: "POST" }); await load(); setDlg({ type: "form", agreement: v.agreement }); });
  const svcName = (k) => services.find((s) => s.service_key === k)?.name || k;
  const copyPublicLink = async (agreement, kind) => {
    const suffix = kind === "signed" ? "/signed-file" : "";
    const link = `${API}/agreements/public/${agreement.sign_token}${suffix}`;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable");
      await navigator.clipboard.writeText(link);
      setPublicLink("");
      setErr("");
      setCopiedId(agreement.id);
      setCopiedKind(kind);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setPublicLink(link);
      setErr("Could not copy the link. Copy it from the field below.");
    }
  };
  const btn = { textTransform: "none" };
  const invoiceForForm = [{ id: invoice.id, invoice_number: invoice.invoiceNo || invoice.id, total_amount: invoice.grandTotal }];
  const mappedServiceKeys = new Set(services.map((service) => service.service_key));
  const agreementHasServiceMismatch = (agreement) => !mappedServiceKeys.has(agreement.service_key)
    && !(agreement.fields?.manual_template_override
      && unmappedServiceLineKeys.includes(agreement.service_line_key));
  const hasServiceMismatch = agreements.some((agreement) =>
    agreement.status !== "Cancelled" && agreementHasServiceMismatch(agreement));

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Digital Agreement · {invoice.invoiceNo} · {invoice.customerName}</DialogTitle>
      <DialogContent dividers>
        {err && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {err}
            {publicLink && <TextField size="small" fullWidth value={publicLink} sx={{ mt: 1 }} slotProps={{ input: { readOnly: true } }} />}
          </Alert>
        )}
        {loading && <CircularProgress size={22} />}
        {!loading && agreements.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>No agreement yet for this invoice.</Typography>
        )}
        {!loading && services.length === 0 && unmappedServiceLineKeys.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            No agreement template is mapped to these invoice service lines. You can choose a template manually for an unmapped line; mapped lines still require their assigned template.
          </Alert>
        )}
        {!loading && services.length === 0 && unmappedServiceLineKeys.length === 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            No agreement template is mapped to this invoice’s service lines. Ask a chairman to review the service mappings.
          </Alert>
        )}
        {agreements.map((a) => {
          const serviceMismatch = agreementHasServiceMismatch(a);
          return (
          <Box key={a.id} sx={{ py: 1.25, borderTop: "1px solid #e0e0e0" }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography sx={{ fontWeight: 600 }}>{a.agreement_no || "Draft"}</Typography>
              <Chip size="small" label={a.status} color={COLORS[a.status] || "default"} />
              <Typography variant="body2" color="text.secondary">
                {svcName(a.service_key)} · {a.fields?.client_name || `Applicant ${Number(a.applicant_index || 0) + 1}`}
                {a.fields?.service_line_label ? ` · ${a.fields.service_line_label}` : ""}
              </Typography>
              {a.signed_at && <Typography variant="caption" color="text.secondary">signed {fmt(a.signed_at)} ({a.sign_method})</Typography>}
              {a.status === "Cancelled" && <Typography variant="caption" color="text.secondary">{a.cancel_reason}</Typography>}
            </Stack>
            {serviceMismatch && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                This saved agreement uses a template that is not mapped to this invoice's services. It is retained for history; do not use or share it. Create a new agreement with the mapped template.
              </Alert>
            )}
            <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, flexWrap: "wrap" }}>
              {a.status === "Draft" && !serviceMismatch && <Button size="small" variant="outlined" sx={btn} onClick={() => setDlg({ type: "form", agreement: a })}>Continue editing</Button>}
              {a.status !== "Draft" && a.status !== "Cancelled" && !serviceMismatch && (
                <>
                <Button size="small" variant="outlined" sx={btn} onClick={() => act(() => fetchFile(`/${a.id}/pdf`, { name: `${a.agreement_no}.pdf` }))}>Download to print</Button>
                {a.status === "Generated" && a.sign_token && !serviceMismatch && (
                  <Button size="small" variant="outlined" sx={btn}
                      onClick={() => copyPublicLink(a, "sign")}>
                    {copiedId === a.id && copiedKind === "sign" ? "Link copied" : "Copy signing link"}
                  </Button>
                )}
                </>
              )}
              {a.status === "Generated" && !serviceMismatch && (
                <Button size="small" variant="outlined" sx={btn}
                  onClick={() => { setScanTarget(a.id); scanInputRef.current?.click(); }}>
                  {a.scan_name ? "Replace bond paper scan" : "Upload bond paper scan"}
                </Button>
              )}
              {a.status === "Generated" && a.scan_name && (
                <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>scan: {a.scan_name}</Typography>
              )}
              {a.status === "Generated" && !serviceMismatch && <Button size="small" variant="contained" sx={btn} onClick={() => setDlg({ type: "upload", agreement: a })}>Upload signed copy</Button>}
              {a.status === "Signed" && !serviceMismatch && (
                <>
                  {a.sign_token && !serviceMismatch && (
                    <Button size="small" variant="outlined" sx={btn} onClick={() => copyPublicLink(a, "signed")}>
                      {copiedId === a.id && copiedKind === "signed" ? "Signed link copied" : "Copy signed agreement link"}
                    </Button>
                  )}
                  <Button size="small" variant="outlined" sx={btn} onClick={() => act(() => fetchFile(`/${a.id}/signed-file`, { name: a.signed_file_name || "signed.pdf" }))}>Download signed copy</Button>
                </>
              )}
              {a.status === "Signed" && (isOpsSent ? (
                <Chip size="small" color="success" variant="outlined" label="Sent to Ops" />
              ) : (
                <Button size="small" variant="contained" sx={{ ...btn, bgcolor: "#7b1fa2", "&:hover": { bgcolor: "#4a148c" } }} onClick={sendToOps} disabled={opsSending || hasServiceMismatch}>
                  {opsSending ? "Sending..." : hasServiceMismatch ? "Resolve agreement mismatch first" : "Send to Ops"}
                </Button>
              ))}
              {isChairman && (a.status === "Generated" || a.status === "Signed") && (
                <Button size="small" color="error" sx={btn} onClick={() => setDlg({ type: "cancel", agreement: a })}>Cancel</Button>
              )}
              {a.status === "Cancelled" && <Button size="small" variant="outlined" sx={btn} onClick={() => recreate(a)}>Create new from this</Button>}
            </Stack>
          </Box>
          );
        })}
        {agreements.some((a) => a.status === "Generated") && (
          <Alert severity="warning" sx={{ mt: 1 }}>Not signed yet. Copy the token link to let the client sign online, or upload a signed copy. A case officer can be assigned after signature.</Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} sx={btn}>Close</Button>
        {!loading && services.length > 0 && (
          <Button variant="contained" onClick={() => setDlg({ type: "pick" })}
            sx={{ ...btn, bgcolor: TEAL, "&:hover": { bgcolor: "#095a54" } }}>
            Create Agreement
          </Button>
        )}
        {!loading && unmappedServiceLineKeys.length > 0 && (
          <Button variant="outlined" onClick={() => setDlg({ type: "form", allowUnmappedTemplate: true })}
            sx={btn}>
            Choose template manually
          </Button>
        )}
      </DialogActions>

      {dlg?.type === "pick" && (
        <Dialog open onClose={() => setDlg(null)} maxWidth="xs" fullWidth>
          <DialogTitle>Choose the agreement</DialogTitle>
          <DialogContent>
            <Stack spacing={1} sx={{ pt: 1 }}>
              {services.map((s) => (
                <Button key={s.service_key} variant="outlined" sx={btn} onClick={() => setDlg({ type: "form", serviceKey: s.service_key })}>{s.name}</Button>
              ))}
            </Stack>
          </DialogContent>
        </Dialog>
      )}
      {dlg?.type === "form" && (
        <AgreementDialog
          lead={{ lead_name: invoice.customerName }}
          invoices={invoiceForForm}
          services={dlg.allowUnmappedTemplate ? fallbackServices : services}
          agreementId={dlg.agreement?.id}
          serviceKeyHint={dlg.agreement?.service_key || dlg.serviceKey}
          invoiceIdHint={invoice.id}
          allowUnmappedTemplate={Boolean(dlg.allowUnmappedTemplate)}
          onClose={() => setDlg(null)}
          onChanged={load}
        />
      )}
      <input ref={scanInputRef} type="file" accept="application/pdf,image/jpeg,image/png" style={{ display: "none" }} onChange={onScanFile} />

      {dlg?.type === "upload" && <UploadDialog agreement={dlg.agreement} onClose={() => setDlg(null)} onDone={() => { setDlg(null); load(); }} />}
      {dlg?.type === "cancel" && <CancelDialog agreement={dlg.agreement} onClose={() => setDlg(null)} onDone={() => { setDlg(null); load(); }} />}
    </Dialog>
  );
}
