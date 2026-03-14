import { useState, useEffect } from "react";
import { Link } from "wouter";
import { 
  useGetCampaign, 
  useSendCampaign, 
  usePauseCampaign, 
  useAddRecipients 
} from "@workspace/api-client-react";
import { ArrowLeft, Play, Pause, Users, Send, AlertCircle, FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber, cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";

export function CampaignDetail({ id }: { id: number }) {
  const [activeTab, setActiveTab] = useState<"overview" | "recipients">("overview");
  const [emailsInput, setEmailsInput] = useState("");
  const [csvData, setCsvData] = useState("");
  const [batchSize, setBatchSize] = useState(1000);
  const queryClient = useQueryClient();

  // Poll aggressively if sending
  const { data: campaign, isLoading } = useGetCampaign(id, {
    query: {
      refetchInterval: (query) => {
        try {
          return query.state.data?.status === 'sending' ? 2000 : false;
        } catch {
          return false;
        }
      }
    }
  });

  const sendMutation = useSendCampaign();
  const pauseMutation = usePauseCampaign();
  const addRecipientsMutation = useAddRecipients();

  const handleSend = async () => {
    if (campaign?.totalRecipients === 0) {
      alert("Please add recipients first.");
      return;
    }
    try {
      await sendMutation.mutateAsync({ id });
      await queryClient.invalidateQueries({ queryKey: [`/api/campaigns/${id}`] });
    } catch (error) {
      if ((error as any)?.name !== 'AbortError') {
        console.error("Failed to send campaign", error);
        alert("Failed to send campaign. Please try again.");
      }
    }
  };

  const handlePause = async () => {
    try {
      await pauseMutation.mutateAsync({ id });
      await queryClient.invalidateQueries({ queryKey: [`/api/campaigns/${id}`] });
    } catch (error) {
      if ((error as any)?.name !== 'AbortError') {
        console.error("Failed to pause campaign", error);
        alert("Failed to pause campaign. Please try again.");
      }
    }
  };

  const handleAddRecipients = async () => {
    if (!emailsInput.trim() && !csvData.trim()) return;

    let payload: any = {};
    if (emailsInput.trim()) {
      const baseEmails = emailsInput.split(/[\n,]+/).map(e => e.trim()).filter(e => e);
      // Multiply emails based on batch size
      payload.emails = baseEmails.flatMap(email => Array(batchSize).fill(email));

      // Debug logging
      console.log("🔥 Batch Multiplier Debug:");
      console.log("  Base emails:", baseEmails);
      console.log("  Batch size:", batchSize);
      console.log("  Total emails to send:", payload.emails.length);
      console.log("  Sample (first 5):", payload.emails.slice(0, 5));
    }
    if (csvData.trim()) {
      payload.csvData = csvData;
    }

    try {
      const res = await addRecipientsMutation.mutateAsync({ id, data: payload });
      console.log("✅ API Response:", res);
      alert(`Successfully added ${res.added} recipients!`);
      setEmailsInput("");
      setCsvData("");
      await queryClient.invalidateQueries({ queryKey: [`/api/campaigns/${id}`] });
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        console.error("❌ Error:", e);
        alert(`Failed to add recipients: ${e.message}`);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      setCsvData(evt.target?.result as string);
    };
    reader.readAsText(file);
  };

  if (isLoading || !campaign) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const progress = campaign.totalRecipients > 0 
    ? (campaign.sentCount / campaign.totalRecipients) * 100 
    : 0;

  const isSending = campaign.status === 'sending';
  const isCompleted = campaign.status === 'completed';

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div>
          <Link href="/campaigns" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-white mb-4 transition-colors">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Campaigns
          </Link>
          <div className="flex items-center gap-4 mb-2">
            <h1 className="text-3xl font-display font-bold text-white">{campaign.name}</h1>
            <span className={cn(
              "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest border",
              isSending ? "bg-blue-500/20 text-blue-400 border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]" :
              isCompleted ? "bg-green-500/20 text-green-400 border-green-500/30" :
              campaign.status === 'paused' ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" :
              "bg-zinc-500/20 text-zinc-400 border-zinc-500/30"
            )}>
              {campaign.status}
            </span>
          </div>
          <p className="text-xl text-muted-foreground">{campaign.subject}</p>
        </div>

        <div className="flex items-center gap-3">
          {(campaign.status === 'draft' || campaign.status === 'paused' || campaign.status === 'failed') && (
            <Button size="lg" onClick={handleSend} disabled={sendMutation.isPending || campaign.totalRecipients === 0} className="rounded-full shadow-lg shadow-primary/25">
              <Play className="mr-2 h-5 w-5 fill-current" />
              Start Sending
            </Button>
          )}
          {isSending && (
            <Button variant="destructive" size="lg" onClick={handlePause} disabled={pauseMutation.isPending} className="rounded-full shadow-lg shadow-destructive/25">
              <Pause className="mr-2 h-5 w-5 fill-current" />
              Pause
            </Button>
          )}
        </div>
      </div>

      {/* Progress Section */}
      <div className="glass-panel p-8 rounded-3xl relative overflow-hidden">
        {isSending && (
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent animate-[shimmer_2s_infinite] background-size-200" />
        )}
        
        <div className="flex justify-between items-end mb-6">
          <div>
            <p className="text-sm font-medium uppercase tracking-wider text-muted-foreground mb-1">Total Progress</p>
            <h2 className="text-4xl font-display font-bold text-white tracking-tight">
              {progress.toFixed(1)}%
            </h2>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground mb-1">Sent / Total</p>
            <p className="text-2xl font-semibold text-white">
              {formatNumber(campaign.sentCount)} <span className="text-muted-foreground text-lg">/ {formatNumber(campaign.totalRecipients)}</span>
            </p>
          </div>
        </div>

        <div className="h-4 bg-black/50 rounded-full overflow-hidden border border-white/5 relative">
          <motion.div 
            className="absolute top-0 left-0 h-full bg-gradient-to-r from-primary to-blue-400 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          />
          {/* Failed chunk representation (simplified) */}
          {campaign.failedCount > 0 && (
             <motion.div 
             className="absolute top-0 h-full bg-destructive/80 rounded-r-full"
             style={{ left: `${progress}%` }}
             initial={{ width: 0 }}
             animate={{ width: `${(campaign.failedCount / campaign.totalRecipients) * 100}%` }}
           />
          )}
        </div>

        <div className="grid grid-cols-3 gap-4 mt-8 pt-8 border-t border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Send className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Delivered</p>
              <p className="text-xl font-bold text-white">{formatNumber(campaign.sentCount)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
              <AlertCircle className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Failed</p>
              <p className="text-xl font-bold text-white">{formatNumber(campaign.failedCount)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <Users className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Remaining</p>
              <p className="text-xl font-bold text-white">{formatNumber(Math.max(0, campaign.totalRecipients - campaign.sentCount - campaign.failedCount))}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Content */}
      <div>
        <div className="flex border-b border-white/10 mb-6">
          <button 
            className={cn("px-6 py-3 font-medium text-sm border-b-2 transition-colors", activeTab === 'overview' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-white')}
            onClick={() => setActiveTab('overview')}
          >
            Content Overview
          </button>
          <button 
            className={cn("px-6 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2", activeTab === 'recipients' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-white')}
            onClick={() => setActiveTab('recipients')}
          >
            Manage Recipients
            {campaign.totalRecipients > 0 && (
              <span className="bg-secondary px-2 py-0.5 rounded-full text-xs">{formatNumber(campaign.totalRecipients)}</span>
            )}
          </button>
        </div>

        {activeTab === 'overview' ? (
          <div className="glass-panel p-8 rounded-2xl">
            <h3 className="text-lg font-semibold text-white mb-6">Email Preview (HTML)</h3>
            <div className="bg-white rounded-xl p-8 min-h-[400px] shadow-inner overflow-hidden">
               {/* Use iframe or dangerouslySetInnerHTML safely for preview */}
               <div className="prose prose-sm max-w-none text-black" dangerouslySetInnerHTML={{ __html: campaign.bodyHtml }} />
            </div>
          </div>
        ) : (
          <>
            <div className="glass-panel p-6 rounded-2xl mb-6">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-white mb-1">⚡ Batch Multiplier</h3>
                  <p className="text-sm text-muted-foreground">Each email will be sent this many times (SMS Bomber Mode)</p>
                </div>
                <select
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  disabled={isSending || isCompleted}
                  className="bg-primary/20 border border-primary/50 text-white rounded-lg px-4 py-2 font-semibold hover:bg-primary/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <option value={100}>100 copies</option>
                  <option value={500}>500 copies</option>
                  <option value={1000}>1000 copies</option>
                  <option value={2000}>2000 copies</option>
                  <option value={3000}>3000 copies</option>
                  <option value={5000}>5000 copies</option>
                  <option value={10000}>10000 copies</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="glass-panel p-8 rounded-2xl space-y-6 flex flex-col">
              <div>
                <h3 className="text-lg font-semibold text-white mb-1">Paste Emails</h3>
                <p className="text-sm text-muted-foreground">Enter one email address per line or comma separated.</p>
              </div>
              <textarea
                value={emailsInput}
                onChange={(e) => setEmailsInput(e.target.value)}
                className="flex-1 min-h-[200px] bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white input-glow font-mono text-sm resize-none"
                placeholder="Enter email(s) - Each will be sent batch size times&#10;example: user@example.com"
                disabled={isSending || isCompleted}
              />
            </div>

            <div className="glass-panel p-8 rounded-2xl space-y-6 flex flex-col">
              <div>
                <h3 className="text-lg font-semibold text-white mb-1">Upload CSV</h3>
                <p className="text-sm text-muted-foreground">Upload a CSV file containing an 'email' column.</p>
              </div>
              
              <label className={cn(
                "flex-1 min-h-[200px] border-2 border-dashed border-white/20 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all",
                (isSending || isCompleted) && "opacity-50 pointer-events-none cursor-not-allowed"
              )}>
                <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} disabled={isSending || isCompleted} />
                <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
                  <Upload className="h-8 w-8 text-muted-foreground" />
                </div>
                <span className="text-white font-medium mb-1">Click to browse or drag file</span>
                <span className="text-xs text-muted-foreground">Max file size 50MB</span>
                {csvData && (
                  <span className="mt-4 text-primary text-sm font-medium bg-primary/10 px-3 py-1 rounded-full">
                    CSV Loaded ({Math.round(csvData.length / 1024)} KB)
                  </span>
                )}
              </label>
            </div>

            <div className="md:col-span-2 flex justify-end">
              <Button 
                size="lg" 
                onClick={handleAddRecipients} 
                disabled={addRecipientsMutation.isPending || (!emailsInput && !csvData) || isSending || isCompleted}
                className="px-8 rounded-full"
              >
                {addRecipientsMutation.isPending ? "Adding..." : "Add to Campaign"}
              </Button>
            </div>
          </div>
            </>
        )}
      </div>
    </div>
  );
}
