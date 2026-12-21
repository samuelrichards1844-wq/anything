import LegalPage from "@/components/legal/LegalPage";

export const metadata = { title: "Terms of Service — Celeray" };

const SECTIONS = [
          {
            title: "1. Acceptance of Terms",
            body: "By accessing or using Celeray, you agree to be bound by these Terms of Service and all applicable laws. If you do not agree with any of these terms, you are prohibited from using or accessing this platform.",
          },
          {
            title: "2. Use of the Platform",
            body: "Celeray is a savings and community platform. You agree to use the platform only for lawful purposes and in ways that do not infringe the rights of others. You must not attempt to gain unauthorized access to any part of the platform or its related systems.",
          },
          {
            title: "3. Account Responsibilities",
            body: "You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You agree to notify us immediately of any unauthorized use of your account.",
          },
          {
            title: "4. Financial Terms",
            body: "Savings contributions and withdrawals are subject to community rules and payout schedules set by the community administrator. Celeray does not guarantee returns and is not a licensed financial institution. Participation in savings groups is at your own risk.",
          },
          {
            title: "5. Community Conduct",
            body: "You agree to interact respectfully within communities. Harassment, spam, hate speech, or any illegal activity is strictly prohibited and may result in immediate account suspension.",
          },
          {
            title: "6. Intellectual Property",
            body: "All content, branding, and software on Celeray are owned by or licensed to Celeray Ltd. You may not reproduce, distribute, or create derivative works without explicit written permission.",
          },
          {
            title: "7. Termination",
            body: "We reserve the right to suspend or terminate your account at our discretion if you violate these terms. You may also delete your account at any time from your profile settings.",
          },
          {
            title: "8. Limitation of Liability",
            body: "Celeray is provided on an 'as is' basis. To the fullest extent permitted by law, we disclaim all warranties and will not be liable for any indirect, incidental, or consequential damages arising from your use of the platform.",
          },
          {
            title: "9. Changes to Terms",
            body: "We may update these terms from time to time. Continued use of the platform after changes constitutes acceptance of the new terms. We will notify you of significant changes via email or in-app notification.",
          },
          {
            title: "10. Contact",
            body: "For any questions regarding these terms, please contact us at support@celeray.com.",
          },
        ];

export default function TermsPage() {
  return <LegalPage title="Terms of Service" updated="June 2025" sections={SECTIONS} />;
}
