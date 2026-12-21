import nodemailer from "nodemailer";

const TYPES = ["General Inquiry", "Partnership Inquiry", "Investor Inquiry"];
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;
// shortcut: counts are kept per server instance, move to a shared store if spam gets through
const hits = new Map();

function limited(ip) {
  const now = Date.now();
  for (const [k, times] of hits) if (now - times.at(-1) > WINDOW_MS) hits.delete(k);
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return true;
  hits.set(ip, [...recent, now]);
  return false;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const field = (k) => (typeof body[k] === "string" ? body[k].trim() : "");

  // hidden field: only bots fill it, so pretend it worked
  if (field("website")) return res.status(200).json({ ok: true });

  const name = field("name").replace(/\s+/g, " ");
  const organization = field("organization").replace(/\s+/g, " ");
  const email = field("email");
  const message = field("message");
  const type = TYPES.includes(body.type) ? body.type : TYPES[0];

  if (!name || name.length > 100) return res.status(400).json({ error: "Please add your name (up to 100 characters)." });
  if (!EMAIL.test(email) || email.length > 254) return res.status(400).json({ error: "Please add a valid email." });
  if (organization.length > 150) return res.status(400).json({ error: "Organization can be up to 150 characters." });
  if (message.length > 5000) return res.status(400).json({ error: "Message can be up to 5,000 characters." });

  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  if (limited(ip)) return res.status(429).json({ error: "Too many messages. Please try again in a few minutes." });

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.error("contact: SMTP settings are missing");
    return res.status(500).json({ error: "Email could not be sent." });
  }

  try {
    const port = Number(SMTP_PORT) || 465;
    await nodemailer
      .createTransport({
        host: SMTP_HOST,
        port,
        secure: port === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 8000,
      })
      .sendMail({
        // sent from our own mailbox, because mail servers reject a visitor's address here
        from: { name: "SEDAAPI Website", address: SMTP_USER },
        to: SMTP_USER,
        replyTo: { name, address: email },
        subject: `New website inquiry - ${type}`,
        text: `Type: ${type}\nName: ${name}\nOrganization: ${organization || "-"}\nEmail: ${email}\n\nMessage:\n${message || "-"}\n`,
      });
    return res.status(200).json({ ok: true });
  } catch (err) {
    // code only: the full error can contain addresses
    console.error("contact: send failed", err.code || err.name);
    return res.status(502).json({ error: "Email could not be sent." });
  }
}
