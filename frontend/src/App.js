import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { Toaster } from "@/components/ui/sonner";
import ProtectedRoute from "@/components/ProtectedRoute";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ForgotPassword from "@/pages/ForgotPassword";
import EmployeeActivation from "@/pages/EmployeeActivation";
import FlightResults from "@/pages/FlightResults";
import LiveFlights from "@/pages/LiveFlights";
import RoundTripResults from "@/pages/RoundTripResults";
import CustomerDashboard from "@/pages/CustomerDashboard";
import AdminDashboard from "@/pages/AdminDashboard";
import AdminManager from "@/pages/AdminManager";
import Coupons from "@/pages/Coupons";
import BookingFlow from "@/pages/BookingFlow";
import { PaymentSuccess, PaymentCancel } from "@/pages/PaymentPages";
import SupportWorkspace from "@/pages/SupportWorkspace";

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <div className="App">
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/employee/activate" element={<EmployeeActivation />} />
              <Route path="/flights" element={<FlightResults />} />
              <Route path="/flights/live" element={<ProtectedRoute><LiveFlights /></ProtectedRoute>} />
              <Route path="/flights/round-trip" element={<RoundTripResults />} />
              <Route path="/coupons" element={<Coupons />} />
              <Route
                path="/book"
                element={
                  <ProtectedRoute>
                    <BookingFlow />
                  </ProtectedRoute>
                }
              />
              <Route path="/payment/success" element={<PaymentSuccess />} />
              <Route path="/payment/cancel" element={<PaymentCancel />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={["admin"]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/manage"
                element={
                  <ProtectedRoute roles={["admin", "airline_manager"]}>
                    <AdminManager />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/support"
                element={
                  <ProtectedRoute roles={["support", "admin"]}>
                    <SupportWorkspace />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </BrowserRouter>
          <Toaster />
        </div>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
