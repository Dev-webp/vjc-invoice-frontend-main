import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Box, IconButton, Badge, Paper, Typography, Button } from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import PeopleIcon from "@mui/icons-material/People";
import PersonSearchIcon from "@mui/icons-material/PersonSearch";
import InventoryIcon from "@mui/icons-material/Inventory";
import RequestQuoteIcon from "@mui/icons-material/RequestQuote";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import HighlightOffIcon from "@mui/icons-material/HighlightOff";
import PaymentsIcon from "@mui/icons-material/Payments";
import AutorenewIcon from "@mui/icons-material/Autorenew";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import AssessmentIcon from "@mui/icons-material/Assessment";
import BadgeIcon from "@mui/icons-material/Badge";
import LogoutIcon from "@mui/icons-material/Logout";
import vjcLogo from "../assets/vjc-logo-badge.png";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import AssignmentIndIcon from "@mui/icons-material/AssignmentInd";
import SettingsIcon from "@mui/icons-material/Settings";
import BuildIcon from "@mui/icons-material/Build";
import SchoolIcon from "@mui/icons-material/School";

const API = import.meta.env.VITE_API_URL ||
  (['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:5000/api' : 'https://invoice.vjcoverseas.com/api');
const authHeader = () => ({
  Authorization: `Bearer ${localStorage.getItem("vjc_invoice_auth")}`,
});

// Plays a short beep using the Web Audio API (no external audio file needed)
const playNotificationSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const beepTimes = [0, 0.3, 0.6];
    beepTimes.forEach((startOffset) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.frequency.value = 880;
      const startTime = ctx.currentTime + startOffset;
      gain.gain.setValueAtTime(0.15, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.25);
      oscillator.start(startTime);
      oscillator.stop(startTime + 0.25);
    });
  } catch {
    // silent — some browsers block audio without a prior user gesture
  }
};

