import { useEffect, useState } from 'react';
import { AppointmentsPanel } from '../../components/support/AppointmentsPanel.jsx';
import { supportApi } from '../../api/supportApi.js';

export function StudentAppointmentsPage() {
  const [cases, setCases] = useState([]);

  useEffect(() => {
    supportApi
      .listCases()
      .then((res) => setCases(res.cases || []))
      .catch(() => {});
  }, []);

  return <AppointmentsPanel role="student" cases={cases} />;
}
