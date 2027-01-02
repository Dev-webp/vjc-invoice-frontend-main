import { useState } from "react";

import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";

import Dashboard from "../pages/Dashboard";
import Customers from "../pages/Customers";
import Leads from "../pages/Leads";
import Items from "../pages/Items";
import Quotes from "../pages/Quotes";
import ApprovalRequests from "../pages/ApprovalRequests";
import Invoices from "../pages/Invoices";
import RejectedInvoices from "../pages/RejectedInvoices";
import Payments from "../pages/Payments";

import Expenses from "../pages/Expenses";

import Reports from "../pages/Reports";
import Employees from "../pages/Employees";   
import AllEmployees from "../pages/AllEmployees.jsx";
import AdminSettings from "../pages/AdminSettings.jsx";
import DiscountApprovals from "../pages/DiscountApprovals.jsx";
import Programs from "../pages/Programs.jsx";
import AgreementTemplates from "../pages/AgreementTemplates.jsx";
const MainLayout = () => {
  const [page, setPage] = useState("Dashboard");

  return (
    <div>
            <Sidebar
  activePage={page}
  setPage={(value) => {
    setPage(value);
  }}
/>

      <div
        style={{
          flex: 1,
          marginLeft: "290px",
          height: "100vh",
          overflowY: "auto",
          background: "#f8fafc",
        }}
      >
        <Topbar />

        <div
          style={{
            padding: "25px",
          }}
        >
          {page === "Dashboard" && <Dashboard />}

          {page === "Leads" && <Leads />}

          {page === "Customers" && <Customers />}

          {page === "Programs" && <Programs />}

          {page === "Services" && <Items />}

        {page === "Proforma Invoice" && <Quotes />}

        {page === "Approval Requests" && (
          <ApprovalRequests onOpenDiscountApprovals={() => setPage("Discount Approvals")} />
        )}
        {page === "Discount Approvals" && (
          <DiscountApprovals onViewDiscountReports={() => setPage("Discount Reports")} />
        )}
        {page === "Discount Reports" && (
          <Reports
            initialReportId="discountAnalytics"
            onExitReport={() => setPage("Discount Approvals")}
          />
        )}

          {page === "Approved Invoices" && <Invoices />}
          {page === "Agreement Templates" && <AgreementTemplates />}

          {page === "Rejected Invoices" && <RejectedInvoices />}

          {page === "Payments Received" && <Payments />}

           

               {page === "Expenses" && <Expenses />}

               

               {page === "Reports" && <Reports />}
               {page === "Add Employee" && <Employees />}
               {page === "All Employees" && <AllEmployees />}
               {page === "Admin Settings" && <AdminSettings mode="settings" />}
               {page === "Technical Admin" && <AdminSettings mode="technical" />}     
                </div>
      </div>
    </div>
  );
};

export default MainLayout;