import {
  MerchantRegistrationSchema,
  phoneSchema,
  StoreCategoryEnum,
} from "../../src/lib/schemas/store";
import {
  ConsumerAppointmentPlaintextSchema,
  EncryptedAppointmentSubmissionSchema,
} from "../../src/lib/schemas/appointment";

async function runSchemaTests(): Promise<void> {
  console.log("=== 1. Phone Normalization & Validation Tests ===");
  // Test local Philippine 09 format
  const phLocal = phoneSchema.parse("0917 123 4567");
  if (phLocal !== "+639171234567") {
    throw new Error(`Expected +639171234567, got ${phLocal}`);
  }

  // Test already E.164
  const e164 = phoneSchema.parse("+639181112222");
  if (e164 !== "+639181112222") {
    throw new Error(`Expected +639181112222, got ${e164}`);
  }

  // Test invalid phone
  let threw = false;
  try {
    phoneSchema.parse("12345");
  } catch {
    threw = true;
  }
  if (!threw) throw new Error("Expected invalid phone to fail");
  console.log("Phone normalization passed 100%!");

  console.log("=== 2. Store Onboarding Sanitization Tests ===");
  const rawInput = {
    name: "Cafe <script>alert('xss')</script>Cordillera",
    category: "CAFE",
    description: "Authentic <style>body{color:red}</style>coffee",
    address: "<b>Session Road</b>, Baguio City",
    city: "Baguio City",
    businessHours: "8:00 AM - 9:00 PM Daily",
    latitude: 16.4124,
    longitude: 120.5962,
    mapsUrl: "https://maps.google.com/?q=16.4124,120.5962",
    phone: "0917-888-9999",
    email: "INFO@Cordillera.PH",
    publicKeySpki: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890",
    encryptedPrivateKey: "ciphertext_blob_test_1234567890",
    keySalt: "salt_base64_test",
    keyIv: "iv_base64_test",
    attestationConsented: true,
  };

  const parsedStore = MerchantRegistrationSchema.parse(rawInput);
  if (parsedStore.name.includes("<script>")) {
    throw new Error("HTML script tag was not stripped from store name!");
  }
  if (parsedStore.address.includes("<b>")) {
    throw new Error("HTML tag was not stripped from address!");
  }
  if (parsedStore.email !== "info@cordillera.ph") {
    throw new Error("Email was not lowercased!");
  }
  console.log("Store onboarding sanitization passed 100%!");

  console.log("=== 3. Consumer Appointment Schema Tests ===");
  const validAppt = {
    customerName: "Juan Dela Cruz",
    contactNumber: "0918-999-8888",
    email: "juan@philippines.ph",
    requestedDate: "2026-11-20",
    requestedTime: "18:30",
    partySize: 4,
    notes: "No peanut oil in food please.",
  };
  const parsedAppt = ConsumerAppointmentPlaintextSchema.parse(validAppt);
  if (parsedAppt.partySize !== 4) throw new Error("Party size mismatch");

  console.log("=== 4. Encrypted Relay Submission Schema Tests ===");
  const validEnvelope = {
    storeId: "store_12345",
    encryptedData: "YWVzX2VuY3J5cHRlZF9kYXRhX3BsYWNlaG9sZGVy",
    encryptedKey: "cnNhX2VuY3J5cHRlZF9rZXlfcGxhY2Vob2xkZXJfc3RyaW5nX3ZhbHVlX211c3RfYmVfbG9uZw==",
    iv: "MTJieXRlc2l2YmFzZTY0",
    consentHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    consentTimestamp: Date.now(),
    clickwrapConsented: true,
  };
  const parsedEnvelope = EncryptedAppointmentSubmissionSchema.parse(validEnvelope);
  if (!parsedEnvelope.clickwrapConsented) throw new Error("Consent must be true");

  console.log(">>> [SUCCESS] All Zod validation schema tests passed 100%!");
}

runSchemaTests().catch((err) => {
  console.error("Schema test failed:", err);
  process.exit(1);
});

