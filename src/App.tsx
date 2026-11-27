import React from 'react';
import { CultureLensProvider, useCultureLens } from './store/useCultureLensStore';
import { LayoutShell } from './components/LayoutShell';
import { ProjectDashboard } from './components/ProjectDashboard';
import { Step1ProjectBrief } from './components/Step1ProjectBrief';
import { Step2AudienceInsights } from './components/Step2AudienceInsights';
import { Step3CulturalTrendBridge } from './components/Step3CulturalTrendBridge';
import { Step4CreativeStudio } from './components/Step4CreativeStudio';
import { Step5CreativeValidation } from './components/Step5CreativeValidation';
import { FinalReportView } from './components/FinalReportView';
import { SettingsView } from './components/SettingsView';

function WorkspaceRouter() {
  const { navSection } = useCultureLens();

  switch (navSection) {
    case 'dashboard':
      return <ProjectDashboard />;
    case 'step1':
      return <Step1ProjectBrief />;
    case 'step2':
      return <Step2AudienceInsights />;
    case 'step3':
      return <Step3CulturalTrendBridge />;
    case 'step4':
      return <Step4CreativeStudio />;
    case 'step5':
      return <Step5CreativeValidation />;
    case 'report':
      return <FinalReportView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <ProjectDashboard />;
  }
}

export default function App() {
  return (
    <CultureLensProvider>
      <LayoutShell>
        <WorkspaceRouter />
      </LayoutShell>
    </CultureLensProvider>
  );
}
