import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";
import { Alert, Button, Field, Input } from "../components/ui";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [slow, setSlow] = useState(false);

  // The free-tier API sleeps when idle; the first request can take ~20 s.
  // Say so after a few seconds instead of leaving a silent spinner.
  useEffect(() => {
    if (!submitting) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [submitting]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(form);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to pick up where you left off."
      footer={
        <>
          New here?{" "}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {error && <Alert tone="error" className="mb-5">{error}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" placeholder="you@example.com"
            value={form.email} onChange={handleChange} required />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password"
            placeholder="••••••••" value={form.password} onChange={handleChange} required />
        </Field>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? "Logging in…" : "Log in"}
        </Button>
        {slow && (
          <p className="text-center text-xs text-ink-500" role="status">
            Waking the server up. The first login after a quiet spell takes about 20 seconds.
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
