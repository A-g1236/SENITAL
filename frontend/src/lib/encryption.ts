import crypto from "crypto";

// For production, this should come from process.env.ENCRYPTION_KEY
// We fallback to a hardcoded 32-byte key for local development only.
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "0123456789abcdef0123456789abcdef"; // 32 bytes
const ALGORITHM = "aes-256-gcm";

export interface EncryptedData {
  encryptedText: string;
  iv: string;
  authTag: string;
}

/**
 * Encrypts a sensitive string (like an API Private Key) using AES-256-GCM.
 */
export function encryptKey(text: string): EncryptedData {
  const iv = crypto.randomBytes(12); // GCM standard is 12 bytes
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY, "utf-8"), iv);

  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag().toString("hex");

  return {
    encryptedText: encrypted,
    iv: iv.toString("hex"),
    authTag: authTag,
  };
}

/**
 * Decrypts a sensitive string.
 */
export function decryptKey(data: EncryptedData): string {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    Buffer.from(ENCRYPTION_KEY, "utf-8"),
    Buffer.from(data.iv, "hex")
  );
  
  decipher.setAuthTag(Buffer.from(data.authTag, "hex"));

  let decrypted = decipher.update(data.encryptedText, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}
