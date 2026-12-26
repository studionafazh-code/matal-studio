// Creates a sign-in code for the loyalty card and emails it. Reachable only through the card's server (x-gate). Its own form, apart from the menu's.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const BASIC = ["mailinator.com", "yopmail.com", "guerrillamail.com", "10minutemail.com", "temp-mail.org", "tempmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com", "maildrop.cc", "throwawaymail.com", "mail.tm", "moakt.com", "fakeinbox.com"];
let blocked: Set<string> | null = null;
async function isDisposable(domain: string) {
  if (!blocked) try { const r = await fetch("https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf", { signal: AbortSignal.timeout(4000) }); if (r.ok) blocked = new Set([...BASIC, ...(await r.text()).split("\n").map((s) => s.trim()).filter(Boolean)]); } catch { /* the short list still applies */ }
  const list = blocked ?? new Set(BASIC), parts = domain.split("."); return parts.some((_, i) => i < parts.length - 1 && list.has(parts.slice(i).join(".")));
}
async function receivesMail(domain: string) {
  try { const d = await (await fetch(`https://cloudflare-dns.com/dns-query?type=MX&name=${encodeURIComponent(domain)}`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(4000) })).json(); if (d.Status === 3) return false; return d.Status !== 0 || (d.Answer ?? []).some((a: { type: number; data: string }) => a.type === 15 && !/^\d+ \.$/.test(a.data)); } catch { return true; }
}
const html = (code: string) => `<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;background:#f3f0ea;font-family:Tahoma,Arial,sans-serif"><table role="presentation" width="100%"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="440" cellspacing="0" style="max-width:440px;width:100%;background:#fff;border-radius:18px;overflow:hidden"><tr><td style="background:#1f2633;border-bottom:5px solid #cca97d;padding:24px 28px;color:#fff;font-size:21px;font-weight:bold">مطل لويلتي كارد</td></tr><tr><td style="padding:28px;color:#1f2633;font-size:16px;line-height:1.8">ده كود الدخول للوحة محلك:<div dir="ltr" style="margin:18px 0;padding:18px;background:#f3f0ea;border-radius:12px;text-align:center;font-size:36px;letter-spacing:9px;font-weight:bold">${code}</div>اكتبه في الموقع خلال ساعة. لو ما طلبتش الكود، سيب الرسالة ومحدش هيقدر يدخل من غيره.</td></tr></table></td></tr></table></body></html>`;
const RESEND = Deno.env.get("RESEND_API_KEY")?.trim(), FROM = Deno.env.get("MAIL_FROM")?.trim(), PASS = Deno.env.get("GMAIL_APP_PASSWORD")?.replace(/\s/g, "");
const subject = (c: string) => `${c} كود الدخول لمطل لويلتي كارد`, text = (c: string) => `كود الدخول: ${c}\nصالح لمدة ساعة.`;
async function byResend(to: string, c: string) { const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${RESEND}`, "content-type": "application/json" }, body: JSON.stringify({ from: FROM, to: [to], subject: subject(c), text: text(c), html: html(c) }), signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(`resend ${r.status}`); }
async function byGmail(sender: string, to: string, c: string) { await nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: sender, pass: PASS }, connectionTimeout: 10000 }).sendMail({ from: `"مطل لويلتي كارد" <${sender}>`, to, subject: subject(c), text: text(c), html: html(c) }); }
const FORM = "263594154901056"; // the card's own form, a copy of the menu's, so the mail carries the card's name
async function byForm(to: string, c: string) {
  const body = new FormData(); body.set("formID", FORM); body.set("q2_q2_email0", to); body.set("q4_code", c);
  const r = await fetch(`https://submit.jotform.com/submit/${FORM}`, { method: "POST", body, signal: AbortSignal.timeout(15000) }), page = await r.text(); if (!r.ok || !/thank you|received/i.test(page)) throw new Error(`form mailer ${r.status}`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "forbidden" }, 405);
  try {
    const { email, ip } = await req.json(); if (typeof email !== "string" || !/^[^\s@<>"',;:]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) return json({ error: "bad_email" }, 400);
    const { data: gate, error } = await db.rpc("card_otp_gate", { p_gate: req.headers.get("x-gate"), p_email: email, p_ip: ip ?? null });
    if (error) return error.message === "forbidden" ? json({ error: "forbidden" }, 403) : (() => { throw error; })();
    if (!gate.ok) return json(gate, 429);
    const domain = email.split("@")[1]; if (await isDisposable(domain)) return json({ error: "disposable" }, 400); if (!(await receivesMail(domain))) return json({ error: "bad_domain" }, 400);
    const link = await db.auth.admin.generateLink({ type: "magiclink", email }); if (link.error) throw link.error;
    const code = link.data.properties.email_otp, old = () => PASS ? byGmail(gate.sender, email, code) : byForm(email, code);
    if (RESEND && FROM) await byResend(email, code).catch((e) => { console.error("card-send-code", e.message); return old(); }); else await old();
    return json({ ok: true, digits: code.length });
  } catch (e) { console.error("card-send-code", e instanceof Error ? e.message : "error"); return json({ error: "server" }, 500); }
});
