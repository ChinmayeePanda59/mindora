import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { AuthLayout } from './AuthLayout.jsx';
import { InputField, SelectField } from '../../components/common/FormInputs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { useAuth, getHomePathForRole } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';

const ROLE_OPTIONS = [
  { value: 'student', label: 'Student' },
  { value: 'mentor', label: 'Faculty Mentor (Invite code if enabled)' },
  { value: 'counsellor', label: 'Counsellor (Invite code if enabled)' },
  { value: 'admin', label: 'College Admin (Invite code if enabled)' },
];

export function RegisterPage() {
  const { register, isAuthenticated, user } = useAuth();
  const { notify } = useNotifications();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    department: '',
    yearOfStudy: '',
    specialization: '',
    inviteCode: '',
  });
  const [showStaffOptions, setShowStaffOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated && user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  const updateField = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError('Full name, email, and password are required.');
      return;
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        department: form.department.trim(),
        yearOfStudy: form.role === 'student' ? form.yearOfStudy.trim() : '',
        specialization:
          form.role === 'mentor' || form.role === 'counsellor'
            ? form.specialization.trim()
            : '',
        inviteCode: form.inviteCode.trim(),
      });

      notify({
        type: 'success',
        title: 'Account created',
        message: `Welcome to MINDORA, ${createdUser.name}.`,
      });
      navigate(getHomePathForRole(createdUser.role), { replace: true });
    } catch (err) {
      setError(err?.message || 'Registration could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      heading="Create your MINDORA account"
      subheading="Student registration takes under a minute. Your wellbeing data stays private."
    >
      {error && (
        <ErrorMessage
          title="Registration error"
          message={error}
          onDismiss={() => setError('')}
        />
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <InputField
          id="reg-name"
          label="Full name"
          placeholder="Aarav Sharma"
          value={form.name}
          onChange={updateField('name')}
          required
        />

        <InputField
          id="reg-email"
          label="Campus email"
          type="email"
          autoComplete="email"
          placeholder="aarav@campus.edu"
          value={form.email}
          onChange={updateField('email')}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <InputField
            id="reg-password"
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="Min. 8 characters"
            value={form.password}
            onChange={updateField('password')}
            required
          />
          <InputField
            id="reg-confirm"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat password"
            value={form.confirmPassword}
            onChange={updateField('confirmPassword')}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <InputField
            id="reg-dept"
            label="Department"
            placeholder="Computer Science"
            value={form.department}
            onChange={updateField('department')}
          />

          {form.role === 'student' ? (
            <InputField
              id="reg-year"
              label="Year of study"
              placeholder="2nd Year"
              value={form.yearOfStudy}
              onChange={updateField('yearOfStudy')}
            />
          ) : form.role === 'mentor' || form.role === 'counsellor' ? (
            <InputField
              id="reg-spec"
              label="Specialization"
              placeholder="Academic / Wellbeing"
              value={form.specialization}
              onChange={updateField('specialization')}
            />
          ) : (
            <div />
          )}
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowStaffOptions((prev) => !prev)}
            className="text-xs font-medium text-lavender-700 hover:text-lavender-800 underline-offset-4 hover:underline"
          >
            {showStaffOptions
              ? 'Hide staff / admin role selector'
              : 'Registering as Faculty Mentor, Counsellor, or Admin?'}
          </button>

          {showStaffOptions && (
            <div className="mt-3 p-4 rounded-2xl bg-lavender-50/70 border border-lavender-100 space-y-3">
              <SelectField
                id="reg-role"
                label="Account role"
                value={form.role}
                onChange={updateField('role')}
                options={ROLE_OPTIONS}
              />
              {form.role !== 'student' && (
                <InputField
                  id="reg-invite"
                  label="Invite code (if configured by campus)"
                  placeholder="Enter staff or admin invite code"
                  value={form.inviteCode}
                  onChange={updateField('inviteCode')}
                />
              )}
            </div>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          loading={submitting}
          leftIcon={UserPlus}
          className="w-full"
        >
          Create account
        </Button>
      </form>

      <p className="text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-lavender-700 hover:text-lavender-800 underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
