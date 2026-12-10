import bcrypt from "bcryptjs";
import { Otp } from "../models/Otp.js";
import { config } from "../config.js";
import { sendOtpEmail } from "./mail.js";

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function sendOtpToEmail(email) {
  const code = generateCode();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + config.otpExpiryMinutes * 60 * 1000);

  await Otp.deleteMany({ email });
  await Otp.create({ email, codeHash, expiresAt });

  await sendOtpEmail(email, code);
  return { expiresAt };
}

export async function verifyOtp(email, code) {
  const record = await Otp.findOne({ email }).sort({ createdAt: -1 });
  if (!record) {
    return { ok: false, error: "No code found. Request a new one." };
  }
  if (record.expiresAt < new Date()) {
    await Otp.deleteOne({ _id: record._id });
    return { ok: false, error: "Code expired. Request a new one." };
  }
  if (record.attempts >= 5) {
    return { ok: false, error: "Too many attempts. Request a new code." };
  }

  const match = await bcrypt.compare(code, record.codeHash);
  if (!match) {
    record.attempts += 1;
    await record.save();
    return { ok: false, error: "Invalid code." };
  }

  await Otp.deleteOne({ _id: record._id });
  return { ok: true };
}