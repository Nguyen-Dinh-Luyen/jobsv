import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Header from './components/Header';
import Footer from './components/Footer';
import AuthLayout from './components/AuthLayout';
import NeonServiceStatus from './components/NeonServiceStatus';
import HomePage from './pages/HomePage';
import JobsPage from './pages/JobsPage';
import JobDetailPage from './pages/JobDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import RecommendationsPage from './pages/RecommendationsPage';
import ApplicationsPage from './pages/ApplicationsPage';
import SavedJobsPage from './pages/SavedJobsPage';
import CompaniesPage from './pages/CompaniesPage';
import CompanyDetailPage from './pages/CompanyDetailPage';
import NotFoundPage from './pages/NotFoundPage';
import ProtectedRoute from './components/ProtectedRoute';
import EmployerRoute from './components/EmployerRoute';
import AdminRoute from './components/AdminRoute';
import AdminPage from './pages/admin/AdminPage';
import EmployerJobsPage from './pages/employer/EmployerJobsPage';
import EmployerCompanyPage from './pages/employer/EmployerCompanyPage';
import EmployerJobFormPage from './pages/employer/EmployerJobFormPage';
import EmployerApplicantsPage from './pages/employer/EmployerApplicantsPage';
import { ScrollToTop, BackToTop } from './components/ScrollHelpers';
import ComparePage from './pages/ComparePage';
import CompareBar from './components/CompareBar';
import { useCompare } from './hooks/useCompare';

function Layout({ children }: { children: React.ReactNode }) {
  const { ids } = useCompare();
  const { pathname } = useLocation();
  return (
    // Chừa chỗ cho thanh so sánh nổi để không che footer
    <div className={`flex min-h-screen flex-col bg-slate-50 ${ids.length > 0 ? 'pb-16' : ''}`}>
      <Header />
      <main className="flex flex-1 flex-col">
        {/* key theo đường dẫn: mỗi lần sang trang khác thì chạy lại hiệu ứng hiện trang */}
        <div key={pathname} className="flex flex-1 animate-page-in flex-col">{children}</div>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <ScrollToTop />
          <BackToTop />
          <CompareBar />
          <Routes>
            {/* Auth routes (header rút gọn, không footer) */}
            <Route path="/login" element={<AuthLayout><LoginPage /></AuthLayout>} />
            <Route path="/register" element={<AuthLayout><RegisterPage /></AuthLayout>} />

            {/* Main routes (with header + footer) */}
            <Route path="/" element={<Layout><HomePage /></Layout>} />
            <Route path="/jobs" element={<Layout><JobsPage /></Layout>} />
            <Route path="/jobs/:id" element={<Layout><JobDetailPage /></Layout>} />
            <Route path="/compare" element={<Layout><ComparePage /></Layout>} />
            <Route path="/companies" element={<Layout><CompaniesPage /></Layout>} />
            <Route path="/companies/:id" element={<Layout><CompanyDetailPage /></Layout>} />
            <Route path="/saved-jobs" element={<ProtectedRoute><Layout><SavedJobsPage /></Layout></ProtectedRoute>} />
            <Route path="/admin" element={<AdminRoute><Layout><AdminPage /></Layout></AdminRoute>} />
            <Route path="/employer" element={<EmployerRoute><Layout><EmployerJobsPage /></Layout></EmployerRoute>} />
            <Route path="/employer/company" element={<EmployerRoute><Layout><EmployerCompanyPage /></Layout></EmployerRoute>} />
            <Route path="/employer/jobs/new" element={<EmployerRoute><Layout><EmployerJobFormPage /></Layout></EmployerRoute>} />
            <Route path="/employer/jobs/:id/edit" element={<EmployerRoute><Layout><EmployerJobFormPage /></Layout></EmployerRoute>} />
            <Route path="/employer/jobs/:id/applications" element={<EmployerRoute><Layout><EmployerApplicantsPage /></Layout></EmployerRoute>} />
            <Route path="*" element={<Layout><NotFoundPage /></Layout>} />
            <Route path="/profile" element={<ProtectedRoute><Layout><ProfilePage /></Layout></ProtectedRoute>} />
            <Route path="/recommendations" element={<ProtectedRoute><Layout><RecommendationsPage /></Layout></ProtectedRoute>} />
            <Route path="/applications" element={<ProtectedRoute><Layout><ApplicationsPage /></Layout></ProtectedRoute>} />
          </Routes>
          {/* Widget kiểm tra Neon chỉ dành cho dev (endpoint /api/neon/health chỉ có khi chạy vite dev) */}
          {import.meta.env.DEV && <NeonServiceStatus />}
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
