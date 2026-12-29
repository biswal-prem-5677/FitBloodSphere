import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { sdk } from '@/services/sdk';
import { setUser } from '@/store/userSlice';
import { GENERIC_AUTH } from '@/config/app.config';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import AuthLayout from './AuthLayout';

export default function EmailVerification() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const handleVerify = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await sdk.session.verifyEmail({ email, code });
      if (!result.ok) {
        setError(result.error?.message || 'Verification failed.');
        return;
      }
      const user = await sdk.session.getUser();
      if (!user) {
        setError('Your email was confirmed, but no session was returned. Please sign in.');
        return;
      }
      dispatch(setUser(user));
      navigate(GENERIC_AUTH.redirectAfterAuth ?? '/', { replace: true });
    } catch (err) {
      setError(err?.message || 'Unexpected verification error.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await sdk.session.resendVerificationCode({ emailAddress: email });
      if (result.ok) setNotice('A new confirmation email has been requested.');
      else setError(result.error?.message || 'Could not resend the confirmation email.');
    } catch (err) {
      setError(err?.message || 'Could not resend the confirmation email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Verify your email" description="Enter the six-digit code from your confirmation email." icon="MailCheck">
      <form onSubmit={handleVerify} className="flex flex-col gap-3">
        <div className="space-y-1">
          <Label htmlFor="email">Email address</Label>
          <Input id="email" type="email" placeholder="you@example.com" value={email}
            onChange={(event) => setEmail(event.target.value)} required autoFocus className="h-9" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="code">Verification code</Label>
          <Input id="code" type="text" inputMode="numeric" autoComplete="one-time-code"
            placeholder="Enter code" value={code} onChange={(event) => setCode(event.target.value)}
            required className="h-9 text-center text-lg tracking-widest" />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-success">{notice}</p>}
        <Button type="submit" disabled={loading} className="w-full h-9">{loading ? 'Verifying…' : 'Verify email'}</Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        Didn't receive a code?{' '}
        <button type="button" onClick={handleResend} disabled={loading || !email.trim()}
          className="font-medium text-primary transition-colors hover:text-primary/80 disabled:opacity-50">
          Resend confirmation email
        </button>
      </p>
    </AuthLayout>
  );
}
