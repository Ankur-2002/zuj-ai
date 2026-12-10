import nodemailer from "nodemailer";
import { config } from "../config.js";

let transporter;

function getTransporter() {
  if (transporter) return transporter;
  if (!config.smtp.host) {
    return null;
  }
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user
      ? { user: config.smtp.user, pass: config.smtp.pass }
      : undefined,
  });
  return transporter;
}

export async function sendOtpEmail(email, code) {
  const transport = getTransporter();
  if (!transport) {
    console.log(`[DEV OTP] ${email}: ${code}`);
    return;
  }
  await transport.sendMail({
    from: config.smtp.from,
    to: email,
    subject: "Your sign-in code",
    text: `Your verification code is ${code}. It expires in ${config.otpExpiryMinutes} minutes.`,
    html: `<p>Your verification code is <strong>${code}</strong>.</p><p>It expires in ${config.otpExpiryMinutes} minutes.</p>`,
  });
}