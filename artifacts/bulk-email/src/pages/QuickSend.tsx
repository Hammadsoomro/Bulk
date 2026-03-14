import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateCampaign, useAddRecipients, useSendCampaign } from "@workspace/api-client-react";
import { Zap, Send, Users, Mail, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";

const COUNT_PRESETS = [1000, 2000, 5000];

export function QuickSend() {
  const [, navigate] = useLocation();

  const [emailsRaw, setEmailsRaw] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyHtml, setBodyHtml] = useState("<p>Hello,</p><p>Your message here.</p>");
  const [countMode, setCountMode] = useState<number | "custom">(1000);
  const [customCount, setCustomCount] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const createCampaign = useCreateCampaign();
  const addRecipients = useAddRecipients();
  const sendCampaign = useSendCampaign();

  const totalCount = countMode === "custom" ? parseInt(customCount) || 0 : countMode;

  const parseEmails = () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const raw = emailsRaw
      .split(/[\n,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => emailRegex.test(e));
    return [...new Set(raw)];
  };

  const buildRecipientList = (emails: string[]): string[] => {
    if (emails.length === 0) return [];
    if (totalCount <= emails.length) return emails.slice(0, totalCount);
    const result: string[] = [];
    while (result.length < totalCount) {
      const remaining = totalCount - result.length;
      result.push(...emails.slice(0, Math.min(remaining, emails.length)));
    }
    return result;
  };

  const handleSend = async () => {
    const emails = parseEmails();
    if (emails.length === 0) {
      setErrorMsg("Kam se kam ek valid email address daalna zaroori hai.");
      setStatus("error");
      return;
    }
    if (!subject.trim()) {
      setErrorMsg("Subject field khali nahi hona chahiye.");
      setStatus("error");
      return;
    }
    if (!bodyHtml.trim()) {
      setErrorMsg("Email body khali nahi honi chahiye.");
      setStatus("error");
      return;
    }
    if (totalCount < 1) {
      setErrorMsg("Send count 1 se zyada hona chahiye.");
      setStatus("error");
      return;
    }

    setStatus("loading");
    setErrorMsg("");

    try {
      const campaign = await createCampaign.mutateAsync({
        data: {
          name: `Quick Send — ${subject.slice(0, 40)}`,
          subject,
          bodyHtml,
        },
      });

      const recipientList = buildRecipientList(emails);

      const CHUNK = 500;
      for (let i = 0; i < recipientList.length; i += CHUNK) {
        const chunk = recipientList.slice(i, i + CHUNK);
        await addRecipients.mutateAsync({
          id: campaign.id,
          data: { emails: chunk },
        });
      }

      await sendCampaign.mutateAsync({ id: campaign.id });

      navigate(`/campaigns/${campaign.id}`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Kuch masla aa gaya. Dobara koshish karein.";
      setErrorMsg(msg);
      setStatus("error");
    }
  };

  const emailCount = parseEmails().length;

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white">Quick Send</h1>
        </div>
        <p className="text-muted-foreground ml-12">Email address daalo, count chuno, Send karo — ek second mein!</p>
      </div>

      {status === "error" && (
        <div className="bg-red-500/10 border border-red-500/25 rounded-xl p-4 text-red-300 text-sm">
          ❌ {errorMsg}
        </div>
      )}

      <div className="space-y-5">
        {/* Email Addresses */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold text-white">Recipient Emails</h2>
            {emailCount > 0 && (
              <span className="ml-auto text-xs bg-primary/15 text-primary px-2.5 py-1 rounded-full font-mono font-semibold">
                {emailCount.toLocaleString()} unique emails
              </span>
            )}
          </div>
          <textarea
            value={emailsRaw}
            onChange={(e) => setEmailsRaw(e.target.value)}
            rows={6}
            placeholder={"email1@gmail.com\nemail2@yahoo.com\nemail3@hotmail.com\n...\n(Ek per line ya comma se alag karein)"}
            className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-sm placeholder:text-white/25 resize-none focus:outline-none focus:border-primary/50"
          />
          <p className="text-xs text-muted-foreground">Emails ko ek per line ya comma/semicolon se alag karein</p>
        </div>

        {/* Count Selector */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Send className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold text-white">Kitni Emails Bhejna Hai?</h2>
          </div>
          <p className="text-xs text-muted-foreground -mt-1">
            Agar emails kam hain count se, toh list repeat hogi. Agar zyada hain, slice hogi.
          </p>
          <div className="flex flex-wrap gap-3">
            {COUNT_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCountMode(c)}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                  countMode === c
                    ? "bg-primary text-white border-primary shadow-lg shadow-primary/30"
                    : "bg-black/40 text-white/70 border-white/10 hover:border-primary/50 hover:text-white"
                }`}
              >
                {c.toLocaleString()}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCountMode("custom")}
              className={`px-5 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                countMode === "custom"
                  ? "bg-primary text-white border-primary shadow-lg shadow-primary/30"
                  : "bg-black/40 text-white/70 border-white/10 hover:border-primary/50 hover:text-white"
              }`}
            >
              Custom
            </button>
          </div>
          {countMode === "custom" && (
            <input
              type="number"
              min={1}
              placeholder="Apna number daalo (e.g. 3000)"
              value={customCount}
              onChange={(e) => setCustomCount(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-primary/50"
            />
          )}
          {totalCount > 0 && (
            <div className="flex items-center gap-2 mt-1">
              <div className="h-2 flex-1 bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-blue-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (totalCount / 5000) * 100)}%` }}
                />
              </div>
              <span className="text-xs text-primary font-mono font-semibold">{totalCount.toLocaleString()} emails</span>
            </div>
          )}
        </div>

        {/* Subject & Body */}
        <div className="bg-white/3 border border-white/8 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold text-white">Email Content</h2>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-white/70 font-medium">Subject Line</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Aapki email ka subject..."
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-primary/50"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm text-white/70 font-medium">Email Body (HTML)</label>
            <textarea
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              rows={8}
              placeholder="<p>Hello,</p><p>Aapka message yahan likho...</p>"
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-sm font-mono resize-y focus:outline-none focus:border-primary/50"
            />
            <p className="text-xs text-muted-foreground">HTML formatting use kar saktay hain</p>
          </div>
        </div>

        {/* Send Button */}
        <div className="flex items-center gap-4">
          <button
            onClick={handleSend}
            disabled={status === "loading"}
            className={`flex-1 flex items-center justify-center gap-3 py-4 rounded-2xl text-base font-bold transition-all ${
              status === "loading"
                ? "bg-primary/50 text-white/60 cursor-not-allowed"
                : "bg-gradient-to-r from-primary to-blue-600 text-white hover:opacity-90 shadow-xl shadow-primary/30 hover:shadow-primary/50 active:scale-[0.99]"
            }`}
          >
            {status === "loading" ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Campaign bana raha hoon aur send kar raha hoon...
              </>
            ) : (
              <>
                <Zap className="h-5 w-5" />
                {totalCount > 0 ? `${totalCount.toLocaleString()} Emails Abhi Bhejo` : "Send Karo"}
                <Send className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        <div className="flex items-start gap-2 text-xs text-muted-foreground bg-white/3 border border-white/5 rounded-xl p-3">
          <Mail className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
          <p>
            <strong className="text-white/60">Sending speed</strong> — Pehle SMTP Settings mein App Password save karen.
            Send karne ke baad Campaign Detail page pe live progress dekh sakte hain.
          </p>
        </div>
      </div>
    </div>
  );
}
