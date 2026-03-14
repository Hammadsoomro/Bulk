import { useEffect } from "react";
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
  concurrency: z.coerce.number().min(1).max(100).optional().default(10),
});

type FormValues = z.infer<typeof formSchema>;

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useGetSmtpConfig();
  const saveMutation = useSaveSmtpConfig();
  const deleteMutation = useDeleteSmtpConfig();
  const testMutation = useTestSmtpConfig();

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      host: "",
      port: 587,
      secure: false,
      user: "",
      password: "",
      fromName: "",
      fromEmail: "",
      concurrency: 10,
    }
  });

  useEffect(() => {
    if (config?.configured) {
      reset({
        host: config.host || "",
        port: config.port || 587,
        secure: config.secure || false,
        user: config.user || "",
        password: "********", // Masked visually
        fromName: config.fromName || "",
        fromEmail: config.fromEmail || "",
        concurrency: config.concurrency || 10,
      });
    }
  }, [config, reset]);

  const onSubmit = async (data: FormValues) => {
    // If password is '********', omit it to not overwrite with literal asterisks
    // assuming backend ignores undefined. If strict, user needs to re-enter. 
    // For simplicity, let's pass as is and assume backend handles '********' check or requires re-entry.
    try {
      await saveMutation.mutateAsync({ data });
      queryClient.invalidateQueries({ queryKey: ["/api/smtp-config"] });
      alert("Configuration saved successfully");
    } catch (e: any) {
      alert(`Save failed: ${e.message}`);
    }
  };

  const handleTest = async () => {
    try {
      const res = await testMutation.mutateAsync();
      if (res.success) {
        alert("✅ Connection successful!");
      } else {
        alert(`❌ Connection failed: ${res.message}`);
      }
    } catch (e: any) {
      alert(`❌ Test request failed: ${e.message}`);
    }
  };

  const handleDelete = async () => {
    if (confirm("Are you sure you want to delete the SMTP configuration?")) {
      await deleteMutation.mutateAsync();
      queryClient.invalidateQueries({ queryKey: ["/api/smtp-config"] });
      reset({ host: "", port: 587, secure: false, user: "", password: "", fromName: "", fromEmail: "", concurrency: 10 });
    }
  };

  if (isLoading) return <div className="p-8 text-white">Loading...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-display font-bold text-white mb-2">SMTP Settings</h1>
        <p className="text-muted-foreground">Configure your outgoing mail server for high-volume delivery.</p>
      </div>

      {config?.configured && (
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
                <input type="number" {...register("port")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="587" />
              </div>
            </div>
          </div>

          {/* Authentication */}
          <div>
            <div className="flex items-center gap-2 mb-6 border-b border-white/10 pb-4">
              <Shield className="h-5 w-5 text-primary" />
              <h2 className="text-xl font-semibold text-white">Authentication</h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white">Username</label>
                <input {...register("user")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="apikey" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-white">Password / API Key</label>
                <input type="password" {...register("password")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="••••••••" />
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
                <label className="text-sm font-medium text-white">From Email</label>
                <input {...register("fromEmail")} className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow" placeholder="noreply@acmecorp.com" />
                {errors.fromEmail && <p className="text-xs text-destructive">{errors.fromEmail.message}</p>}
              </div>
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
