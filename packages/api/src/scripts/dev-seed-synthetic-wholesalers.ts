/**
 * Development seed: synthetic wholesaler (warehouse) accounts for testing Follow search, store pages and the
 * wholesaler portal. Each account goes through the same steps as a real one: user, pending warehouse application,
 * admin approval (approveWarehouseApplicationById), verified KYC, plus an email + password sign-in.
 *
 *   bun --env-file=../../apps/server/.env src/scripts/dev-seed-synthetic-wholesalers.ts            create (or reset passwords)
 *   bun --env-file=../../apps/server/.env src/scripts/dev-seed-synthetic-wholesalers.ts --remove   delete these accounts
 *
 * Sign-in details are written to docs/test-wholesalers.local.md, which git ignores. Phone numbers sit in the
 * 017000011xx block and emails use the reserved example.com domain; trade licence numbers carry DEV-SAMPLE.
 */
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auth, setCredentialPassword } from "@bikalpo-project/auth";
import { db } from "@bikalpo-project/db";
import {
  kycVerification,
  user,
  warehouseApplication,
} from "@bikalpo-project/db/schema";
import { eq, inArray } from "drizzle-orm";
import { approveWarehouseApplicationById } from "../routers/helpers/approve-application";
import {
  buildSharedApplicationValues,
  generateApplicationNumber,
} from "../routers/helpers/application-fields";
import { ensurePendingKycForUser } from "../routers/helpers/kyc-verification";
import { warehouseApplicationInputSchema } from "../routers/warehouse-application";

const MARKER = "[DEV synthetic wholesaler seed v1]";
const ADMIN_PHONE = "+8801841151828";
const SAMPLE_DOCUMENT =
  "http://bikalpo.localhost:3001/dev-fixtures/registration-sample.svg";
const here = path.dirname(fileURLToPath(import.meta.url));
const credentialsFile = path.resolve(
  here,
  "../../../../docs/test-wholesalers.local.md",
);

type Seed = {
  warehouseName: string;
  ownerName: string;
  gender: "male" | "female";
  dateOfBirth: string;
  businessNature: "wholesaler" | "distributor";
  productTypeId: number;
  address: string;
  area: string;
  district: string;
  division: string;
  postCode: string;
  latitude: string;
  longitude: string;
  yearsInBusiness: string;
  monthlyRevenue: string;
  bankName: string;
};

