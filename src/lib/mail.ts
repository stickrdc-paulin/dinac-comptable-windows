import nodemailer from "nodemailer";

export type SendMailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

function mailFrom(): string {
  return (
    process.env.MAIL_FROM?.trim() ||
    "DINAC Comptable <noreply@dinac.stickrdc.cd>"
  );
}

export function mailConfigured(): boolean {
  const transport = (process.env.MAIL_TRANSPORT || "sendmail").toLowerCase();
  if (transport === "log") return true;
  if (transport === "smtp") {
    return Boolean(process.env.SMTP_HOST?.trim());
  }
  // sendmail (défaut Verpex) — binaire présent en prod
  return true;
}

function createTransport() {
  const transport = (process.env.MAIL_TRANSPORT || "sendmail").toLowerCase();
  if (transport === "log") {
    return nodemailer.createTransport({ jsonTransport: true });
  }
  if (transport === "smtp") {
    const port = Number(process.env.SMTP_PORT || "465");
    const secure =
      process.env.SMTP_SECURE === "true" ||
      process.env.SMTP_SECURE === "1" ||
      port === 465;
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure,
      auth:
        process.env.SMTP_USER?.trim() && process.env.SMTP_PASS
          ? {
              user: process.env.SMTP_USER.trim(),
              pass: process.env.SMTP_PASS,
            }
          : undefined,
    });
  }
  // Verpex / cPanel : sendmail local (prouvé OK pour noreply@dinac.stickrdc.cd)
  return nodemailer.createTransport({
    sendmail: true,
    newline: "unix",
    path: process.env.SENDMAIL_PATH?.trim() || "/usr/sbin/sendmail",
  });
}

export async function sendMail(input: SendMailInput): Promise<void> {
  const transporter = createTransport();
  const info = await transporter.sendMail({
    from: mailFrom(),
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html || undefined,
  });
  if ((process.env.MAIL_TRANSPORT || "").toLowerCase() === "log") {
    console.info("[mail:log]", info.message);
  }
}
