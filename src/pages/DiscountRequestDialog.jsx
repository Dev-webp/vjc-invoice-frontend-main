import { useState, useEffect } from "react";
import {
  Dialog, Box, Typography, TextField, MenuItem, Button,
  IconButton, CircularProgress, Checkbox, FormControlLabel,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

const API = import.meta.env.VITE_API_URL || import.meta.env.VITE_INVOICE_API_URL || "https://invoice.vjcoverseas.com/api";
const TEAL = "#0f9b8e";

const STATES = "Andhra Pradesh,Assam,Bihar,Chhattisgarh,Delhi,Goa,Gujarat,Haryana,Himachal Pradesh,Jharkhand,Karnataka,Kerala,Madhya Pradesh,Maharashtra,Odisha,Punjab,Rajasthan,Tamil Nadu,Telangana,Uttar Pradesh,Uttarakhand,West Bengal".split(",");
const VALIDITIES = [6, 12, 24, 48, 72];
const APPLICANT_TYPES = ["Main Applicant", "Spouse", "Child", "Dependent", "Parent", "Other"];
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const money = (paise) => inr((paise || 0) / 100);
const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem("vjc_invoice_auth")}` });

// Additional fee: fixed management amounts (Service Master). No GST, no discount.
const ADDON_FIELDS = [
  ["insurance", "Insurance", "addon_insurance"],
  ["vendor_visa", "Vendor/Visa fee", "addon_vendor_visa"],
  ["dummy_tickets", "Dummy tickets", "addon_dummy_tickets"],
];

const F = ({ label, required, error, hint, children, full }) => (
  <Box sx={{ gridColumn: full ? "1 / -1" : "auto" }}>
    <Typography sx={{ fontSize: 13, fontWeight: 600, color: "#374151", mb: 0.5 }}>
      {label}{required && <span style={{ color: "#d32f2f" }}> *</span>}
    </Typography>
    {children}
    {hint && <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.3 }}>{hint}</Typography>}
    {error && <Typography variant="caption" color="error" display="block" sx={{ mt: 0.3 }}>{error}</Typography>}
  </Box>
);

const CARD = { bgcolor: "#fff", border: "1px solid #e3e8ef", borderRadius: 2, p: 2.5, mb: 2 };
const SOFT = { bgcolor: "#f7f9fc", border: "1px solid #e3e8ef", borderRadius: 2, p: 2 };

const Card = ({ n, title, hint, children }) => (
  <Box sx={CARD}>
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, mb: hint ? 0.5 : 2 }}>
      <Box sx={{ width: 26, height: 26, borderRadius: "50%", bgcolor: TEAL, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{n}</Box>
      <Typography sx={{ fontSize: 16, fontWeight: 700, color: "#1f2937" }}>{title}</Typography>
    </Box>
    {hint && <Typography variant="body2" color="text.secondary" sx={{ mb: 2, ml: 4.4 }}>{hint}</Typography>}
    {children}
  </Box>
);

const Stat = ({ label, value }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
    <Typography sx={{ fontSize: 15, fontWeight: 600, color: "#1f2937" }}>{value}</Typography>
  </Box>
);

const grid = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: "14px 16px" };

export default function DiscountRequestDialog({ open, onClose, lead, onSuccess }) {
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [mode, setMode] = useState("new");
  const [cid, setCid] = useState("");
  const [cust, setCust] = useState({ type: "Individual", status: "Active", name: "", service: "", phone: "", email: "", gstin: "", city: "", address: "", state: "" });
  const [itemId, setItemId] = useState("");
  const [primaryApplicantType, setPrimaryApplicantType] = useState("Main Applicant");
  const [primaryQuantity, setPrimaryQuantity] = useState(1);
  const [otherServiceLines, setOtherServiceLines] = useState([]);
  const [discountPct, setDiscountPct] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [reason, setReason] = useState("");
  const [validity, setValidity] = useState(24);
  const [preview, setPreview] = useState(null);
  const [pax, setPax] = useState([{ name: lead?.lead_name || "" }]);
  const [additionalServices, setAdditionalServices] = useState([]);
  const [addons, setAddons] = useState({ insurance: false, vendor_visa: false, dummy_tickets: false });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const setC = (k) => (e) => setCust((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (!open) return;
    fetch(`${API}/customers?limit=500`, { headers: authHeader() })
      .then((r) => r.json()).then((d) => setCustomers(d.customers || [])).catch(() => {});
    fetch(`${API}/items?limit=500`, { headers: authHeader() })
      .then((r) => r.json())
      .then((d) => setServices((d.items || []).filter((s) =>
        s.active !== false && s.status !== "Inactive" && s.service_name
      )))
      .catch(() => {});
    setCust({
      type: "Individual", status: "Active",
      name: lead?.lead_name || "", service: lead?.service_type || "",
      phone: lead?.contact_number || "", email: lead?.email || "",
      gstin: "", city: "", address: "", state: "",
    });
    setItemId(""); setPrimaryApplicantType("Main Applicant"); setPrimaryQuantity(1); setOtherServiceLines([]);
    setDiscountPct("0"); setDiscountAmount("0"); setReason(""); setValidity(24);
    setPax([{ name: lead?.lead_name || "" }]);
    setAdditionalServices([]);
    setAddons({ insurance: false, vendor_visa: false, dummy_tickets: false });
    setErrors({}); setMode("new"); setCid(""); setPreview(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Auto-pick existing customer linked to this lead / same phone
  useEffect(() => {
    if (!open || !customers.length) return;
    const ex = customers.find((c) => Number(c.lead_id) === Number(lead?.id))
      || customers.find((c) => String(c.phone || "").slice(-10) === String(lead?.contact_number || "").slice(-10));
    if (ex) { setMode("existing"); setCid(ex.id); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, open]);

  // Server-side price preview whenever the service or either discount input changes
  useEffect(() => {
    if (!itemId || primaryQuantity !== 1) return;
    const t = setTimeout(() => {
      fetch(`${API}/items/${itemId}/price?discount_amount=${encodeURIComponent(discountAmount || 0)}`, { headers: authHeader() })
        .then((r) => r.json())
        .then((d) => setPreview(d.success ? d : null))
        .catch(() => setPreview(null));
    }, 250);
    return () => clearTimeout(t);
  }, [itemId, discountAmount, primaryQuantity]);

  const activeCustomer = mode === "existing" ? customers.find((c) => String(c.id) === String(cid)) : null;
  const selService = services.find((s) => String(s.id) === String(itemId));
  const primaryFee = Number(selService?.price || 0) * primaryQuantity;
  const serviceLinesTotalPaise = otherServiceLines.reduce((sum, line) => {
    const service = services.find((row) => String(row.id) === String(line.itemId));
    return sum + Math.round((Number(service?.price || 0) * Number(line.quantity || 0)) * 100);
  }, 0);

  const updateDiscountPercent = (value) => {
    setDiscountPct(value);
    const pct = parseFloat(value);
    const fee = primaryFee;
    if (Number.isFinite(pct) && fee > 0) {
      setDiscountAmount((fee * pct / 100).toFixed(2));
    } else {
      setDiscountAmount("0");
    }
  };

  const updateDiscountAmount = (value) => {
    setDiscountAmount(value);
    const amount = parseFloat(value);
    const fee = primaryFee;
    if (Number.isFinite(amount) && fee > 0) {
      setDiscountPct(((amount / fee) * 100).toFixed(2));
    } else {
      setDiscountPct("0");
    }
  };

  // Local fallback totals when the price-preview endpoint is unavailable.
  // Server preview (preview.*) always wins when present.
  const local = (() => {
    const fee = primaryFee;
    const pct = Math.min(Math.max(parseFloat(discountPct) || 0, 0), 100);
    const rate = (preview?.item?.gst_rate_bp ?? selService?.gst_rate_bp ?? 1800) / 100;
    const mode = preview?.item?.price_mode || selService?.price_mode || "exclusive";
    const enteredAmount = parseFloat(discountAmount || 0);
    const disc = Number.isFinite(enteredAmount) ? Math.min(Math.max(enteredAmount, 0), fee) : 0;
    let base, gst, payable;
    if (mode === "inclusive") {
      const gross = fee - disc;
      base = gross / (1 + rate / 100); gst = gross - base; payable = gross;
    } else {
      base = fee - disc; gst = base * rate / 100; payable = base + gst;
    }
    return { fee, pct, rate, mode, disc, base, gst, payable };
  })();
  const additionalPaise = additionalServices.reduce((sum, line) => (
    sum + Math.round((Number(line.amount) || 0) * 100)
  ), 0);
  const taxableAdditionalPaise = additionalPaise + serviceLinesTotalPaise;
  // Ticked Additional fee lines (no GST, no discount), amounts from Service Master.
  const addonLines = ADDON_FIELDS
    .filter(([key]) => addons[key])
    .map(([key, label, field]) => ({ key, description: label, amount: Number(selService?.[field] || 0) }))
    .filter((line) => line.amount > 0);
  const passThroughPaise = addonLines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const pricingMode = preview?.item?.price_mode || selService?.price_mode || "exclusive";
  const rateBp = Number(preview?.item?.gst_rate_bp ?? selService?.gst_rate_bp ?? 1800);
  const coreBasePaise = Number(preview?.base_paise ?? Math.round(local.base * 100));
  const coreGstPaise = Number(preview?.gst_paise ?? Math.round(local.gst * 100));
  const corePayablePaise = Number(preview?.payable_paise ?? Math.round(local.payable * 100));
  const additionalBasePaise = pricingMode === "inclusive"
    ? Math.round((taxableAdditionalPaise * 10000) / (10000 + rateBp))
    : taxableAdditionalPaise;
  const additionalGstPaise = taxableAdditionalPaise - additionalBasePaise;
  const invoiceBasePaise = coreBasePaise + additionalBasePaise;
  const invoiceGstPaise = pricingMode === "inclusive"
    ? coreGstPaise + additionalGstPaise
    : Math.round((invoiceBasePaise * rateBp) / 10000);
  const invoicePayablePaise = (
    (pricingMode === "inclusive" ? corePayablePaise + taxableAdditionalPaise : invoiceBasePaise + invoiceGstPaise)
    + passThroughPaise
  );

  const validate = () => {
    const e = {};
    if (mode === "new") {
      if (!cust.name?.trim()) e.cName = "Customer name is required";
      if (!cust.service) e.cService = "Service type is required";
      if (!cust.phone?.trim()) e.cPhone = "Phone is required";
      if (cust.type === "Business" && !cust.gstin?.trim()) e.cGstin = "GST number is required for Business";
      if (!cust.state) e.cState = "State is required";
    } else if (!activeCustomer) e.cid = "Choose a client";
    if (!itemId) e.itemId = "Service type is required";
    if (!Number.isInteger(Number(primaryQuantity)) || Number(primaryQuantity) < 1 || Number(primaryQuantity) > 100) {
      e.serviceLines = "Applicant quantity must be between 1 and 100";
    }
    if (otherServiceLines.some((line) => {
      const quantity = Number(line.quantity);
      return !line.itemId || !Number.isInteger(quantity) || quantity < 1 || quantity > 100;
    })) {
      e.serviceLines = "Choose a service and a quantity from 1 to 100 for every service line";
    }
    const p = parseFloat(discountPct || 0);
    const a = parseFloat(discountAmount || 0);
    if (!Number.isFinite(p) || p < 0 || p > 100) e.disc = "Discount must be 0 to 100";
    if (!Number.isFinite(a) || a < 0) e.disc = "Discount amount must be zero or more";
    if (p <= 0 && a <= 0) e.disc = "Enter a discount percentage or amount";
    if (a > primaryFee) e.disc = "Discount amount cannot exceed the primary service total";
    if (!reason?.trim()) e.reason = "Reason is required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      let customerId = activeCustomer?.id;
      if (mode === "new") {
        const res = await fetch(`${API}/customers`, {
          method: "POST", headers: { "Content-Type": "application/json", ...authHeader() },
          body: JSON.stringify({
            name: cust.name.trim(), phone: cust.phone.trim(), email: cust.email?.trim() || null,
            type: cust.type, status: cust.status, service_type: cust.service || null,
            gstin: cust.gstin?.trim() || null, address: cust.address?.trim() || null,
            city: cust.city?.trim() || null, state: cust.state || null, lead_id: lead?.id || null,
          }),
        });
        const d = await res.json();
        if (!d.success) throw new Error(d.message || "Could not save customer");
        customerId = d.customer.id;
      }

      // requested_discount is in RUPEES on the backend
      const discountRupees = Number(discountAmount || 0);

      const res = await fetch(`${API}/discount-requests`, {
        method: "POST", headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({
          lead_id: lead?.id || null,
          item_id: itemId,
          service_lines: [
            { item_id: itemId, applicant_type: primaryApplicantType, quantity: Number(primaryQuantity) },
            ...otherServiceLines.map((line) => ({
              item_id: line.itemId,
              applicant_type: line.applicantType,
              quantity: Number(line.quantity),
            })),
          ],
          customer_id: customerId,
          requested_discount: discountRupees,
          reason: reason.trim(),
          validity_hours: Number(validity),
          pax: pax.map((traveler) => ({ name: traveler.name })),
          additional_services: additionalServices
            .filter((line) => line.description || line.amount)
            .map((line) => ({ description: line.description, amount: Number(line.amount || 0) })),
          pass_through_expenses: addonLines
            .map((line) => ({ description: line.description, amount: line.amount })),
        }),
      });
      const d = await res.json();
      if (!d.success) throw new Error(d.message || "Discount request failed");
      alert("✅ Discount request submitted for approval.");
      onSuccess?.();
      onClose?.();
    } catch (err) {
      alert("❌ " + err.message);
    } finally {
      setBusy(false);
    }
  };

  // Still-needed checklist shown in the summary panel (mirrors validate()).
  const missing = [];
  if (mode === "existing" && !activeCustomer) missing.push("Choose a client");
  if (mode === "new") {
    if (!cust.name?.trim()) missing.push("Client name");
    if (!cust.service) missing.push("Client service type");
    if (!cust.phone?.trim()) missing.push("Phone");
    if (cust.type === "Business" && !cust.gstin?.trim()) missing.push("GST number (business)");
    if (!cust.state) missing.push("State");
  }
  if (!itemId) missing.push("Primary service");
  if (!(parseFloat(discountPct || 0) > 0 || parseFloat(discountAmount || 0) > 0)) missing.push("Discount");
  if (!reason?.trim()) missing.push("Reason for discount");

  const clientName = mode === "existing" ? (activeCustomer?.name || "—") : (cust.name || "Not set");
  const lockedClient = mode === "existing";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth
      PaperProps={{ sx: { borderRadius: 3, maxHeight: "94vh", bgcolor: "#f4f6fa" } }}>
      {/* Header */}
      <Box sx={{ bgcolor: "#fff", px: 3, py: 2, display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e3e8ef" }}>
        <Box>
          <Typography sx={{ fontSize: 20, fontWeight: 700, color: "#1f2937" }}>Request discount approval</Typography>
          <Typography variant="body2" color="text.secondary">
            Lead: {lead?.lead_name || "—"} · Fill the 4 steps below, then send for approval.
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close"><CloseIcon /></IconButton>
      </Box>

      <Box sx={{ display: "flex", gap: 2.5, p: 3, overflowY: "auto", alignItems: "flex-start" }}>
        {/* Left: the four steps */}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Card n="1" title="Client" hint="Pick an existing client, or enter a new one. Existing clients are locked.">
            <F label="Client" required error={errors.cid}>
              <TextField select fullWidth size="small" value={mode === "existing" ? cid : "__new"}
                onChange={(e) => {
                  if (e.target.value === "__new") { setMode("new"); setCid(""); }
                  else { setMode("existing"); setCid(e.target.value); }
                }}
                SelectProps={{ displayEmpty: true }}>
                <MenuItem value="__new">＋ New client</MenuItem>
                {customers.map((c) => (
                  <MenuItem key={c.id} value={c.id}>{c.customer_id} · {c.name}</MenuItem>
                ))}
              </TextField>
            </F>
            {lockedClient && (
              <Box sx={{ ...SOFT, mt: 2, display: "flex", alignItems: "center", gap: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  Saved client. Details below are read-only.
                </Typography>
              </Box>
            )}
            <Box sx={{ ...grid, mt: 2 }}>
              <F label="Client type">
                <TextField select fullWidth size="small" value={cust.type} onChange={setC("type")} disabled={lockedClient}>
                  <MenuItem value="Individual">Individual</MenuItem>
                  <MenuItem value="Business">Business</MenuItem>
                </TextField>
              </F>
              <F label="Status">
                <TextField select fullWidth size="small" value={cust.status} onChange={setC("status")} disabled={lockedClient}>
                  <MenuItem value="Active">Active</MenuItem>
                  <MenuItem value="Inactive">Inactive</MenuItem>
                </TextField>
              </F>
              <F label="Client name" required error={errors.cName}>
                <TextField fullWidth size="small" value={cust.name} onChange={setC("name")} disabled={lockedClient} />
              </F>
              <F label="Service type (interest)" required error={errors.cService}>
                <TextField select fullWidth size="small" value={cust.service} onChange={setC("service")} disabled={lockedClient}
                  SelectProps={{ displayEmpty: true }}>
                  <MenuItem value="" disabled><em>Select service</em></MenuItem>
                  {services.map((s) => <MenuItem key={s.id} value={s.service_name}>{s.service_name}</MenuItem>)}
                </TextField>
              </F>
              <F label="Phone" required error={errors.cPhone}>
                <TextField fullWidth size="small" value={cust.phone} onChange={setC("phone")} disabled={lockedClient} placeholder="10-digit mobile" />
              </F>
              <F label="Email">
                <TextField fullWidth size="small" value={cust.email} onChange={setC("email")} disabled={lockedClient} />
              </F>
              <F label="GST number" required={cust.type === "Business"} error={errors.cGstin}
                hint={cust.type === "Business" ? "Required for business clients" : "Optional for individuals"}>
                <TextField fullWidth size="small" value={cust.gstin} onChange={setC("gstin")} disabled={lockedClient} />
              </F>
              <F label="City">
                <TextField fullWidth size="small" value={cust.city} onChange={setC("city")} disabled={lockedClient} />
              </F>
              <F label="Address" full>
                <TextField fullWidth size="small" value={cust.address} onChange={setC("address")} disabled={lockedClient} />
              </F>
              <F label="State" required error={errors.cState}>
                <TextField select fullWidth size="small" value={cust.state} onChange={setC("state")} disabled={lockedClient}
                  SelectProps={{ displayEmpty: true }}>
                  <MenuItem value="" disabled><em>Select state</em></MenuItem>
                  {STATES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </TextField>
              </F>
            </Box>
          </Card>

          <Card n="2" title="Service and discount" hint="The discount applies only to the primary service. Other services are added at full catalog price.">
            <Box sx={grid}>
              <F label="Primary service" required error={errors.itemId}>
                <TextField select fullWidth size="small" value={itemId}
                  onChange={(e) => {
                    setItemId(e.target.value);
                    setDiscountPct("0");
                    setDiscountAmount("0");
                    setPreview(null);
                  }}
                  SelectProps={{ displayEmpty: true }}>
                  <MenuItem value="" disabled><em>Select a service</em></MenuItem>
                  {services.map((s) => (
                    <MenuItem key={s.id} value={s.id}>{s.service_name}{s.price ? ` — ${inr(s.price)}` : ""}</MenuItem>
                  ))}
                </TextField>
              </F>
              <F label="Applicant type">
                <TextField select fullWidth size="small" value={primaryApplicantType}
                  onChange={(e) => setPrimaryApplicantType(e.target.value)}>
                  {APPLICANT_TYPES.map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}
                </TextField>
              </F>
              <F label="Applicants (quantity)">
                <TextField fullWidth size="small" type="number" value={primaryQuantity}
                  onChange={(e) => {
                    const quantity = Number(e.target.value);
                    setPrimaryQuantity(quantity);
                    setPreview(null);
                    const amount = parseFloat(discountAmount || 0);
                    const fee = Number(selService?.price || 0) * quantity;
                    setDiscountPct(Number.isFinite(amount) && fee > 0 ? ((amount / fee) * 100).toFixed(2) : "0");
                  }}
                  inputProps={{ min: 1, max: 100, step: 1 }} />
              </F>
              <F label="Discount validity" required>
                <TextField select fullWidth size="small" value={validity} onChange={(e) => setValidity(e.target.value)}>
                  {VALIDITIES.map((h) => <MenuItem key={h} value={h}>{h} hours after approval</MenuItem>)}
                </TextField>
              </F>
              <F label="Discount (%)" required error={errors.disc}>
                <TextField fullWidth size="small" type="number" value={discountPct}
                  onChange={(e) => updateDiscountPercent(e.target.value)}
                  placeholder="0" inputProps={{ min: 0, max: 100, step: 0.5 }} />
              </F>
              <F label="Discount amount (₹)" required error={errors.disc}>
                <TextField fullWidth size="small" type="number" value={discountAmount}
                  onChange={(e) => updateDiscountAmount(e.target.value)}
                  placeholder="0" inputProps={{ min: 0, step: 0.01 }} />
              </F>
              <F label="Reason for discount" required error={errors.reason} full>
                <TextField fullWidth size="small" multiline minRows={2} value={reason} onChange={(e) => setReason(e.target.value)}
                  placeholder="Why is this discount being requested?" />
              </F>
            </Box>

            <Box sx={{ ...SOFT, mt: 2.5, display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 2 }}>
              <Stat label="Unit fee" value={selService?.price ? inr(selService.price) : "—"} />
              <Stat label="Primary total" value={primaryFee ? inr(primaryFee) : "—"} />
              <Stat label="Discount applied" value={preview ? `− ${preview.discount}` : `− ${inr(local.disc)}`} />
            </Box>

            <Box sx={{ mt: 2.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: "#1f2937" }}>Other services (optional)</Typography>
                <Button size="small" onClick={() => setOtherServiceLines((rows) => [
                  ...rows, { itemId: "", applicantType: "Spouse", quantity: 1 },
                ])}>+ Add service</Button>
              </Box>
              {otherServiceLines.length === 0 && (
                <Typography variant="body2" color="text.secondary">No other services added.</Typography>
              )}
              {otherServiceLines.map((line, index) => {
                const service = services.find((row) => String(row.id) === String(line.itemId));
                const amount = Number(service?.price || 0) * Number(line.quantity || 0);
                return (
                  <Box key={index} sx={{ display: "grid", gridTemplateColumns: "minmax(160px, 2fr) minmax(120px, 1fr) 90px 110px 110px 36px", gap: 1, mb: 1, alignItems: "center" }}>
                    <TextField select size="small" label="Service" value={line.itemId}
                      onChange={(e) => setOtherServiceLines((rows) => rows.map((row, i) => i === index ? { ...row, itemId: e.target.value } : row))}>
                      <MenuItem value=""><em>Select a service</em></MenuItem>
                      {services.map((row) => <MenuItem key={row.id} value={row.id}>{row.service_name}</MenuItem>)}
                    </TextField>
                    <TextField select size="small" label="Applicant" value={line.applicantType}
                      onChange={(e) => setOtherServiceLines((rows) => rows.map((row, i) => i === index ? { ...row, applicantType: e.target.value } : row))}>
                      {APPLICANT_TYPES.map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}
                    </TextField>
                    <TextField size="small" type="number" label="Qty" value={line.quantity}
                      onChange={(e) => setOtherServiceLines((rows) => rows.map((row, i) => i === index ? { ...row, quantity: e.target.value } : row))}
                      inputProps={{ min: 1, max: 100, step: 1 }} />
                    <TextField size="small" label="Unit fee" value={service?.price ? inr(service.price) : "—"} disabled />
                    <TextField size="small" label="Amount" value={amount ? inr(amount) : "—"} disabled />
                    <IconButton size="small" aria-label="Remove service"
                      onClick={() => setOtherServiceLines((rows) => rows.filter((_, i) => i !== index))}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Box>
                );
              })}
              {errors.serviceLines && <Typography variant="caption" color="error">{errors.serviceLines}</Typography>}
            </Box>
          </Card>

          <Card n="3" title="Travelers and extra charges" hint="Travelers appear on the request. Extras are optional.">
            <Box sx={{ mb: 2.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: "#1f2937" }}>Travelers</Typography>
                <Button size="small" onClick={() => setPax((rows) => [...rows, { name: "" }])}>+ Add traveler</Button>
              </Box>
              {pax.map((traveler, index) => (
                <Box key={index} sx={{ display: "grid", gridTemplateColumns: "1fr 36px", gap: 1, mb: 1 }}>
                  <TextField size="small" placeholder={`Traveler ${index + 1} name`} value={traveler.name}
                    onChange={(e) => setPax((rows) => rows.map((row, i) => i === index ? { ...row, name: e.target.value } : row))} />
                  <IconButton size="small" aria-label="Remove traveler" onClick={() => setPax((rows) => rows.filter((_, i) => i !== index))}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              ))}
            </Box>

            <Box sx={{ mb: 2.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: "#1f2937" }}>Other taxable charges (GST applies)</Typography>
                <Button size="small" onClick={() => setAdditionalServices((rows) => [...rows, { description: "", amount: "" }])}>
                  + Add charge
                </Button>
              </Box>
              {additionalServices.length === 0 && <Typography variant="body2" color="text.secondary">None added.</Typography>}
              {additionalServices.map((line, index) => (
                <Box key={index} sx={{ display: "grid", gridTemplateColumns: "1fr 150px 36px", gap: 1, mb: 1 }}>
                  <TextField size="small" placeholder="Description" value={line.description}
                    onChange={(e) => setAdditionalServices((rows) => rows.map((row, i) => i === index ? { ...row, description: e.target.value } : row))} />
                  <TextField size="small" type="number" placeholder="Amount (₹)" value={line.amount}
                    onChange={(e) => setAdditionalServices((rows) => rows.map((row, i) => i === index ? { ...row, amount: e.target.value } : row))} />
                  <IconButton size="small" aria-label="Remove charge" onClick={() => setAdditionalServices((rows) => rows.filter((_, i) => i !== index))}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              ))}
            </Box>

            <Box>
              <Typography sx={{ fontSize: 14, fontWeight: 700, color: "#1f2937", mb: 0.3 }}>Additional fee</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Tick only what this client needs. Added at the end with no GST and no discount.
              </Typography>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 1.5 }}>
                {ADDON_FIELDS.map(([key, label, field]) => {
                  const amount = Number(selService?.[field] || 0);
                  const disabled = !itemId || amount <= 0;
                  return (
                    <Box key={key} sx={{
                      border: "1px solid", borderColor: addons[key] ? TEAL : "#e3e8ef", borderRadius: 2, p: 1.5,
                      bgcolor: addons[key] ? "#eefaf8" : "#fff", opacity: disabled ? 0.6 : 1,
                    }}>
                      <FormControlLabel sx={{ m: 0, width: "100%" }}
                        control={<Checkbox size="small" checked={!!addons[key]} disabled={disabled}
                          onChange={(e) => setAddons((a) => ({ ...a, [key]: e.target.checked }))} />}
                        label={<Typography sx={{ fontSize: 14, fontWeight: 600 }}>{label}</Typography>} />
                      <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
                        {!itemId ? "Select a service first" : amount > 0 ? inr(amount) : "Not set in Service Master"}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </Card>

          <Card n="4" title="Price breakdown" hint={`${local.mode === "inclusive" ? "GST included in fee" : "GST added on top"} at ${preview ? preview.item.gst_rate_bp / 100 : local.rate}%. Discount applies to the primary service only.`}>
            <Box sx={{ ...grid, gap: "10px 16px" }}>
              <Stat label="Standard fee" value={preview ? preview.fee : inr(local.fee)} />
              <Stat label={`Discount (${local.pct}%)`} value={preview ? `− ${preview.discount}` : `− ${inr(local.disc)}`} />
              <Stat label="Taxable value" value={money(invoiceBasePaise)} />
              <Stat label="GST amount" value={money(invoiceGstPaise)} />
              <Stat label="Other services (catalog)" value={money(serviceLinesTotalPaise)} />
              <Stat label="Other taxable charges" value={money(additionalPaise)} />
              <Stat label="Additional fee (no GST)" value={money(passThroughPaise)} />
              <Stat label="Paid so far" value="₹0" />
            </Box>
          </Card>
        </Box>

        {/* Right: summary that stays visible */}
        <Box sx={{ width: 300, flexShrink: 0, position: "sticky", top: 8 }}>
          <Box sx={{ bgcolor: "#fff", border: "1px solid #e3e8ef", borderRadius: 2, p: 2.5 }}>
            <Typography variant="body2" color="text.secondary">Customer will pay</Typography>
            <Typography sx={{ fontSize: 28, fontWeight: 700, color: "#1f2937", mb: 1.5 }}>{money(invoicePayablePaise)}</Typography>
            {[
              ["Client", clientName],
              ["Service", selService?.service_name || "Not set"],
              ["Applicants", `${primaryQuantity || 0} + ${Math.max(pax.filter((t) => t.name.trim()).length, 0)} named`],
              ["Discount", preview ? `− ${preview.discount}` : `− ${inr(local.disc)}`],
              ["Valid for", `${validity} hours after approval`],
            ].map(([l, v]) => (
              <Box key={l} sx={{ display: "flex", justifyContent: "space-between", gap: 1, py: 0.7, borderTop: "1px solid #f0f2f6" }}>
                <Typography variant="body2" color="text.secondary">{l}</Typography>
                <Typography variant="body2" fontWeight={600} sx={{ textAlign: "right", overflowWrap: "anywhere" }}>{v}</Typography>
              </Box>
            ))}
          </Box>

          <Box sx={{ bgcolor: missing.length ? "#fff8e6" : "#eefaf8", border: "1px solid #e3e8ef", borderRadius: 2, p: 2, mt: 2 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, mb: 0.5 }}>
              {missing.length ? "Still needed" : "Ready to send"}
            </Typography>
            {missing.length
              ? missing.map((item) => <Typography key={item} variant="body2">• {item}</Typography>)
              : <Typography variant="body2" color="text.secondary">All required details are filled in.</Typography>}
          </Box>
        </Box>
      </Box>

      {/* Footer */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1.5, px: 3, py: 2, bgcolor: "#fff", borderTop: "1px solid #e3e8ef" }}>
        <Typography variant="body2" color="text.secondary">Approval is needed before the sale can be created.</Typography>
        <Box sx={{ display: "flex", gap: 1.5 }}>
          <Button variant="outlined" onClick={onClose} disabled={busy} sx={{ px: 3 }}>Cancel</Button>
          <Button variant="contained" onClick={submit} disabled={busy}
            sx={{ bgcolor: TEAL, "&:hover": { bgcolor: "#0c8276" }, px: 3 }}>
            {busy ? <CircularProgress size={18} color="inherit" /> : "Send for approval"}
          </Button>
        </Box>
      </Box>
    </Dialog>
  );
}
