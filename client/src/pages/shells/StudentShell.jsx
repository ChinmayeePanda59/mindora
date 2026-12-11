import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { HelpNowModal } from '../../components/support/HelpNowModal.jsx';

export function StudentShell() {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <>
      <DashboardLayout
        title="Student Wellbeing Space"
        subtitle="Check in daily, track your personal trends, and reach support whenever you need it."
        rightAction={
          <div className="flex items-center gap-2">
            <Link to="/student/checkin" className="hidden sm:inline-block">
              <Button variant="secondary" size="sm">
                Daily Check-In
              </Button>
            </Link>
            <Button
              variant="danger"
              size="sm"
              leftIcon={LifeBuoy}
              onClick={() => setHelpOpen(true)}
            >
              I Need Help Now
            </Button>
          </div>
        }
      />
      <HelpNowModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
