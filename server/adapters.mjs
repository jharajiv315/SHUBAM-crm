/**
 * Phase 1 Service Adapters
 * Isolates simulated WhatsApp & AI operations behind clean interfaces
 * ready for Phase 2 Meta Cloud API and external LLM integration.
 */

export const whatsappAdapter = {
  mode: "simulated",

  async syncTemplates({ settings }) {
    if (!settings.connected) {
      throw Object.assign(Error("Enable the local connection first."), {
        status: 409,
      });
    }
    return {
      mode: this.mode,
      syncedAt: new Date().toISOString(),
    };
  },

  async sendMessage({ text, attachment }) {
    return {
      mode: this.mode,
      direction: "Outbound",
      name: text,
      ...(attachment ? { attachment } : {}),
    };
  },

  async deliverCampaign({ campaign, eligibleCustomers }) {
    return {
      mode: this.mode,
      delivered: eligibleCustomers.length,
      excluded:
        (campaign.excluded || 0) +
        campaign.recipients.length -
        eligibleCustomers.length,
      recipients: eligibleCustomers.map((c) => c.id),
    };
  },
};

export const aiAdapter = {
  mode: "simulated",

  async generateReplyPreview({ settings, customer }) {
    if (!settings.ai || customer.human) {
      throw Object.assign(Error("Assistant is paused for this conversation."), {
        status: 409,
      });
    }
    return {
      mode: this.mode,
      text: `${settings.greeting} I can help with ${customer.bhk} BHK homes in ${customer.location}.`,
    };
  },
};
