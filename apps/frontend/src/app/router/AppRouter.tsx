import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout } from "@/app/layouts/AdminLayout";
import { ProtectedRoute } from "@/app/router/ProtectedRoute";
import { PublicOnlyRoute } from "@/app/router/PublicOnlyRoute";
import { LoadingState } from "@/components/shared/LoadingState";
import { LoginPage } from "@/pages/auth/LoginPage";

const DashboardPage = lazy(() => import("@/pages/dashboard/DashboardPage"));
const ProjectsPage = lazy(() => import("@/pages/projects/ProjectsPage"));
const ProjectDetailPage = lazy(() => import("@/pages/projects/ProjectDetailPage"));
const MonitoringPage = lazy(() => import("@/pages/monitoring/MonitoringPage"));
const CatalogPage = lazy(() => import("@/pages/catalog/CatalogPage"));
const SettingsPage = lazy(() => import("@/pages/settings/SettingsPage"));

function LazyPage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingState rows={4} />}>{children}</Suspense>;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route
              path="/dashboard"
              element={
                <LazyPage>
                  <DashboardPage />
                </LazyPage>
              }
            />
            <Route
              path="/projects"
              element={
                <LazyPage>
                  <ProjectsPage />
                </LazyPage>
              }
            />
            <Route
              path="/projects/:id"
              element={
                <LazyPage>
                  <ProjectDetailPage />
                </LazyPage>
              }
            />
            <Route path="/rab" element={<Navigate to="/projects" replace />} />
            <Route path="/rab/*" element={<Navigate to="/projects" replace />} />
            <Route
              path="/catalog"
              element={
                <LazyPage>
                  <CatalogPage />
                </LazyPage>
              }
            />
            <Route path="/ahsp" element={<Navigate to="/projects" replace />} />
            <Route
              path="/monitoring"
              element={
                <LazyPage>
                  <MonitoringPage />
                </LazyPage>
              }
            />
            <Route path="/reports" element={<Navigate to="/projects" replace />} />
            <Route
              path="/settings"
              element={
                <LazyPage>
                  <SettingsPage />
                </LazyPage>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
