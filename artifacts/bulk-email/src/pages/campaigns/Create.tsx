import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLocation } from "wouter";
import { useCreateCampaign } from "@workspace/api-client-react";
import { ArrowLeft, ArrowRight, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  subject: z.string().min(1, "Subject is required"),
  replyTo: z.string().email("Invalid email").optional().or(z.literal("")),
  bodyHtml: z.string().min(1, "HTML Body is required"),
  bodyText: z.string().optional(),
  recipientEmail: z.string().email("Valid email required").optional().or(z.literal("")),
  batchSize: z.coerce.number().min(1).max(10000).default(1000),
});

type FormValues = z.infer<typeof formSchema>;

export function CreateCampaign() {
  const [, setLocation] = useLocation();
  const createMutation = useCreateCampaign();
  const queryClient = useQueryClient();
  const [isSending, setIsSending] = useState(false);

  const { register, handleSubmit, formState: { errors }, watch } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      subject: "",
      replyTo: "",
      bodyHtml: "",
      bodyText: "",
      recipientEmail: "",
      batchSize: 1000,
    }
  });

  const onSubmit = async (data: FormValues) => {
    try {
      setIsSending(true);
      const payload = {
        name: data.name,
        subject: data.subject,
        replyTo: data.replyTo || undefined,
        bodyHtml: data.bodyHtml,
        bodyText: data.bodyText || undefined,
      };

      const result = await createMutation.mutateAsync({ data: payload });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });

      // If recipient email is provided, add it to the campaign with batch size
      if (data.recipientEmail) {
        const batchSize = data.batchSize || 1000;
        // Create array of emails repeated batchSize times
        const emails = Array(batchSize).fill(data.recipientEmail);

        try {
          await fetch(`/api/campaigns/${result.id}/recipients`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ emails }),
          });

          // Send the campaign automatically
          const sendRes = await fetch(`/api/campaigns/${result.id}/send`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
          });

          if (!sendRes.ok) {
            alert("Campaign created but failed to send. Visit campaign to send manually.");
          }
        } catch (error) {
          console.error("Failed to add recipients or send", error);
          alert("Campaign created but failed to add recipients. Visit campaign to add manually.");
        }
      }

      setLocation(`/campaigns/${result.id}`);
    } catch (error) {
      console.error("Failed to create campaign", error);
      alert("Failed to create campaign. Check console.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <Link href="/campaigns" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-white mb-6 transition-colors">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Campaigns
        </Link>
        <h1 className="text-3xl font-display font-bold text-white mb-2">New Campaign</h1>
        <p className="text-muted-foreground">Draft your message before adding recipients.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="glass-panel p-8 rounded-2xl space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-white">Campaign Name (Internal)</label>
              <input
                {...register("name")}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow"
                placeholder="e.g. Q3 Product Update"
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-white">Recipient Email (Optional)</label>
              <input
                {...register("recipientEmail")}
                type="email"
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow"
                placeholder="user@example.com"
              />
              {errors.recipientEmail && <p className="text-xs text-destructive">{errors.recipientEmail.message}</p>}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-white">Reply-To Email (Optional)</label>
              <input
                {...register("replyTo")}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow"
                placeholder="hello@yourcompany.com"
              />
              {errors.replyTo && <p className="text-xs text-destructive">{errors.replyTo.message}</p>}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-white">Batch Size (How many to send)</label>
              <select
                {...register("batchSize")}
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow"
              >
                <option value="100">100 emails</option>
                <option value="500">500 emails</option>
                <option value="1000">1000 emails</option>
                <option value="2000">2000 emails</option>
                <option value="5000">5000 emails</option>
                <option value="10000">10000 emails</option>
              </select>
              {errors.batchSize && <p className="text-xs text-destructive">{errors.batchSize.message}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-white">Email Subject</label>
            <input 
              {...register("subject")} 
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow text-lg"
              placeholder="Exciting news about our product!"
            />
            {errors.subject && <p className="text-xs text-destructive">{errors.subject.message}</p>}
          </div>
        </div>

        <div className="glass-panel p-8 rounded-2xl space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-white">HTML Content</label>
            <textarea 
              {...register("bodyHtml")} 
              className="w-full h-64 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow font-mono text-sm leading-relaxed"
              placeholder="<h1>Hello {{name}},</h1><p>Your custom HTML here...</p>"
            />
            {errors.bodyHtml && <p className="text-xs text-destructive">{errors.bodyHtml.message}</p>}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-white">Plain Text Content (Fallback)</label>
            <textarea 
              {...register("bodyText")} 
              className="w-full h-32 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow font-mono text-sm"
              placeholder="Hello {{name}}, your plain text fallback here..."
            />
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <Button
            type="submit"
            size="lg"
            disabled={createMutation.isPending || isSending}
            className="px-8 rounded-full shadow-[0_0_20px_rgba(99,102,241,0.4)]"
          >
            {createMutation.isPending || isSending ? "Processing..." : watch("recipientEmail") ? "Create & Send Campaign" : "Save & Continue"}
            {watch("recipientEmail") ? <Send className="ml-2 h-4 w-4" /> : <ArrowRight className="ml-2 h-4 w-4" />}
          </Button>
        </div>
      </form>
    </div>
  );
}
