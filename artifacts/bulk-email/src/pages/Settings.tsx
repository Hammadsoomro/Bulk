import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  useGetSmtpConfig, 
  useSaveSmtpConfig, 
  useDeleteSmtpConfig, 
  useTestSmtpConfig 
} from "@workspace/api-client-react";
import { Server, Shield, Mail, Zap, CheckCircle2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

const formSchema = z.object({
  host: z.string().min(1, "Host is required"),
  port: z.coerce.number().min(1).max(65535),
  secure: z.boolean(),
  user: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
  fromName: z.string().optional(),
  fromEmail: z.string().email("Valid email required"),
  maskedEmails: z.array(z.string()).optional().default([]),
  concurrency: z.coerce.number().min(1).max(100).optional().default(10),
});

type FormValues = z.infer<typeof formSchema>;

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useGetSmtpConfig();
  const saveMutation = useSaveSmtpConfig();
  const deleteMutation = useDeleteSmtpConfig();
  const testMutation = useTestSmtpConfig();

  const GMAIL_DEFAULTS = {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    user: "jasminjasmin7871@gmail.com",
    password: "",
    fromName: "",
    fromEmail: "jasminjasmin7871@gmail.com",
    concurrency: 10,
  };

  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [maskedEmailInput, setMaskedEmailInput] = useState("");

  const { register, handleSubmit, reset, watch, setValue, getValues, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { ...GMAIL_DEFAULTS, maskedEmails: [] },
    mode: "onChange"
  });

  const maskedEmails = watch("maskedEmails");

  // Ensure maskedEmails stays in sync with form state
  useEffect(() => {
    if (maskedEmails && Array.isArray(maskedEmails)) {
      // This keeps the field registered and in the form state
    }
  }, [maskedEmails]);

  useEffect(() => {
    if (config?.configured) {
      reset({
        host: config.host || GMAIL_DEFAULTS.host,
        port: config.port || GMAIL_DEFAULTS.port,
        secure: config.secure ?? true,
        user: config.user || GMAIL_DEFAULTS.user,
        password: "",
        fromName: config.fromName || "",
        fromEmail: config.fromEmail || GMAIL_DEFAULTS.fromEmail,
        maskedEmails: config.maskedEmails || [],
        concurrency: config.concurrency || 10,
      });
    }
  }, [config, reset]);

  const onSubmit = async (data: FormValues) => {
    try {
      // Get the current maskedEmails array from form state
      const currentMaskedEmails = getValues("maskedEmails");
      console.log("📤 Submitting form data:", { ...data, maskedEmails: currentMaskedEmails });

      const submitData = {
        ...data,
        maskedEmails: currentMaskedEmails && currentMaskedEmails.length > 0 ? currentMaskedEmails : undefined,
      };

      console.log("📤 Final submit data:", submitData);
      const result = await saveMutation.mutateAsync({ data: submitData });
      console.log("✅ Save response:", result);

      queryClient.invalidateQueries({ queryKey: ["/api/smtp-config"] });
      setSaveSuccess(true);
      setTestResult(null);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (e: any) {
      console.error("❌ Save error:", e);
      alert(`Save failed: ${e.message}`);
    }
  };

  const handleTest = async () => {
    setTestResult(null);
    try {
      const res = await testMutation.mutateAsync();
      setTestResult({ success: res.success, message: res.message });
    } catch (e: any) {
      setTestResult({ success: false, message: e.message || "Test request failed. Is config saved?" });
    }
  };

  const handleDelete = async () => {
    if (confirm("Are you sure you want to delete the SMTP configuration?")) {
      try {
        await deleteMutation.mutateAsync();
        queryClient.invalidateQueries({ queryKey: ["/api/smtp-config"] });
        reset({ host: "", port: 587, secure: false, user: "", password: "", fromName: "", fromEmail: "", concurrency: 10 });
      } catch (error) {
        console.error("Failed to delete SMTP config", error);
        alert("Failed to delete SMTP configuration. Please try again.");
      }
    }
  };

  if (isLoading) return <div className="p-8 text-white">Loading...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-display font-bold text-white mb-2">SMTP Settings</h1>
        <p className="text-muted-foreground">Configure your outgoing mail server for high-volume delivery.</p>
      </div>

      {saveSuccess && (
        <div className="bg-green-500/10 border border-green-500/25 rounded-xl p-4 flex items-center gap-3 text-green-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <p className="font-semibold">Configuration saved! Ab Test Connection dabayein.</p>
        </div>
      )}

      {config?.configured && !saveSuccess && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 flex items-start gap-4">
          <CheckCircle2 className="h-6 w-6 text-green-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-green-400 font-semibold mb-1">SMTP Configured</h4>
            <p className="text-sm text-green-400/80">Your email server is currently set up and ready to send campaigns.</p>
          </div>
        </div>
      )}

      <div className="glass-panel rounded-3xl p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          
          {/* Server Settings */}
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <Server className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-semibold text-white">Server Connection</h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-8 space-y-2">
                <label className="text-sm font-medium text-white">SMTP Host</label>
                <input {...register("host")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="smtp.sendgrid.net" />
                {errors.host && <p className="text-xs text-destructive">{errors.host.message}</p>}
              </div>
              <div className="md:col-span-4 space-y-2">
                <label className="text-sm font-medium text-white">Port</label>
                <input type="number" {...register("port")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="465" />
              </div>
            </div>
          </div>

          {/* Authentication */}
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <Shield className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-semibold text-white">Authentication</h2>
            </div>

            <div className="mb-5 bg-yellow-500/10 border border-yellow-500/25 rounded-xl p-4 text-sm text-yellow-300">
              <strong>Gmail Users:</strong> Apna regular password <em>kaam nahi karega</em>. Gmail account mein jaake{" "}
              <strong>App Password</strong> banayein:{" "}
              <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="underline text-yellow-200">
                myaccount.google.com/apppasswords
              </a>
              . Wahan generate hone wala 16-character password yahan daalein. (2-Step Verification pehle on honi chahiye.)
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white">Gmail ID (Username)</label>
                <input {...register("user")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="jasminjasmin7871@gmail.com" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white">App Password</label>
                <input type="password" {...register("password")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="16-character App Password daalein" autoComplete="new-password" />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>
            </div>
            
            <label className="flex items-center gap-3 cursor-pointer p-4 bg-black/20 rounded-xl border border-white/5 hover:bg-black/40 transition-colors w-max">
              <input type="checkbox" {...register("secure")} className="w-5 h-5 rounded border-white/20 text-primary focus:ring-primary/50 bg-black/40" />
              <span className="text-sm font-medium text-white">Use TLS (Secure)</span>
            </label>
          </div>

          {/* Sender Identity */}
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <Mail className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-semibold text-white">Sender Identity</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white">From Name (Optional)</label>
                <input {...register("fromName")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="Acme Corp" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white">From Email (Primary)</label>
                <input {...register("fromEmail")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="noreply@acmecorp.com" />
                {errors.fromEmail && <p className="text-xs text-destructive">{errors.fromEmail.message}</p>}
              </div>
            </div>
          </div>

          {/* Email Masking */}
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <Mail className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-semibold text-white">Email Masking (Optional)</h2>
            </div>

            <div className="mb-4 bg-blue-500/10 border border-blue-500/25 rounded-xl p-4 text-sm text-blue-300">
              <p className="font-semibold mb-1">Recipients ko different sender emails se emails dein</p>
              <p className="text-xs leading-relaxed">Alag alag recipient ko alag alag "from" email address se mail milega, but sab same SMTP server se jayenge. Primary email se kam na chalega to yahan alternate emails add karein.</p>
            </div>

            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  type="email"
                  value={maskedEmailInput}
                  onChange={(e) => setMaskedEmailInput(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const email = maskedEmailInput.trim();
                      if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !maskedEmails.includes(email)) {
                        setValue("maskedEmails", [...maskedEmails, email]);
                        setMaskedEmailInput("");
                      }
                    }
                  }}
                  placeholder="alternate@example.com"
                  className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow"
                />
                <button
                  type="button"
                  onClick={() => {
                    const email = maskedEmailInput.trim();
                    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !maskedEmails.includes(email)) {
                      setValue("maskedEmails", [...maskedEmails, email]);
                      setMaskedEmailInput("");
                    }
                  }}
                  className="px-4 py-3 bg-primary/20 hover:bg-primary/30 text-primary rounded-xl font-medium transition-colors"
                >
                  Add
                </button>
              </div>

              {maskedEmails && maskedEmails.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Added Emails ({maskedEmails.length})</p>
                  <div className="flex flex-wrap gap-2">
                    {maskedEmails.map((email, idx) => (
                      <div key={idx} className="bg-primary/20 border border-primary/30 rounded-lg px-3 py-2 flex items-center gap-2 text-sm text-white">
                        <span>{email}</span>
                        <button
                          type="button"
                          onClick={() => setValue("maskedEmails", maskedEmails.filter((_, i) => i !== idx))}
                          className="ml-1 text-destructive hover:text-destructive/80 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Performance */}
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <Zap className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-semibold text-white">Performance Tuning</h2>
            </div>
            
            <div className="space-y-2 max-w-sm">
              <label className="text-sm font-medium text-white flex justify-between">
                <span>Parallel Connections</span>
                <span className="text-primary font-mono bg-primary/10 px-2 py-0.5 rounded text-xs">Max: 100</span>
              </label>
              <input type="number" {...register("concurrency")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="10" />
              <p className="text-xs text-muted-foreground mt-2">Higher concurrency increases send rate (up to 5,000/min) but requires a capable SMTP provider.</p>
            </div>
          </div>

          {testResult && (
            <div className={`rounded-xl p-4 text-sm flex items-start gap-3 ${testResult.success ? "bg-green-500/10 border border-green-500/25 text-green-300" : "bg-red-500/10 border border-red-500/25 text-red-300"}`}>
              <span className="text-lg leading-none">{testResult.success ? "✅" : "❌"}</span>
              <div>
                <p className="font-semibold mb-1">{testResult.success ? "Connection Successful!" : "Connection Failed"}</p>
                <p className="leading-relaxed">{testResult.message}</p>
                {!testResult.success && (
                  <p className="mt-2 text-yellow-300 text-xs">
                    <strong>Tip:</strong> Pehle <strong>Save Configuration</strong> dabayein, phir Test karein. Gmail ke liye App Password zaroori hai.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-6 border-t border-white/10">
            {config?.configured ? (
               <Button type="button" variant="ghost" onClick={handleDelete} className="text-destructive hover:text-destructive hover:bg-destructive/10">
                 <Trash2 className="mr-2 h-4 w-4" /> Delete Config
               </Button>
            ) : <div/>}

            <div className="flex gap-4">
              <Button type="button" variant="outline" onClick={handleTest} disabled={testMutation.isPending} className="border-white/20">
                {testMutation.isPending ? "Testing..." : "Test Connection"}
              </Button>
              <Button type="submit" disabled={saveMutation.isPending} className="px-8 shadow-lg shadow-primary/20">
                {saveMutation.isPending ? "Saving..." : "Save Configuration"}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
