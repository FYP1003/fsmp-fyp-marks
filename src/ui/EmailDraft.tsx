import { useState } from 'preact/hooks';
import { mailtoLink, outlookLink, type Draft } from '../store/actions';
import { toast } from '../store/store';
import { closeModal } from './primitives';

export function EmailDraft({ d }: { d: Draft }) {
  const [to, setTo] = useState(d.to); const [subject, setSubject] = useState(d.subject); const [body, setBody] = useState(d.body);
  const cur = { to, subject, body };
  async function copy() {
    try { await navigator.clipboard.writeText(`To: ${to}\nSubject: ${subject}\n\n${body}`); toast('Copied. Paste it into a new email.', 'ok'); }
    catch { toast('Copy failed; select the text and copy it manually.', 'error'); }
  }
  return (
    <div class="stack">
      <p class="small muted">The notification has already been sent inside the app. This email is a courtesy copy: open it in Outlook on the web (UMS mail), in the mail app on this device, or copy the text.</p>
      <div class="field"><label>To</label><input type="text" value={to} onInput={(e) => setTo((e.target as HTMLInputElement).value)} /></div>
      <div class="field"><label>Subject</label><input type="text" value={subject} onInput={(e) => setSubject((e.target as HTMLInputElement).value)} /></div>
      <div class="field"><label>Message</label><textarea rows={10} value={body} onInput={(e) => setBody((e.target as HTMLTextAreaElement).value)} /></div>
      <div class="row between">
        <button onClick={closeModal}>Close</button>
        <div class="row">
          <button onClick={() => void copy()}>Copy text</button>
          <a class="sm" style="padding:7px 12px;border:1px solid var(--line);border-radius:8px;text-decoration:none;color:inherit;background:#fff" href={mailtoLink(cur)}>Open in mail app</a>
          <a class="sm primary" style="padding:7px 12px;border-radius:8px;text-decoration:none;color:#fff;background:var(--brand)" href={outlookLink(cur)} target="_blank" rel="noopener">Open in Outlook web</a>
        </div>
      </div>
    </div>
  );
}
