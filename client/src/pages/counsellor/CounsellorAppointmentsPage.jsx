import { useEffect, useState } from 'react';
import { AppointmentsPanel } from '../../components/support/AppointmentsPanel.jsx';
import { supportApi } from '../../api/supportApi.js';

export function CounsellorAppointmentsPage() {
  const [cases, setCases] = useState([]);

  useEffect(() => {
    supportApi
      .listCases()
      .then((res) => setCases((res.cases || []).filter((c) => c.status !== 'resolved')))
      .catch(() => {});
  }, []);

  return <AppointmentsPanel role="counsellor" cases={cases} />;
}