const SEEDS: Seed[] = [
  { warehouseName: "Rahman Trading House", ownerName: "Abdur Rahman", gender: "male", dateOfBirth: "1979-04-12", businessNature: "wholesaler", productTypeId: 3, address: "House 18, Moulvibazar Road, Lalbagh, Dhaka", area: "Lalbagh", district: "Dhaka", division: "Dhaka", postCode: "1211", latitude: "23.7174", longitude: "90.3990", yearsInBusiness: "5+ Years", monthlyRevenue: "Above ৳10 Lakh", bankName: "Islami Bank Bangladesh" },
  { warehouseName: "Chowdhury Gas Distribution", ownerName: "Faruk Chowdhury", gender: "male", dateOfBirth: "1983-09-03", businessNature: "distributor", productTypeId: 4, address: "Plot 41, Tejgaon Industrial Area, Dhaka", area: "Tejgaon", district: "Dhaka", division: "Dhaka", postCode: "1208", latitude: "23.7639", longitude: "90.3990", yearsInBusiness: "5+ Years", monthlyRevenue: "৳2 Lakh - ৳10 Lakh", bankName: "Dutch-Bangla Bank" },
  { warehouseName: "Karim Electronics Wholesale", ownerName: "Rezaul Karim", gender: "male", dateOfBirth: "1988-01-21", businessNature: "wholesaler", productTypeId: 7, address: "Shop 7, Nawabpur Road, Wari, Dhaka", area: "Wari", district: "Dhaka", division: "Dhaka", postCode: "1203", latitude: "23.7177", longitude: "90.4131", yearsInBusiness: "1 - 5 Years", monthlyRevenue: "৳2 Lakh - ৳10 Lakh", bankName: "BRAC Bank" },
  { warehouseName: "Surma Fresh Foods Depot", ownerName: "Nasrin Akter", gender: "female", dateOfBirth: "1986-06-30", businessNature: "wholesaler", productTypeId: 3, address: "Kazir Bazar, Sylhet Sadar, Sylhet", area: "Sylhet Sadar", district: "Sylhet", division: "Sylhet", postCode: "3100", latitude: "24.8949", longitude: "91.8687", yearsInBusiness: "1 - 5 Years", monthlyRevenue: "৳50,000 - ৳2 Lakh", bankName: "Sonali Bank" },
  { warehouseName: "Bay Traders Khatunganj", ownerName: "Mohammad Hossain", gender: "male", dateOfBirth: "1975-11-08", businessNature: "wholesaler", productTypeId: 3, address: "Khatunganj Road, Kotwali, Chattogram", area: "Kotwali", district: "Chattogram", division: "Chattogram", postCode: "4000", latitude: "22.3330", longitude: "91.8398", yearsInBusiness: "5+ Years", monthlyRevenue: "Above ৳10 Lakh", bankName: "Eastern Bank" },
  { warehouseName: "Islam Footwear Distributors", ownerName: "Tariqul Islam", gender: "male", dateOfBirth: "1990-03-15", businessNature: "distributor", productTypeId: 8, address: "Siddique Bazar, Gulistan, Dhaka", area: "Gulistan", district: "Dhaka", division: "Dhaka", postCode: "1000", latitude: "23.7236", longitude: "90.4105", yearsInBusiness: "1 - 5 Years", monthlyRevenue: "৳2 Lakh - ৳10 Lakh", bankName: "City Bank" },
  { warehouseName: "Noor Fashion Wholesale", ownerName: "Shirin Noor", gender: "female", dateOfBirth: "1992-08-19", businessNature: "wholesaler", productTypeId: 5, address: "Islampur Road, Kotwali, Dhaka", area: "Kotwali", district: "Dhaka", division: "Dhaka", postCode: "1100", latitude: "23.7105", longitude: "90.4060", yearsInBusiness: "Less Than 1 Year", monthlyRevenue: "৳50,000 - ৳2 Lakh", bankName: "UCB" },
  { warehouseName: "Padma Agro Supply", ownerName: "Jahangir Alam", gender: "male", dateOfBirth: "1981-12-02", businessNature: "wholesaler", productTypeId: 3, address: "Shaheb Bazar, Boalia, Rajshahi", area: "Boalia", district: "Rajshahi", division: "Rajshahi", postCode: "6100", latitude: "24.3636", longitude: "88.6000", yearsInBusiness: "5+ Years", monthlyRevenue: "৳2 Lakh - ৳10 Lakh", bankName: "Rajshahi Krishi Unnayan Bank" },
  { warehouseName: "Rupsha Gas Point", ownerName: "Mizanur Rahman", gender: "male", dateOfBirth: "1984-05-27", businessNature: "distributor", productTypeId: 4, address: "BIDC Road, Khalishpur, Khulna", area: "Khalishpur", district: "Khulna", division: "Khulna", postCode: "9000", latitude: "22.8456", longitude: "89.5403", yearsInBusiness: "1 - 5 Years", monthlyRevenue: "৳50,000 - ৳2 Lakh", bankName: "Pubali Bank" },
  { warehouseName: "Mirpur Mobile Hub", ownerName: "Sabbir Ahmed", gender: "male", dateOfBirth: "1994-02-10", businessNature: "distributor", productTypeId: 7, address: "Section 10, Mirpur, Dhaka", area: "Mirpur", district: "Dhaka", division: "Dhaka", postCode: "1216", latitude: "23.8069", longitude: "90.3687", yearsInBusiness: "New Business", monthlyRevenue: "Under ৳50,000", bankName: "Janata Bank" },
];

const slugOf = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const localPhone = (index: number) => `017000011${String(index + 1).padStart(2, "0")}`;
const emailOf = (seed: Seed) => `${slugOf(seed.warehouseName)}@example.com`;

/** Meets the password policy: upper, lower, digit, 14 characters. */
function newPassword() {
  const body = randomBytes(9).toString("base64url").replace(/[-_]/g, "x");
  return `Bk${body}${randomBytes(1)[0]! % 10}`;
}

async function adminId() {
  const admin = await db.query.user.findFirst({
    where: eq(user.phoneNumber, ADMIN_PHONE),
  });
  if (!admin || admin.role !== "admin") throw new Error("Admin reviewer not found");
  return admin.id;
}

async function remove() {
  const emails = SEEDS.map(emailOf);
  const rows = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(inArray(user.email, emails));
  for (const row of rows) {
    try {
      await db.delete(user).where(eq(user.id, row.id));
      console.log(`removed ${row.email}`);
    } catch (error) {
      console.log(`could not remove ${row.email}: ${(error as Error).message}`);
    }
  }
}

