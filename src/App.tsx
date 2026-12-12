import { BrowserRouter, Route, Routes } from 'react-router-dom';
import GeminiChatbot from './components/GeminiChatbot';
import ShapLoadingScreen from './components/ShapLoadingScreen';
import { AppProvider } from './context/AppContext';
import BorrowerDashboard from './pages/BorrowerDashboard';
import DistrictIntelligencePage from './pages/DistrictIntelligencePage';
import EarlyWarningPage from './pages/EarlyWarningPage';
import FairnessAuditPage from './pages/FairnessAuditPage';
import FinTeachPage from './pages/FinTeachPage';
import InstitutionDetailPage from './pages/InstitutionDetailPage';
import LandingPage from './pages/LandingPage';
import LenderDashboard from './pages/LenderDashboard';
import LenderDirectoryPage from './pages/LenderDirectoryPage';
import LoginPage from './pages/LoginPage';
import MsmeExplorerPage from './pages/MsmeExplorerPage';
import NotFound from './pages/NotFound';
import ReportsPage from './pages/ReportsPage';
import SectorAnalyticsPage from './pages/SectorAnalyticsPage';
import SettingsPage from './pages/SettingsPage';
import UnderwritingPage from './pages/UnderwritingPage';

export default function App() {
  return (
    <AppProvider>
      <ShapLoadingScreen />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/lender" element={<LenderDashboard />} />
          <Route path="/underwriting" element={<UnderwritingPage />} />
          <Route path="/borrower" element={<BorrowerDashboard />} />
          <Route path="/finteach" element={<FinTeachPage />} />
          <Route path="/alerts" element={<EarlyWarningPage />} />
          <Route path="/early-warning" element={<EarlyWarningPage />} />
          <Route path="/fairness" element={<FairnessAuditPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/ecosystem/lenders" element={<LenderDirectoryPage />} />
          <Route path="/ecosystem/lenders/:id" element={<InstitutionDetailPage />} />
          <Route path="/ecosystem/msme" element={<MsmeExplorerPage />} />
          <Route path="/ecosystem/districts" element={<DistrictIntelligencePage />} />
          <Route path="/ecosystem/sectors" element={<SectorAnalyticsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <GeminiChatbot />
      </BrowserRouter>
    </AppProvider>
  );
}
