// Delivery channels besides in-app. SMS/email providers are not chosen yet: both adapters are
// disabled and do not send anything. Enabling one later = implement `send` + configure env vars.

export type ChannelMessage = { userId: string; type: string; title: string; body: string; link?: string | null };

export interface NotificationChannel {
  name: "sms" | "email";
  enabled: boolean;
  send(message: ChannelMessage): Promise<void>;
}

const disabled = (name: "sms" | "email"): NotificationChannel => ({
  name,
  enabled: false,
  async send() {
    // Intentionally empty: no provider configured (owner decision).
  },
});

/** Planned env vars when providers are chosen: SMS_PROVIDER + SMS_API_KEY, SMTP_URL + MAIL_FROM. */
export const channels: NotificationChannel[] = [disabled("sms"), disabled("email")];