async function seed() {
  const reviewer = await adminId();
  const context = await auth.$context;
  const lines: string[] = [];

  for (const [index, entry] of SEEDS.entries()) {
    const phone = localPhone(index);
    const e164 = `+88${phone}`;
    const email = emailOf(entry);
    const password = newPassword();

    let account = await db.query.user.findFirst({ where: eq(user.email, email) });
    if (!account) {
      const phoneTaken = await db.query.user.findFirst({
        where: eq(user.phoneNumber, e164),
      });
      if (phoneTaken) {
        console.log(`skip ${entry.warehouseName}: ${phone} already belongs to another account`);
        continue;
      }

      const input = warehouseApplicationInputSchema.parse({
        warehouseName: entry.warehouseName,
        warehouseAddress: entry.address,
        ownerName: entry.ownerName,
        phoneNumber: e164,
        tradeLicenseNumber: `DEV-SAMPLE-TL-${String(index + 1).padStart(4, "0")}`,
        documents: [SAMPLE_DOCUMENT],
        documentUrls: {
          tradeLicense: SAMPLE_DOCUMENT,
          nid: SAMPLE_DOCUMENT,
          shopPhoto: SAMPLE_DOCUMENT,
          storeFront: SAMPLE_DOCUMENT,
          warehouse: SAMPLE_DOCUMENT,
        },
        email,
        dateOfBirth: entry.dateOfBirth,
        gender: entry.gender,
        personalAddress: entry.address,
        personalLatitude: entry.latitude,
        personalLongitude: entry.longitude,
        personalArea: entry.area,
        personalDistrict: entry.district,
        personalDivision: entry.division,
        personalPostCode: entry.postCode,
        businessNature: entry.businessNature,
        productTypeId: entry.productTypeId,
        yearsInBusiness: entry.yearsInBusiness,
        monthlyRevenue: entry.monthlyRevenue,
        latitude: entry.latitude,
        longitude: entry.longitude,
        area: entry.area,
        district: entry.district,
        division: entry.division,
        postCode: entry.postCode,
        selectedPlan: "free_trial",
        bankName: entry.bankName,
        bankAccountName: entry.ownerName,
        whatsappNumber: phone,
        websiteUrl: `https://${slugOf(entry.warehouseName)}.example.com`,
      });

      const created = await context.internalAdapter.createUser({
        name: entry.ownerName,
        email,
        emailVerified: true,
        phoneNumber: e164,
        phoneNumberVerified: true,
      });
      account = (await db.query.user.findFirst({ where: eq(user.id, created.id) }))!;

      const productType = await db.query.productType.findFirst({
        where: (table, { eq: equals }) => equals(table.id, entry.productTypeId),
      });
      const [application] = await db
        .insert(warehouseApplication)
        .values({
          userId: account.id,
          applicationNumber: await generateApplicationNumber("WAREHOUSE"),
          warehouseName: input.warehouseName,
          warehouseAddress: input.warehouseAddress,
          ...buildSharedApplicationValues(input, productType?.name),
        })
        .returning({ id: warehouseApplication.id });

      await approveWarehouseApplicationById(application!.id, {
        adminId: reviewer,
        adminNotes: `${MARKER} Synthetic test wholesaler created for development testing. Documents and trade licence are samples.`,
      });

      const kyc = await ensurePendingKycForUser(account.id);
      await db
        .update(kycVerification)
        .set({
          status: "verified",
          adminNotes: MARKER,
          reviewedBy: reviewer,
          reviewedAt: new Date(),
        })
        .where(eq(kycVerification.id, kyc.id));
      console.log(`created ${entry.warehouseName}`);
    } else {
      console.log(`exists ${entry.warehouseName}: password reset`);
    }

    await setCredentialPassword(account.id, password);
    const fresh = await db.query.user.findFirst({ where: eq(user.id, account.id) });
    const application = await db.query.warehouseApplication.findFirst({
      where: eq(warehouseApplication.userId, account.id),
    });
    lines.push(
      `| ${entry.warehouseName} | ${entry.ownerName} | ${application?.applicationNumber ?? "—"} | ${phone} | ${email} | \`${password}\` | ${entry.area}, ${entry.district} | /w/${fresh?.warehouseSlug ?? "—"} |`,
    );
  }

  await writeFile(
    credentialsFile,
    [
      "# Synthetic test wholesalers (local only, git-ignored)",
      "",
      `Created by packages/api/src/scripts/dev-seed-synthetic-wholesalers.ts. Rerunning it resets these passwords and rewrites this file; \`--remove\` deletes the accounts.`,
      "",
      "Sign in on http://warehouse.bikalpo.localhost:3001/login with the email and password, or with the phone number and the dev OTP.",
      "",
      "| Wholesaler | Owner | User ID | Phone | Email | Password | Area | Store |",
      "|---|---|---|---|---|---|---|---|",
      ...lines,
      "",
    ].join("\n"),
  );
  console.log(`wrote ${credentialsFile}`);
}

if (process.argv.includes("--remove")) await remove();
else await seed();
process.exit(0);
