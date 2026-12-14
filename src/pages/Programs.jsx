import { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import {
  Box, Typography, TextField, Button, MenuItem, Select, FormControl,
  InputLabel, Dialog, DialogTitle, DialogContent,
  DialogActions, Chip, Pagination, Alert, Divider,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper,
  IconButton, Tooltip, Grid, Card, CardContent, Skeleton,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import SchoolIcon from "@mui/icons-material/School";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import PaymentsIcon from "@mui/icons-material/Payments";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import TuneIcon from "@mui/icons-material/Tune";
import { UI, EmptyState } from "../components/ui.jsx";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "https://invoice.vjcoverseas.com/api",
});
API.interceptors.request.use((config) => {
  const token = localStorage.getItem("vjc_invoice_auth");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const LEVELS = ["Bachelor","Master","PhD","PG Diploma","UG Diploma","Foundation","ESL Program","Short Term Programs","Twinning Programmes (PG)","UG+PG (Accelerated) Degree"];
const SORTS = [
  ["tuition_asc", "Tuition Fee (Low to High)"],
  ["tuition_desc", "Tuition Fee (High to Low)"],
  ["name", "Name (A–Z)"],
  ["country", "Country"],
  ["university", "University"],
  ["newest", "Recently Updated"],
];
const FEE_RANGES = [[0,1000],[1001,5000],[5001,10000],[10001,20000],[20001,35000],[35001,null]];
const MAX_COMPARE = 4;

const CURRENCY_SYMBOLS = { USD: "US$", AUD: "A$", INR: "₹", GBP: "£", EUR: "€", CAD: "C$", NZD: "NZ$" };
const money = (n, cur) => {
  if (n == null) return "—";
  const sym = CURRENCY_SYMBOLS[cur] || (cur ? `${cur} ` : "");
  return `${sym}${Number(n).toLocaleString("en-IN")}`;
};
const dash = (n) => (n == null || n === "" ? "—" : n);

const LEVEL_COLORS = {
  Bachelor: ["#E3EEFB", UI.blue],
  Master: ["#E2F4F0", UI.teal],
  PhD: ["#F3E8FD", "#6B21A8"],
  "PG Diploma": ["#FFF0D9", "#7A4000"],
  "UG Diploma": ["#FFF0D9", "#7A4000"],
};
const levelColors = (l) => LEVEL_COLORS[l] || ["#EDF0F4", "#3D4A5C"];

const EMPTY_FILTERS = {
  q: "", country: "", university: "", level: "", intake: "",
  minFee: "", maxFee: "", ielts: "", toefl: "", pte: "", duolingo: "", gpa: "",
  durationMin: "", durationMax: "", sort: "tuition_asc",
};
const FILTER_KEYS = Object.keys(EMPTY_FILTERS).filter((k) => k !== "sort");
const activeFilterCount = (f) => FILTER_KEYS.filter((k) => f[k] !== "").length;

// ─── Small pieces ───────────────────────────────────────────────────────────
function LevelChip({ level }) {
  const [bg, fg] = levelColors(level);
  return (
    <Chip size="small" label={level || "—"}
      sx={{ bgcolor: bg, color: fg, fontWeight: 700, height: 24, fontSize: 12 }} />
  );
}

function Spec({ icon, label, value }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
      <Box sx={{ color: UI.muted, display: "flex", alignItems: "center" }}>{icon}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" sx={{ color: UI.muted, display: "block", lineHeight: 1.2 }}>{label}</Typography>
        <Typography variant="body2" fontWeight={600} sx={{ lineHeight: 1.3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {value}
        </Typography>
      </Box>
    </Box>
  );
}

function ProgramCard({ p, selected, onToggleCompare, onEdit, isChairman }) {
  return (
    <Card sx={{
      height: "100%", display: "flex", flexDirection: "column",
      borderRadius: "12px", border: `1px solid ${UI.border}`,
      transition: "box-shadow .2s ease, transform .2s ease, border-color .2s ease",
      "&:hover": { boxShadow: "0 10px 28px rgba(20,63,115,.14)", transform: "translateY(-2px)", borderColor: "#B9C9DC" },
    }}>
      <CardContent sx={{ flex: 1, p: 2.5, "&:last-child": { pb: 2 } }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1, mb: 1 }}>
          <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
            <LevelChip level={p.level} />
            <Chip size="small" variant="outlined" label={p.country}
              sx={{ height: 24, fontSize: 12, borderColor: UI.border, color: UI.muted }} />
          </Box>
          <Tooltip title={selected ? "Remove from compare" : "Add to compare"}>
            <IconButton
              size="small"
              onClick={() => onToggleCompare(p)}
              sx={{
                width: 34, height: 34, flexShrink: 0,
                color: selected ? "#fff" : UI.muted,
                bgcolor: selected ? UI.teal : "transparent",
                border: `1px solid ${selected ? UI.teal : UI.border}`,
                "&:hover": { bgcolor: selected ? UI.teal : "#EEF3F8" },
              }}
            >
              <CompareArrowsIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Box>

        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 0.5, lineHeight: 1.3 }}>
          {p.name}
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: UI.text }}>
          <SchoolIcon sx={{ fontSize: 15, color: UI.muted }} />
          <Typography variant="body2" fontWeight={600} noWrap>{p.university}</Typography>
        </Box>
        {p.campus && (
          <Typography variant="caption" sx={{ color: UI.muted, display: "block", mt: 0.25 }}>
            {p.campus}
          </Typography>
        )}

        <Divider sx={{ my: 1.5 }} />

        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.25 }}>
          <Spec icon={<AccessTimeIcon sx={{ fontSize: 16 }} />} label="Duration"
            value={p.duration_months ? `${p.duration_months} months` : "—"} />
          <Spec icon={<PaymentsIcon sx={{ fontSize: 16 }} />} label="Tuition / year"
            value={money(p.tuition_fee, p.currency)} />
          <Spec icon={<MenuBookIcon sx={{ fontSize: 16 }} />} label="IELTS"
            value={dash(p.ielts_score)} />
          <Spec icon={<CalendarMonthIcon sx={{ fontSize: 16 }} />} label="Intakes"
            value={Array.isArray(p.intakes) && p.intakes.length ? p.intakes.slice(0, 3).map((m) => m.slice(0, 3)).join(", ") + (p.intakes.length > 3 ? ` +${p.intakes.length - 3}` : "") : "—"} />
        </Box>

        {Array.isArray(p.intakes) && p.intakes.length > 0 && (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 1.25 }}>
            {p.intakes.slice(0, 6).map((m) => (
              <Chip key={m} size="small" label={m.slice(0, 3)}
                sx={{ height: 22, fontSize: 11, bgcolor: "#F1F5F9", color: UI.text }} />
            ))}
            {p.intakes.length > 6 && (
              <Chip size="small" label={`+${p.intakes.length - 6}`}
                sx={{ height: 22, fontSize: 11, bgcolor: "#F1F5F9", color: UI.muted }} />
            )}
          </Box>
        )}

        {p.entry_requirements && (
          <Typography variant="caption" sx={{ color: UI.muted, display: "block", mt: 1.25, lineHeight: 1.5 }}>
            {p.entry_requirements}
          </Typography>
        )}
      </CardContent>

      <Box sx={{ px: 2, pb: 2, pt: 1, display: "flex", gap: 1, borderTop: `1px solid ${UI.border}` }}>
        {p.website ? (
          <Button size="small" endIcon={<OpenInNewIcon />} href={p.website} target="_blank" rel="noreferrer"
            sx={{ textTransform: "none", color: UI.blue, fontWeight: 600 }}>
            Course Website
          </Button>
        ) : <span />}
        {isChairman && (
          <Button size="small" onClick={() => onEdit(p)}
            sx={{ textTransform: "none", ml: "auto", color: UI.muted }}>
            Edit
          </Button>
        )}
      </Box>
    </Card>
  );
}