// ── App-wide Lead Assignment Notifier — polls every 5s from ANY page ─────
function AssignmentNotifier({ setPage }) {
  const [assignments, setAssignments] = useState([]);
  const [unseenCount, setUnseenCount] = useState(0);
  const [open, setOpen] = useState(false);
  const fetchInProgress = useRef(false);
  const [permissionState, setPermissionState] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const enableNotifications = () => {
    if (typeof Notification === "undefined") return;
    Notification.requestPermission().then((result) => {
      setPermissionState(result);
    });
  };

  const fetchNew = async () => {
    if (fetchInProgress.current) return;
    fetchInProgress.current = true;
    try {
      const [leadResult, walkInResult] = await Promise.allSettled([
        fetch(`${API}/leads/assignments/new`, { headers: authHeader() }).then((res) => res.json()),
        fetch(`${API}/walk-ins/assignments/new`, { headers: authHeader() }).then((res) => res.json()),
      ]);
      const leadData = leadResult.status === "fulfilled" ? leadResult.value : null;
      const walkInData = walkInResult.status === "fulfilled" ? walkInResult.value : null;
      const newOnes = [
        ...(leadData?.success ? (leadData.assignments || []).map((item) => ({ ...item, notification_type: "lead" })) : []),
        ...(walkInData?.success ? (walkInData.assignments || []).map((item) => ({ ...item, notification_type: "walk-in" })) : []),
      ];

      newOnes.forEach((a) => {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(a.notification_type === "walk-in" ? "New Walk-In Assigned" : "New Lead Assigned", {
            body: a.notification_type === "walk-in"
              ? `${a.lead_name} checked in for ${a.service_type || a.purpose}. Please accept the walk-in.`
              : `${a.lead_name} has been assigned to you.`,
          });
        }
        playNotificationSound();
        if (a.notification_type === "walk-in") {
          fetch(`${API}/walk-ins/assignments/${a.id}/notified`, {
            method: "PUT", headers: authHeader(),
          }).catch(() => {});
        } else {
          fetch(`${API}/leads/assignments/${a.history_id}/notified`, {
            method: "PUT", headers: authHeader(),
          }).catch(() => {});
        }
      });

      if (newOnes.length > 0) {
        setAssignments((prev) => [...newOnes, ...prev].slice(0, 20));
        setUnseenCount((prev) => prev + newOnes.length);
      }
    } catch {
      // silent
    } finally {
      fetchInProgress.current = false;
    }
  };

  useEffect(() => {
    fetchNew();
    const interval = setInterval(fetchNew, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Box sx={{ position: "relative", display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
      {permissionState === "default" && (
        <Button
          size="small"
          variant="outlined"
          onClick={enableNotifications}
          sx={{ textTransform: "none", color: "#fff", borderColor: "rgba(255,255,255,0.3)", fontSize: 12 }}
        >
          🔔 Enable Notifications
        </Button>
      )}
      <IconButton
        onClick={() => {
          setOpen(!open);
          if (!open) setUnseenCount(0);
        }}
        sx={{ color: "#fff" }}
      >
        <Badge badgeContent={unseenCount} color="primary">
          <AssignmentIndIcon />
        </Badge>
      </IconButton>

      {open && (
        <Paper
          elevation={4}
          sx={{
            position: "absolute", left: 0, top: 44, width: 300, zIndex: 2000,
            maxHeight: 360, overflowY: "auto", borderRadius: 2,
          }}
        >
          <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #eee" }}>
            <Typography variant="subtitle2" fontWeight={700}>Assignments & Walk-Ins</Typography>
          </Box>
          {assignments.length === 0 && (
            <Box sx={{ p: 2 }}>
              <Typography variant="body2" color="text.secondary">No new assignments.</Typography>
            </Box>
          )}
          {assignments.map((a) => (
            <Box
              key={a.notification_type === "walk-in" ? `walk-in-${a.id}` : `lead-${a.history_id}`}
              onClick={a.notification_type === "walk-in" ? () => {
                localStorage.setItem("vjc_open_leads_tab", "walk-in");
                window.dispatchEvent(new Event("vjc-open-walkin"));
                setPage?.("Leads");
                setOpen(false);
                setUnseenCount(0);
              } : undefined}
              sx={{ px: 2, py: 1.5, borderBottom: "1px solid #f0f0f0", cursor: a.notification_type === "walk-in" ? "pointer" : "default", "&:hover": a.notification_type === "walk-in" ? { bgcolor: "#f5f8fc" } : undefined }}
            >
              <Typography variant="caption" color={a.notification_type === "walk-in" ? "primary" : "text.secondary"} fontWeight={700}>
                {a.notification_type === "walk-in" ? "WALK-IN — ACCEPT REQUIRED" : "LEAD ASSIGNMENT"}
              </Typography>
              <Typography variant="body2" fontWeight={600}>{a.lead_name}</Typography>
              {a.notification_type === "walk-in" && (
                <Typography variant="caption" color="text.secondary" display="block">
                  {a.purpose} · {a.service_type} · {a.contact_number}
                </Typography>
              )}
              <Typography variant="caption" color="text.secondary">
                Assigned {a.assigned_date ? new Date(a.assigned_date).toLocaleString("en-GB") : ""}
                {a.notification_type === "walk-in" && a.assigned_at ? new Date(a.assigned_at).toLocaleString("en-GB") : ""}
              </Typography>
            </Box>
          ))}
        </Paper>
      )}
    </Box>
  );
}
const Sidebar = ({ setPage, activePage }) => {
  const navigate = useNavigate();
   const user = JSON.parse(
    localStorage.getItem("vjc_invoice_user")
  );
console.log("Logged User =", user);
  const privilegedItems =
    (user?.role === "chairman" || user?.role === "mis-executive")
    ? [
        { name: "Dashboard", icon: <DashboardIcon /> },
        { name: "Leads", icon: <PersonSearchIcon /> },
        { name: "Customers", icon: <PeopleIcon /> },
        { name: "Programs", icon: <SchoolIcon /> },
        { name: "Courses", icon: <SchoolIcon /> },
        { name: "Services", icon: <InventoryIcon /> },
        { name: "Proforma Invoice", icon: <RequestQuoteIcon /> },
       { name: "Approval Requests", icon: <FactCheckIcon /> },
        { name: "Discount Approvals", icon: <RequestQuoteIcon /> },
        { name: "Approved Invoices", icon: <ReceiptLongIcon /> },
        { name: "Rejected Invoices", icon: <HighlightOffIcon /> },
        { name: "Payments Received", icon: <PaymentsIcon /> },
        { name: "Expenses", icon: <AccountBalanceWalletIcon /> },
{ name: "Reports", icon: <AssessmentIcon /> },
{ name: "All Employees", icon: <PeopleIcon /> },
        { name: "Add Employee", icon: <BadgeIcon /> },
        { name: "Admin Settings", icon: <SettingsIcon /> },
        { name: "Technical Admin", icon: <BuildIcon /> },
      ]
        : [
        { name: "Dashboard", icon: <DashboardIcon /> },
        { name: "Leads", icon: <PersonSearchIcon /> },
        { name: "Customers", icon: <PeopleIcon /> },
        { name: "Programs", icon: <SchoolIcon /> },
        { name: "Courses", icon: <SchoolIcon /> },
        { name: "Services", icon: <InventoryIcon /> },
        { name: "Proforma Invoice", icon: <RequestQuoteIcon /> },
        { name: "Approved Invoices", icon: <ReceiptLongIcon /> },
        { name: "Rejected Invoices", icon: <HighlightOffIcon /> },   // NEW
        { name: "Payments Received", icon: <PaymentsIcon /> },
        { name: "Reports", icon: <AssessmentIcon /> },
      ];
  // Admin Settings & Technical Admin are chairman-only — hide from MIS executives
  const menuItems =
    user?.role === "mis-executive"
      ? privilegedItems.filter((i) => i.name !== "Admin Settings" && i.name !== "Technical Admin")
      : privilegedItems;
      const nameToPermKey = {
    "Dashboard": "dashboard",
     "Leads": "customers",  // Changed from "leads" to "customers" to match HRMS
    "Customers": "customers",
    "Programs": "customers",
    "Courses": "customers",
    "Services": "services",
    "Proforma Invoice": "quotes",
      "Approval Requests": "invoices",
    "Approved Invoices": "invoices",
      "Rejected Invoices": "invoices",  // Changed to use "invoices" permission
    "Payments Received": "payments",
    "Reports": "reports",
  };

const finalMenuItems =
    (user?.role === "chairman" || user?.role === "mis-executive")
      ? menuItems
      : menuItems.filter((item) => user?.permissions?.[nameToPermKey[item.name]]);

  // Badge: count of today's walk-ins assigned to this employee that still need action
  const isPrivilegedRole = user?.role === "chairman" || user?.role === "mis-executive";
  const [walkInCount, setWalkInCount] = useState(0);
  useEffect(() => {
    if (isPrivilegedRole) { setWalkInCount(0); return; }
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${API}/walk-ins/visits`, { headers: authHeader() });
        const d = await res.json();
        if (!alive || !d.success) return;
        const pending = (d.visits || []).filter((v) =>
          ["waiting", "assigned"].includes(String(v.status || "").toLowerCase())
        );
        setWalkInCount(pending.length);
      } catch { /* silent */ }
    };
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [isPrivilegedRole]);

  const handleLogout = async () => {
    const user = (() => { try { return JSON.parse(localStorage.getItem("vjc_invoice_user") || "{}"); } catch { return {}; } })();
    try {
      await fetch(`${API}/departments/staff/offline`, {
        method: "POST",
        headers: { ...authHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email }),
      });
    } catch { /* logout must continue even if presence sync is unavailable */ }
    localStorage.removeItem("vjc_invoice_auth");
    localStorage.removeItem("vjc_invoice_user");
    navigate("/login");
  };

  return (
    <div
      style={{
        width: "290px",
        height: "100vh",
               background: "#164A87",
        color: "white",
        padding: "20px",
        position: "fixed",
        left: 0,
        top: 0,
        bottom: 0,
        zIndex: 1000,
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
      }}
    >
               <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: "30px" }}>
        <img src={vjcLogo} alt="VJC" style={{ width: "220px", height: "auto", objectFit: "contain" }} />
                <span style={{ fontSize: "13px", letterSpacing: "3px", color: "#ffffff", fontWeight: 700, marginTop: "10px", textTransform: "uppercase" }}>
          INVOICE PORTAL
        </span>
      </div>
      <AssignmentNotifier setPage={setPage} />

      <div style={{ flex: 1 }}>
        {finalMenuItems.map((item, index) => (
          <div
            key={item.name}
            onClick={() => (item.name === "Courses" ? window.open("/courses", "_blank") : setPage(item.name))}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              padding: "14px",
              marginBottom: "10px",
              borderRadius: "10px",
              cursor: "pointer",
              transition: "0.3s",
              background:
                activePage === item.name
                  ? "#F5820C"
                  : index === 0 && !activePage
                  ? "#F5820C"
                  : "transparent",
            }}
            onMouseEnter={(e) => {
              if (activePage !== item.name) {
                e.currentTarget.style.background = "rgba(255,255,255,0.07)";
              }
            }}
            onMouseLeave={(e) => {
              if (activePage !== item.name) {
                e.currentTarget.style.background = "transparent";
              }
            }}
          >
            {item.icon}
            <span style={{ fontSize: "18px", whiteSpace: "nowrap" }}>
              {item.name}
            </span>
            {["Leads", "Walk-In Desk"].includes(item.name) && walkInCount > 0 && (
              <span style={{
                marginLeft: "auto",
                background: "#F5820C",
                color: "#fff",
                borderRadius: 999,
                padding: "2px 9px",
                fontSize: 12,
                fontWeight: 700,
                minWidth: 22,
                textAlign: "center",
              }}>
                {walkInCount}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Logout Button - bottom lo */}
      <div
        onClick={handleLogout}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "14px",
          padding: "14px",
          marginTop: "10px",
          borderRadius: "10px",
          cursor: "pointer",
          background: "rgba(239,68,68,0.12)",
          border: "1px solid rgba(239,68,68,0.25)",
          color: "#f87171",
          transition: "0.3s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(239,68,68,0.22)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "rgba(239,68,68,0.12)";
        }}
      >
        <LogoutIcon />
        <span style={{ fontSize: "18px", whiteSpace: "nowrap" }}>Logout</span>
      </div>
    </div>
  );
};

export default Sidebar;
