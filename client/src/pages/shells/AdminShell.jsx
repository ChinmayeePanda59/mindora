import { Lock } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Badge } from '../../components/common/Badge.jsx';

export function AdminShell() {
  return (
    <DashboardLayout
      title="College Admin Analytics"
      subtitle="Aggregated, privacy-protected campus wellbeing metrics and response performance."
      rightAction={
        <Badge tone="blue" className="hidden md:inline-flex">
          <Lock className="h-3 w-3" />
          <span>Aggregated &amp; Anonymized</span>
        </Badge>
      }
    />
  );
}