// ─── Add/Edit program dialog (chairman only) ────────────────────────────────
function ProgramFormDialog({ open, onClose, onSaved, program }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (open) {
      setForm(program ? { ...program, intakes: program.intakes || [] } : {
        country: "", university: "", name: "", campus: "", level: "Master",
        duration_months: "", intakes: [], tuition_fee: "", currency: "AUD",
        application_fee: "", entry_requirements: "",
        ielts_score: "", ielts_band: "", toefl_score: "", pte_score: "",
        duolingo_score: "", gpa_score: "", website: "",
      });
      setErr("");
    }
  }, [open, program]);

  const toggleIntake = (m) => setForm((p) => ({
    ...p,
    intakes: p.intakes.includes(m) ? p.intakes.filter((x) => x !== m) : [...p.intakes, m],
  }));

  const save = async () => {
    setSaving(true); setErr("");
    try {
      const body = { ...form };
      for (const k of Object.keys(body)) if (body[k] === "") body[k] = null;
      if (program) await API.put(`/programs/${program.id}`, body);
      else await API.post("/programs", body);
      onSaved();
    } catch (e) {
      setErr(e.response?.data?.message || e.message);
    } finally { setSaving(false); }
  };

  const F = ({ label, k, type = "text", options }) => (
    <TextField size="small" fullWidth label={label} type={type} value={form[k] ?? ""}
      onChange={set(k)} select={!!options}
      SelectProps={options ? { displayEmpty: true } : undefined}>
      {options && <MenuItem value=""><em>—</em></MenuItem>}
      {options?.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
    </TextField>
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{program ? "Edit Program" : "Add Program"}</DialogTitle>
      <DialogContent dividers>
        {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}><F label="Country *" k="country" /></Grid>
          <Grid item xs={12} sm={6}><F label="University *" k="university" /></Grid>
          <Grid item xs={12}><F label="Program Name *" k="name" /></Grid>
          <Grid item xs={12} sm={6}><F label="Campus" k="campus" /></Grid>
          <Grid item xs={12} sm={6}><F label="Level *" k="level" options={LEVELS} /></Grid>
          <Grid item xs={12} sm={4}><F label="Duration (months)" k="duration_months" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="Tuition Fee" k="tuition_fee" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="Currency" k="currency" /></Grid>
          <Grid item xs={12} sm={4}><F label="Application Fee" k="application_fee" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="IELTS Score" k="ielts_score" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="IELTS Band" k="ielts_band" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="TOEFL" k="toefl_score" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="PTE" k="pte_score" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="Duolingo" k="duolingo_score" type="number" /></Grid>
          <Grid item xs={12} sm={4}><F label="GPA" k="gpa_score" type="number" /></Grid>
          <Grid item xs={12}><F label="Website" k="website" /></Grid>
          <Grid item xs={12}>
            <Typography variant="caption" fontWeight={700}>Intakes</Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
              {MONTHS.map((m) => (
                <Chip key={m} size="small" label={m.slice(0, 3)}
                  color={form.intakes?.includes(m) ? "primary" : "default"}
                  variant={form.intakes?.includes(m) ? "filled" : "outlined"}
                  onClick={() => toggleIntake(m)} />
              ))}
            </Box>
          </Grid>
          <Grid item xs={12}>
            <TextField size="small" fullWidth multiline minRows={2} label="Entry Requirements"
              value={form.entry_requirements ?? ""} onChange={set("entry_requirements")} />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {saving ? "Saving…" : program ? "Update" : "Add Program"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ─── Compare dialog ─────────────────────────────────────────────────────────
const COMPARE_FIELDS = [
  ["country", "Country"], ["university", "University"], ["name", "Program"],
  ["campus", "Campus"], ["level", "Level"], ["duration_months", "Duration (months)"],
  ["intakes", "Intakes"], ["tuition_fee", "Tuition Fee"], ["application_fee", "Application Fee"],
  ["ielts_score", "IELTS"], ["ielts_band", "IELTS Band"], ["toefl_score", "TOEFL"],
  ["pte_score", "PTE"], ["duolingo_score", "Duolingo"], ["gpa_score", "GPA"],
  ["entry_requirements", "Entry Requirements"], ["website", "Website"],
];

function CompareDialog({ open, programs, onClose }) {
  const cell = (p, key) => {
    const v = p[key];
    if (key === "website" && v) return <a href={v} target="_blank" rel="noreferrer">Open <OpenInNewIcon sx={{ fontSize: 12 }} /></a>;
    if (key === "intakes") return Array.isArray(v) ? v.join(", ") : "—";
    if (key === "tuition_fee" || key === "application_fee") return money(v, p.currency);
    if (v == null || v === "") return "—";
    return String(v);
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Compare Programs</DialogTitle>
      <DialogContent dividers sx={{ overflowX: "auto" }}>
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: "10px" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, minWidth: 140, bgcolor: "#F7F9FC" }}>Field</TableCell>
                {programs.map((p) => (
                  <TableCell key={p.id} sx={{ fontWeight: 700, minWidth: 200, bgcolor: "#F7F9FC" }}>
                    {p.name}<br />
                    <Typography variant="caption" color="text.secondary">{p.university}</Typography>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {COMPARE_FIELDS.map(([key, label]) => (
                <TableRow key={key}>
                  <TableCell sx={{ fontWeight: 600, color: UI.muted }}>{label}</TableCell>
                  {programs.map((p) => <TableCell key={p.id} sx={{ whiteSpace: "pre-wrap" }}>{cell(p, key)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

// ─── Main page ──────────────────────────────────────────────────────────────
export default function Programs() {
  const user = JSON.parse(localStorage.getItem("vjc_invoice_user") || "{}");
  const isChairman = user?.role === "chairman";

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [meta, setMeta] = useState({ countries: [], levels: [], intakes: [], universities: [] });
  const [data, setData] = useState({ programs: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [compareList, setCompareList] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editProgram, setEditProgram] = useState(null);
  const [err, setErr] = useState("");
  const debounceRef = useRef(null);

  useEffect(() => {
    API.get("/programs/meta").then((r) => r.data.success && setMeta(r.data)).catch(() => {});
  }, []);

  const setF = (k) => (e) => setFilters((p) => ({ ...p, [k]: e.target.value }));

  const fetchPrograms = useCallback(async (f, p) => {
    setLoading(true); setErr("");
    try {
      const params = { page: p, limit: 12, sort: f.sort };
      for (const [k, v] of Object.entries(f)) if (v !== "" && k !== "sort") params[k] = v;
      const r = await API.get("/programs", { params });
      if (r.data.success) setData({ programs: r.data.programs, total: r.data.total });
    } catch (e) {
      setErr(e.response?.data?.message || "Could not load programs");
    } finally { setLoading(false); }
  }, []);

  // debounce filter changes
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setPage(1); fetchPrograms(filters, 1); }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [filters, fetchPrograms]);

  useEffect(() => { fetchPrograms(filters, page); }, [page]); // eslint-disable-line

  const toggleCompare = (p) => {
    setCompareList((prev) => {
      if (prev.some((x) => x.id === p.id)) return prev.filter((x) => x.id !== p.id);
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, p];
    });
  };

  const totalPages = Math.ceil(data.total / 12);
  const filterCount = activeFilterCount(filters);

  const clearFilters = () => { setFilters(EMPTY_FILTERS); setPage(1); };

  const activeChips = [
    filters.q && { k: "q", label: `“${filters.q}”` },
    filters.country && { k: "country", label: filters.country },
    filters.university && { k: "university", label: filters.university },
    filters.level && { k: "level", label: filters.level },
    filters.intake && { k: "intake", label: filters.intake },
  ].filter(Boolean);

  const Sel = ({ k, label, options, allLabel = "All" }) => (
    <FormControl size="small" fullWidth>
      <InputLabel>{label}</InputLabel>
      <Select label={label} value={filters[k]} onChange={setF(k)} displayEmpty>
        <MenuItem value="">{allLabel}</MenuItem>
        {options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
      </Select>
    </FormControl>
  );

  const Num = ({ k, label }) => (
    <TextField size="small" fullWidth type="number" label={label} value={filters[k]} onChange={setF(k)} />
  );

  return (
    <Box sx={{ pb: compareList.length ? 8 : 2 }}>
      {/* ── Header hero ── */}
      <Box sx={{
        mb: 3, borderRadius: "14px", p: { xs: 2.5, md: 3 },
        background: `linear-gradient(115deg, ${UI.sidebar} 0%, ${UI.blue} 55%, ${UI.teal} 115%)`,
        color: "#fff", position: "relative", overflow: "hidden",
      }}>
        <Box sx={{ position: "absolute", right: -40, top: -40, width: 180, height: 180, borderRadius: "50%", bgcolor: "rgba(255,255,255,.07)" }} />
        <Box sx={{ position: "absolute", right: 60, bottom: -60, width: 140, height: 140, borderRadius: "50%", bgcolor: "rgba(255,255,255,.06)" }} />
        <Box sx={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: { xs: "flex-start", md: "center" }, flexWrap: "wrap", gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={800} sx={{ letterSpacing: "-0.02em" }}>Programs</Typography>
            <Typography variant="body2" sx={{ color: "rgba(255,255,255,.78)", mt: 0.5 }}>
              Search and compare study programs across universities.
            </Typography>
            <Box sx={{ display: "flex", gap: 1, mt: 1.5, flexWrap: "wrap" }}>
              {[
                [`${data.total.toLocaleString("en-IN")} programs`, null],
                [`${meta.countries.length} countries`, null],
                [`${meta.universities.length}+ universities`, null],
              ].map(([label], i) => (
                <Chip key={i} size="small" label={label}
                  sx={{ bgcolor: "rgba(255,255,255,.16)", color: "#fff", fontWeight: 600, height: 26 }} />
              ))}
            </Box>
          </Box>
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button variant="outlined" startIcon={<CompareArrowsIcon />}
              disabled={!compareList.length} onClick={() => setCompareOpen(true)}
              sx={{ textTransform: "none", color: "#fff", borderColor: "rgba(255,255,255,.5)", "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,.1)" } }}>
              Compare{compareList.length ? ` (${compareList.length})` : ""}
            </Button>
            {isChairman && (
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setEditProgram(null); setFormOpen(true); }}
                sx={{ textTransform: "none", bgcolor: "#fff", color: UI.sidebar, fontWeight: 700, "&:hover": { bgcolor: "#EAF1F8" } }}>
                Add Program
              </Button>
            )}
          </Box>
        </Box>
      </Box>

      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}

      <Box sx={{ display: "flex", gap: 2.5, alignItems: "flex-start", flexWrap: { xs: "wrap", md: "nowrap" } }}>
        {/* ── Filter sidebar ── */}
        <Paper variant="outlined" sx={{
          width: { xs: "100%", md: 280 }, p: 2, flexShrink: 0, borderRadius: "12px",
          position: { md: "sticky" }, top: 16, borderColor: UI.border,
        }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
              <TuneIcon sx={{ fontSize: 18, color: UI.teal }} />
              <Typography variant="subtitle2" fontWeight={700}>Filters</Typography>
              {filterCount > 0 && (
                <Chip size="small" label={filterCount} sx={{ height: 20, minWidth: 20, fontSize: 11, fontWeight: 700, bgcolor: UI.teal, color: "#fff" }} />
              )}
            </Box>
            {filterCount > 0 && (
              <Button size="small" onClick={clearFilters} sx={{ textTransform: "none", fontSize: 12, color: UI.muted, minWidth: 0, p: 0 }}>
                Clear all
              </Button>
            )}
          </Box>

          <TextField size="small" fullWidth placeholder="Program / University / Campus"
            value={filters.q} onChange={setF("q")}
            InputProps={{ startAdornment: <SearchIcon sx={{ fontSize: 18, color: UI.muted, mr: 0.5 }} /> }}
            sx={{ mb: 2 }} />

          <Box sx={{ display: "grid", gap: 1.5 }}>
            <Sel k="country" label="Country" options={meta.countries} />
            <TextField size="small" fullWidth select label="University" value={filters.university} onChange={setF("university")} SelectProps={{ displayEmpty: true }}>
              <MenuItem value="">All universities</MenuItem>
              {meta.universities.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
            </TextField>
            <Sel k="level" label="Program Level" options={meta.levels.length ? meta.levels : LEVELS} />
            <Sel k="intake" label="Intake" options={meta.intakes.length ? meta.intakes : MONTHS} />

            <Divider sx={{ my: 0.5 }}><Typography variant="caption" sx={{ color: UI.muted }}>Tuition Fee</Typography></Divider>
            <Box sx={{ display: "flex", gap: 1 }}>
              <Num k="minFee" label="Min" /><Num k="maxFee" label="Max" />
            </Box>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
              {FEE_RANGES.map(([a, b], i) => (
                <Chip key={i} size="small"
                  label={b ? `${a.toLocaleString()}–${b.toLocaleString()}` : `${a.toLocaleString()}+`}
                  onClick={() => setFilters((p) => ({ ...p, minFee: String(a), maxFee: b ? String(b) : "" }))}
                  sx={{ fontSize: 11, height: 24, borderColor: UI.border, "&:hover": { borderColor: UI.teal } }} />
              ))}
            </Box>

            <Divider sx={{ my: 0.5 }}><Typography variant="caption" sx={{ color: UI.muted }}>Duration (months)</Typography></Divider>
            <Box sx={{ display: "flex", gap: 1 }}>
              <Num k="durationMin" label="Min" /><Num k="durationMax" label="Max" />
            </Box>

            <Divider sx={{ my: 0.5 }}><Typography variant="caption" sx={{ color: UI.muted }}>Minimum Scores</Typography></Divider>
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
              <Num k="ielts" label="IELTS" /><Num k="toefl" label="TOEFL" />
              <Num k="pte" label="PTE" /><Num k="duolingo" label="Duolingo" />
              <Num k="gpa" label="GPA" />
            </Box>
          </Box>
        </Paper>

        {/* ── Results ── */}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1.5, flexWrap: "wrap", gap: 1 }}>
            <Typography variant="body2" sx={{ color: UI.muted }}>
              {loading ? "Loading…" : `${data.total.toLocaleString("en-IN")} programs found`}
            </Typography>
            <FormControl size="small" sx={{ minWidth: 230 }}>
              <InputLabel>Sort By</InputLabel>
              <Select label="Sort By" value={filters.sort} onChange={setF("sort")}>
                {SORTS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
              </Select>
            </FormControl>
          </Box>

          {activeChips.length > 0 && (
            <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mb: 2 }}>
              {activeChips.map((c) => (
                <Chip key={c.k} size="small" label={c.label} onDelete={() => setFilters((p) => ({ ...p, [c.k]: "" }))}
                  sx={{ height: 26, fontSize: 12, bgcolor: "#EAF1F8", color: UI.blue, fontWeight: 600 }} />
              ))}
            </Box>
          )}

          {loading ? (
            <Grid container spacing={2}>
              {Array.from({ length: 6 }).map((_, i) => (
                <Grid item xs={12} sm={6} lg={4} key={i}>
                  <Skeleton variant="rounded" height={260} sx={{ borderRadius: "12px" }} />
                </Grid>
              ))}
            </Grid>
          ) : data.programs.length === 0 ? (
            <EmptyState title="No programs match these filters"
              hint="Try clearing some filters or searching a different keyword." />
          ) : (
            <Grid container spacing={2}>
              {data.programs.map((p) => (
                <Grid item xs={12} sm={6} lg={4} key={p.id}>
                  <ProgramCard p={p}
                    selected={compareList.some((x) => x.id === p.id)}
                    onToggleCompare={toggleCompare}
                    onEdit={(prog) => { setEditProgram(prog); setFormOpen(true); }}
                    isChairman={isChairman} />
                </Grid>
              ))}
            </Grid>
          )}

          {totalPages > 1 && (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
              <Pagination count={totalPages} page={page} onChange={(_, v) => setPage(v)}
                sx={{ "& .MuiPaginationItem-root": { borderRadius: "8px" } }} />
            </Box>
          )}
        </Box>
      </Box>

      {/* ── Sticky compare bar ── */}
      {compareList.length > 0 && (
        <Paper elevation={8} sx={{
          position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)",
          zIndex: 1300, px: 2, py: 1, borderRadius: "999px",
          display: "flex", alignItems: "center", gap: 1.5,
        }}>
          <Typography variant="body2" fontWeight={700} sx={{ px: 1 }}>
            {compareList.length} selected
          </Typography>
          <Button size="small" variant="contained" startIcon={<CompareArrowsIcon />}
            onClick={() => setCompareOpen(true)} sx={{ textTransform: "none", borderRadius: "999px", px: 2.5 }}>
            Compare Now
          </Button>
          <IconButton size="small" onClick={() => setCompareList([])} aria-label="Clear compare">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Paper>
      )}

      <CompareDialog open={compareOpen} programs={compareList} onClose={() => setCompareOpen(false)} />
      <ProgramFormDialog open={formOpen} program={editProgram} onClose={() => setFormOpen(false)}
        onSaved={() => { setFormOpen(false); fetchPrograms(filters, page); }} />
    </Box>
  );
}
