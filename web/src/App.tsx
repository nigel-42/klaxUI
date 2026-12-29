import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { useLiveState } from "./hooks/useLiveState";
import { AdaptersPage } from "./pages/AdaptersPage";
import { CasesPage } from "./pages/CasesPage";
import { ConfigPage } from "./pages/ConfigPage";
import { SchedulesPage } from "./pages/SchedulesPage";
import { SourcesPage } from "./pages/SourcesPage";
import { TargetsPage } from "./pages/TargetsPage";

export default function App() {
  const { snapshot, status } = useLiveState();
  return (
    <Layout status={status} snapshot={snapshot}>
      <Routes>
        <Route path="/" element={<CasesPage snapshot={snapshot} />} />
        <Route path="/cases/:id" element={<CasesPage snapshot={snapshot} />} />
        <Route path="/schedules" element={<SchedulesPage />} />
        <Route path="/targets" element={<TargetsPage />} />
        <Route path="/sources" element={<SourcesPage />} />
        <Route path="/adapters" element={<AdaptersPage snapshot={snapshot} />} />
        <Route path="/config" element={<ConfigPage snapshot={snapshot} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
