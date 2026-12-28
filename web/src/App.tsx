import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { useLiveState } from "./hooks/useLiveState";
import { CasesPage } from "./pages/CasesPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { SchedulesPage } from "./pages/SchedulesPage";
import { SourcesPage } from "./pages/SourcesPage";
import { TargetsPage } from "./pages/TargetsPage";

export default function App() {
  const { snapshot, status } = useLiveState();
  return (
    <Layout status={status}>
      <Routes>
        <Route path="/" element={<CasesPage snapshot={snapshot} />} />
        <Route path="/cases/:id" element={<CasesPage snapshot={snapshot} />} />
        <Route path="/schedules" element={<SchedulesPage />} />
        <Route path="/targets" element={<TargetsPage />} />
        <Route path="/sources" element={<SourcesPage />} />
        <Route path="/adapters" element={<PlaceholderPage title="Adapters" />} />
        <Route path="/config" element={<PlaceholderPage title="Config & Logs" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
