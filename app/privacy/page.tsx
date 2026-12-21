import LegalPage from "@/components/legal/LegalPage";

export const metadata = { title: "Privacy Policy — Celeray" };

const SECTIONS = [
          {
            title: "1. Information We Collect",
            body: "We collect information you provide directly (name, email, phone number, date of birth, location) when you create an account, as well as usage data (activity, transactions, messages) generated while using the platform.",
          },
          {
            title: "2. How We Use Your Information",
            body: "We use your information to operate and improve the platform, process transactions, send notifications you have opted into, verify your identity, and comply with legal obligations. We do not sell your personal data to third parties.",
          },
          {
            title: "3. Information Sharing",
            body: "Your profile information (name, username, tier, and community) is visible to other members in your community. Financial details are only shared with relevant community administrators. We may share data with service providers who assist in operating the platform under strict confidentiality agreements.",
          },
          {
            title: "4. Data Security",
            body: "We implement industry-standard security measures including encryption in transit and at rest. However, no method of transmission over the internet is 100% secure, and we cannot guarantee absolute security.",
          },
          {
            title: "5. Cookies and Tracking",
            body: "We use cookies and similar technologies to maintain your session and improve user experience. You can control cookie settings through your browser, though disabling them may affect platform functionality.",
          },
          {
            title: "6. Your Rights",
            body: "You have the right to access, correct, or delete your personal data. You may also request a copy of your data or withdraw consent for certain processing. To exercise these rights, contact us at support@celeray.com.",
          },
          {
            title: "7. Data Retention",
            body: "We retain your data for as long as your account is active or as needed to provide services. After account deletion, some data may be retained for legal or fraud-prevention purposes for up to 7 years.",
          },
          {
            title: "8. Children's Privacy",
            body: "Celeray is not intended for use by individuals under 18 years of age. We do not knowingly collect personal information from minors.",
          },
          {
            title: "9. Changes to This Policy",
            body: "We may update this policy periodically. We will notify you of material changes via email or in-app notification. Continued use of the platform after updates constitutes acceptance.",
          },
          {
            title: "10. Contact Us",
            body: "For privacy-related questions or requests, contact our Data Protection Officer at privacy@celeray.com.",
          },
        ];

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" updated="June 2025" sections={SECTIONS} />;
}
