const nodemailer = require("nodemailer");

const BREVO_EMAIL_URL = "https://api.brevo.com/v3/smtp/email";

function parseAddress(value) {
  if (!value) return null;
  if (typeof value === "object") {
    const email = String(value.address || value.email || "").trim();
    return email ? { email, ...(value.name ? { name: String(value.name).trim() } : {}) } : null;
  }

  const text = String(value).trim();
  const match = text.match(/^(.*?)<\s*([^<>]+)\s*>$/);
  if (!match) return { email: text };

  const name = match[1].trim().replace(/^"|"$/g, "");
  return { email: match[2].trim(), ...(name ? { name } : {}) };
}

function parseRecipients(value) {
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap((entry) => {
    const address = parseAddress(entry);
    return address ? [address] : [];
  });
}

function isEmailConfigured() {
  return Boolean(process.env.EMAIL_USER && (process.env.BREVO_API_KEY || process.env.EMAIL_PASS));
}

async function sendWithBrevo(message) {
  const sender = parseAddress(message.from || process.env.EMAIL_USER);
  const to = parseRecipients(message.to);
  if (!sender?.email) throw new Error("Falta configurar EMAIL_USER con un remitente verificado en Brevo.");
  if (!to.length) throw new Error("El correo no tiene un destinatario válido.");

  const body = {
    sender: { email: sender.email, name: sender.name || "ALBIGOL" },
    to,
    subject: String(message.subject || ""),
  };
  if (message.html !== undefined) body.htmlContent = String(message.html);
  if (message.text !== undefined) body.textContent = String(message.text);

  const replyTo = parseAddress(message.replyTo);
  if (replyTo?.email) body.replyTo = replyTo;

  for (const field of ["cc", "bcc"]) {
    const recipients = parseRecipients(message[field]);
    if (recipients.length) body[field] = recipients;
  }

  const response = await fetch(BREVO_EMAIL_URL, {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  const responseText = await response.text();
  let result = {};
  try { result = responseText ? JSON.parse(responseText) : {}; } catch { /* Brevo puede responder texto plano */ }

  if (!response.ok) {
    const detail = typeof result.message === "string" ? result.message : "revisá la API key y el remitente verificado";
    const error = new Error(`Brevo rechazó el correo (${response.status}): ${detail}`);
    error.code = "EBREVO";
    error.statusCode = response.status;
    throw error;
  }

  return { messageId: result.messageId || null, response: result };
}

async function sendMail(message) {
  if (process.env.BREVO_API_KEY) return sendWithBrevo(message);

  // SMTP se conserva para desarrollo local. En Render gratuito se usa Brevo por HTTPS.
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw new Error("Falta configurar BREVO_API_KEY y EMAIL_USER para enviar correos.");
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  return transporter.sendMail(message);
}

module.exports = { sendMail, isEmailConfigured };
