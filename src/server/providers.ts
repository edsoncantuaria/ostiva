import type { ChannelType, DeliveryStatus } from "../shared/types.js";

export interface OutboundMessageInput {
  channelType: ChannelType;
  channelExternalId: string;
  recipientExternalId: string;
  body: string;
}

export interface OutboundMessageResult {
  ok: boolean;
  status: DeliveryStatus;
  externalId?: string;
  error?: string;
}

export interface OutboundProvider {
  send(input: OutboundMessageInput): Promise<OutboundMessageResult>;
}

export interface AiProvider {
  isConfigured(): boolean;
  suggestReply(input: {
    companyName: string;
    contactName: string;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
  }): Promise<{ ok: boolean; reply?: string; error?: string }>;
}

export function createMetaProvider(env: NodeJS.ProcessEnv = process.env): OutboundProvider {
  return {
    async send(input: OutboundMessageInput): Promise<OutboundMessageResult> {
      if (input.channelType === "webchat") {
        return { ok: true, status: "sent" };
      }

      const accessToken = env.META_ACCESS_TOKEN?.trim();
      if (!accessToken) {
        return {
          ok: false,
          status: "failed",
          error: "META_ACCESS_TOKEN nao configurado para envio externo",
        };
      }

      const apiVersion = env.META_GRAPH_API_VERSION?.trim() || "v22.0";
      try {
        if (input.channelType === "whatsapp") {
          const url = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(input.channelExternalId)}/messages`;
          const res = await fetch(url, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              to: input.recipientExternalId,
              type: "text",
              text: { body: input.body },
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            messages?: Array<{ id?: string }>;
            error?: { message?: string };
          };
          if (!res.ok) {
            return {
              ok: false,
              status: "failed",
              error: data.error?.message || `Meta API HTTP ${res.status}`,
            };
          }
          return {
            ok: true,
            status: "sent",
            externalId: data.messages?.[0]?.id,
          };
        }

        const url = `https://graph.facebook.com/${apiVersion}/me/messages`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            recipient: { id: input.recipientExternalId },
            message: { text: input.body },
            messaging_type: "RESPONSE",
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          message_id?: string;
          error?: { message?: string };
        };
        if (!res.ok) {
          return {
            ok: false,
            status: "failed",
            error: data.error?.message || `Meta API HTTP ${res.status}`,
          };
        }
        return {
          ok: true,
          status: "sent",
          externalId: data.message_id,
        };
      } catch (err) {
        return {
          ok: false,
          status: "failed",
          error: err instanceof Error ? err.message : "Erro de rede ao contatar Meta API",
        };
      }
    },
  };
}

export function createAiProvider(env: NodeJS.ProcessEnv = process.env): AiProvider {
  const apiUrl = env.AI_API_URL?.trim();
  const apiKey = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();

  return {
    isConfigured(): boolean {
      return Boolean(apiUrl && apiKey && model);
    },
    async suggestReply(input) {
      if (!apiUrl || !apiKey || !model) {
        return { ok: false, error: "AI_API_URL, AI_API_KEY ou AI_MODEL nao configurados" };
      }
      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "system",
                content: `Assistente de atendimento da empresa ${input.companyName}. Responda com objetividade e clareza para ${input.contactName}.`,
              },
              ...input.messages,
            ],
            temperature: 0.3,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          choices?: Array<{ message?: { content?: string } }>;
          error?: { message?: string };
        };
        if (!res.ok) {
          return { ok: false, error: data.error?.message || `AI HTTP ${res.status}` };
        }
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (!reply) {
          return { ok: false, error: "Resposta vazia do provedor de IA" };
        }
        return { ok: true, reply };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : "Erro ao consultar IA" };
      }
    },
  };
}
