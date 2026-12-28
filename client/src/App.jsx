import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ProtectedRoute } from './routes/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ProjectsPage } from './pages/ProjectsPage.jsx';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage.jsx';
import { RulesPage } from './pages/RulesPage.jsx';
import { EnvironmentDetailsPage } from './pages/EnvironmentDetailsPage.jsx';
import { ConfigImportPage } from './pages/ConfigImportPage.jsx';
import { ComparePage } from './pages/ComparePage.jsx';
import { VersionHistoryPage } from './pages/VersionHistoryPage.jsx';
import { ReportsPage } from './pages/ReportsPage.jsx';
import { ReportDetailsPage } from './pages/ReportDetailsPage.jsx';
import { ActivityPage } from './pages/ActivityPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { PrivacyPolicyPage, TermsPage } from './pages/LegalPages.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              style: { fontSize: '13px', borderRadius: '8px' },
            }}
          />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
                <Route path="/projects/:projectId/rules" element={<RulesPage />} />
                <Route path="/environments/:environmentId" element={<EnvironmentDetailsPage />} />
                <Route path="/environments/:environmentId/import" element={<ConfigImportPage />} />
                <Route path="/environments/:environmentId/history" element={<VersionHistoryPage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/reports/:reportId" element={<ReportDetailsPage />} />
                <Route path="/activity" element={<ActivityPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

