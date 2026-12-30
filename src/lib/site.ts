// Branding + support contact shown to candidates. Edit via .env (no code changes needed).
export const site = {
  company: process.env.COMPANY_NAME || "Viraaj Ventures",
  product: "Campus Recruitment",
  logo: "/images/logo-viraj-ventures.svg", // vector: stays sharp on every screen
  favicon: "/images/favicon.jpeg",
  supportName: process.env.SUPPORT_NAME || "Recruitment Team",
  supportEmail: process.env.SUPPORT_EMAIL || "",
  supportPhone: process.env.SUPPORT_PHONE || "",
};