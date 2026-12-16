import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import LeadProfileHistory from "./pages/LeadProfileHistory";
import DiscountEmailAction from "./pages/DiscountEmailAction";
import Courses from "./pages/Courses";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/lead-history/:id"
          element={
            <ProtectedRoute>
              <LeadProfileHistory />
            </ProtectedRoute>
          }
        />
        <Route path="/discount-email-action/:token" element={<DiscountEmailAction />} />
        <Route
          path="/courses"
          element={
            <ProtectedRoute>
              <Courses />
            </ProtectedRoute>
          }
        />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
