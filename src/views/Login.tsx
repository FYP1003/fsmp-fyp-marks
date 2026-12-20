import { useState } from 'preact/hooks';
import { requestReset, settings, signIn, toast } from '../store/store';

export function Logos({ small }: { small?: boolean }) {
  return (
    <div class={'logos' + (small ? ' print-logos' : '')}>
      <img src="logo_ums.png" alt="Universiti Malaysia Sabah" />
      <img src="logo_fsmp.png" alt="Faculty of Food Science and Nutrition" />
    </div>
  );
}
export function Copyright() {
  return <p class="copy">© {new Date().getFullYear()} Nutrition Programme<br />Faculty of Food Science and Nutrition, Universiti Malaysia Sabah<br />by NOORAA</p>;
}

export function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [forgot, setForgot] = useState(false);

  async function submit(e: Event) {
    e.preventDefault(); setBusy(true); setErr('');
    if (forgot) {
      const m = await requestReset(email);
      setBusy(false);
      if (m) setErr(m); else { toast('If that email has an account, a reset link has been sent.', 'ok'); setForgot(false); }
      return;
    }
    const m = await signIn(email, pw);
    setBusy(false);
    if (m) setErr(/invalid/i.test(m) ? 'Email or password is not valid.' : m);
  }
  return (
    <div class="login"><div class="loginwrap"><div class="card">
      <Logos />
      <div class="brandmark"><div class="logo">FYP</div><div><b>Nutrition FYP2 Marks</b><div class="small muted">{settings.value.course}</div></div></div>
      <h2 style="margin-bottom:12px">{forgot ? 'Reset password' : 'Sign in'}</h2>
      <form onSubmit={submit} class="stack">
        <div class="field"><label>UMS email</label><input type="email" required autocomplete="username" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} /></div>
        {!forgot && <div class="field"><label>Password</label><input type="password" required autocomplete="current-password" value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} /></div>}
        {err && <div class="warnbox">{err}</div>}
        <button class="primary" type="submit" disabled={busy} style="justify-content:center">{busy ? 'Please wait' : forgot ? 'Send reset link' : 'Sign in'}</button>
        <button type="button" class="ghost sm" style="justify-content:center" onClick={() => { setForgot(!forgot); setErr(''); }}>{forgot ? 'Back to sign in' : 'Forgot password?'}</button>
      </form>
      {!forgot && <div class="note" style="margin-top:12px">Sign in with your UMS email and the password given by the coordinator. You will be asked to set your own password on first sign-in.</div>}
      <Copyright />
    </div></div></div>
  );
}
