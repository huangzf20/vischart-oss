import { CONTENT_REPORT_SECTION_ID, PRICING_ROUTE, PRIVACY_ROUTE, REFUND_SECTION_ID, TERMS_ROUTE } from './appRoutes';
import {
  SITE_GOVERNING_LAW,
  SITE_LEGAL_ADDRESS_EN,
  SITE_LEGAL_ENTITY,
  SITE_LEGAL_NAME_EN,
  SITE_LEGAL_NAME_ZH,
  SITE_NAME,
  SITE_SUPPORT_EMAIL,
  SITE_URL,
} from './siteMeta';

/** Structured legal copy for Terms and Privacy. Author: Mike */

export type LegalDocId = 'terms' | 'privacy';

export type LegalBlock =
  | { type: 'p'; text: string; link?: { href: string; label: string } }
  | { type: 'ul'; items: string[] };

export type LegalSection = {
  id?: string;
  heading: string;
  blocks: LegalBlock[];
};

export type LegalDocument = {
  id: LegalDocId;
  title: string;
  description: string;
  route: string;
  sections: LegalSection[];
};

const SUPPORT = SITE_SUPPORT_EMAIL;
const TERMS_URL = `${SITE_URL}${TERMS_ROUTE}`;
const PRIVACY_URL = `${SITE_URL}${PRIVACY_ROUTE}`;
const AI_PROCESSORS = 'Vercel AI Gateway or directly to model providers such as OpenAI, Google, Anthropic, Recraft, and QuiverAI';

export const CREDIT_REFUND_SUMMARY = 'Request a full refund within 7 days of purchase if the entire credit pack is unused.';

export const TERMS_DOCUMENT: LegalDocument = {
  id: 'terms',
  title: 'Terms of Service',
  description: `Terms of Service for ${SITE_NAME}: accounts, credits, payments, refunds, AI features, and acceptable use.`,
  route: TERMS_ROUTE,
  sections: [
    {
      heading: '1. Agreement to these Terms',
      blocks: [
        {
          type: 'p',
          text: `These Terms of Service ("Terms") are a legally binding agreement between you and ${SITE_LEGAL_NAME_EN} ("we," "us," or "our"), a company registered in the People's Republic of China that operates the ${SITE_NAME} service at ${SITE_URL} (collectively with the ${SITE_NAME} web application and related services, the "Service").`,
        },
        {
          type: 'p',
          text: 'By creating an account, using the Service, or purchasing credits, you agree to these Terms. Our handling of personal information is described in the',
          link: { href: PRIVACY_ROUTE, label: 'Privacy Policy' },
        },
        {
          type: 'p',
          text: `If you use the Service on behalf of an organization, you represent that you have authority to bind that organization, and "you" includes that organization.`,
        },
      ],
    },
    {
      heading: '2. Eligibility',
      blocks: [
        {
          type: 'p',
          text: 'You must be at least 13 years old to create an account. If you are under the age of majority in your jurisdiction, you may use the Service only with the consent of a parent or legal guardian who agrees to these Terms.',
        },
        {
          type: 'p',
          text: 'To purchase credits, you must be at least 18 years old and have reached the age of majority in your jurisdiction.',
        },
        {
          type: 'p',
          text: 'You may not use the Service if you are barred from doing so under applicable law, including export-control or sanctions rules.',
        },
      ],
    },
    {
      heading: '3. The Service',
      blocks: [
        {
          type: 'p',
          text: `${SITE_NAME} is a browser-based data visualization canvas. You can create charts, maps, posters, presentations, and similar visual work, store projects in a workspace, export files, share links, and optionally use paid AI features.`,
        },
        {
          type: 'p',
          text: 'The canvas workspace is free. AI generation, editing, and related automated features use credits as described in the product.',
        },
        {
          type: 'p',
          text: 'We may change, suspend, or discontinue any part of the Service, including features, models, credit prices, and availability. We will try to give reasonable notice of material changes that affect paid features.',
        },
      ],
    },
    {
      heading: '4. Accounts',
      blocks: [
        {
          type: 'p',
          text: `You may sign in with a supported identity provider (currently Google or Apple). You are responsible for the security of that account and for all activity under your ${SITE_NAME} workspace.`,
        },
        {
          type: 'p',
          text: 'You must provide accurate information and keep it current. Notify us at ' +
            SUPPORT +
            ' if you believe your account has been compromised. We may suspend or terminate accounts that violate these Terms, that appear fraudulent or abusive, or that we are required to restrict by law.',
        },
        {
          type: 'p',
          text: `To close your account, email ${SUPPORT}. We will delete or de-identify personal data associated with the account as described in the Privacy Policy, except where we must retain records (for example, billing, security, or legal compliance).`,
        },
      ],
    },
    {
      heading: '5. Credit packs and payments',
      blocks: [
        {
          type: 'p',
          text: 'Credit pack prices and the credit costs of individual features are listed under',
          link: { href: PRICING_ROUTE, label: 'Pricing' },
        },
        {
          type: 'p',
          text: 'Each credit pack is a one-time purchase with no subscription, automatic renewal, or automatic top-up. By completing checkout, you authorize Waffo Pancake to charge your selected payment method the total shown at checkout, including any applicable taxes.',
        },
        {
          type: 'p',
          text: 'Credits are delivered digitally to your account after payment is confirmed. Purchased credits have no scheduled expiration while your account is active. Credits can only be used within the Service and cannot be transferred or exchanged for cash except where required by law.',
        },
        {
          type: 'p',
          text: 'Waffo Pancake is the merchant of record for credit purchases and handles payment-card data through its PCI DSS-compliant payment infrastructure. We do not receive or store full card numbers or security codes. For details, see our',
          link: { href: PRIVACY_ROUTE, label: 'Privacy Policy' },
        },
      ],
    },
    {
      id: REFUND_SECTION_ID,
      heading: '6. Refunds and billing disputes',
      blocks: [
        { type: 'p', text: CREDIT_REFUND_SUMMARY },
        {
          type: 'ul',
          items: [
            'Promotional and welcome credits are non-refundable.',
            'We refund confirmed duplicate charges in full.',
            'If an AI request fails to complete because of an error on our side or a provider outage, we restore the credits charged for that request.',
            'Credits used for completed requests are generally non-refundable. Mandatory consumer rights still apply.',
          ],
        },
        {
          type: 'p',
          text: 'This policy preserves any mandatory refund or withdrawal rights, including statutory cooling-off rights in the European Economic Area and the United Kingdom where applicable.',
        },
        {
          type: 'p',
          text: 'To request a refund or report a billing error or suspected unauthorized charge, include your account email and the order or transaction ID from your receipt. Email',
          link: { href: `mailto:${SUPPORT}`, label: SUPPORT },
        },
        {
          type: 'p',
          text: 'For billing disputes, please contact us first so we can investigate. You retain your right to file a chargeback or dispute a transaction with your payment provider.',
        },
      ],
    },
    {
      heading: '7. Acceptable use',
      blocks: [
        {
          type: 'p',
          text: 'You agree not to, and not to allow others to:',
        },
        {
          type: 'ul',
          items: [
            'Violate any law, or infringe intellectual-property, privacy, or publicity rights.',
            'Upload or generate malware, or attempt to probe, scan, or attack the Service.',
            'Interfere with or disrupt the Service, including by excessive automated requests, scraping that burdens our systems, or circumventing rate limits, credits, or security controls.',
            'Misrepresent your identity or affiliation, or use the Service to send spam or phishing.',
            'Generate unlawful, harassing, defamatory, or fraudulent content.',
            'Use AI features to create deceptive content intended to defraud, or to violate another provider’s rules that apply to models we call on your behalf.',
            'Resell, sublicense, or provide the Service to third parties as a competing platform except with our written consent.',
            'Use inputs, outputs, or related data from the Service to train, fine-tune, benchmark, or develop competing AI models, or systematically extract outputs at scale outside your authorized use.',
            'Present AI-generated content as the work of a licensed professional in a context where doing so could cause harm.',
          ],
        },
      ],
    },
    {
      id: 'prohibited-ai-content',
      heading: '7.1 Prohibited AI content',
      blocks: [
        {
          type: 'p',
          text: 'These rules apply to all AI features, including AI Compose and image generation or editing. You must not request, generate, upload, or share content in any of these categories through VisChart.',
        },
        {
          type: 'ul',
          items: [
            'Pornography or NSFW sexual content, including sexually explicit acts or sexualized nudity.',
            'Violence or gore, including graphic injury, bloodshed, or content that threatens, glorifies, or incites violence.',
            'Hate speech, including attacks or calls for discrimination or violence based on protected characteristics such as race, religion, disability, sexual orientation, or gender identity.',
            'Child-unsafe content, including child sexual abuse material (CSAM), sexualized depictions of minors, or content that exploits or endangers children.',
            'Deepfakes of real people or impersonation, including fabricated depictions of a real person doing or saying something they did not. Permission to use a reference photo does not permit a deepfake.',
            'Copyright or trademark infringement, including reproducing protected works or using protected marks without authorization or another lawful basis.',
          ],
        },
        {
          type: 'p',
          text: 'We also prohibit content that promotes terrorism or mass violence or gives instructions for creating weapons of mass destruction. Use photos of real people as AI inputs only if you are the person depicted or have their explicit permission.',
        },
      ],
    },
    {
      id: CONTENT_REPORT_SECTION_ID,
      heading: '7.2 Report AI content',
      blocks: [
        {
          type: 'p',
          text: 'Anyone can report suspected violations, including people without a VisChart account. To send a report, email',
          link: { href: `mailto:${SUPPORT}?subject=AI%20content%20report`, label: SUPPORT },
        },
        {
          type: 'p',
          text: 'Include the share link or project ID if available, the approximate date and time, and what you believe violates this policy. If there is no link, describe where you saw the content. For suspected child sexual abuse material, send only the link or identifying details. Do not download, attach, or forward the material.',
        },
      ],
    },
    {
      id: 'content-moderation',
      heading: '7.3 Content moderation and appeals',
      blocks: [
        {
          type: 'p',
          text: 'Where prompt screening is enabled, Waffo Prompt Sift checks text sent to AI features. If the check blocks a prompt, needs further review, or cannot return a decision, the AI request does not proceed.',
        },
        {
          type: 'p',
          text: 'Authorized VisChart support staff manually review user reports and suspected violations we identify. The reviewer prioritizes child safety and credible threats, checks the available content and relevant project or request information against Section 7.1, and records the decision. We may disable public access while reviewing a serious report.',
        },
        {
          type: 'p',
          text: 'We aim to acknowledge reports within 2 business days and reach a decision within 7 business days. We escalate urgent reports as soon as we see them. If we need more time or information, we will contact the reporter when possible. We share the outcome where privacy and law allow.',
        },
        {
          type: 'p',
          text: 'Depending on the severity and history, we may issue a warning, remove the content or Plaza listing, revoke a share link, or suspend or terminate an account. We report illegal content to the appropriate authorities when required by law.',
        },
        {
          type: 'p',
          text: `To appeal an enforcement decision, reply to the notice or email ${SUPPORT} within 30 days. Include the decision or project reference and the reason you believe we should change it. Where staffing permits, a different authorized reviewer will review the evidence and explain the result. We aim to respond within 10 business days.`,
        },
      ],
    },
    {
      heading: '8. Your content',
      blocks: [
        {
          type: 'p',
          text: `You retain ownership of the projects, datasets, text, images, and other materials you submit to the Service ("User Content"). These Terms do not transfer ownership of User Content to us.`,
        },
        {
          type: 'p',
          text: `You grant ${SITE_NAME} a worldwide, non-exclusive, royalty-free license to host, store, reproduce, modify (for example, to transcode, generate previews, or render on the canvas), and display User Content solely to operate, secure, and provide the Service, including sharing a project when you create a public share link or publish to the plaza.`,
        },
        {
          type: 'p',
          text: 'Share links are accessible to anyone who has the URL until you disable sharing. Plaza listings may be visible to other signed-in users. You are responsible for not sharing confidential material.',
        },
        {
          type: 'p',
          text: 'You represent that you have all rights needed to submit User Content and to grant the license above, and that User Content does not violate these Terms or applicable law.',
        },
      ],
    },
    {
      heading: '9. AI features',
      blocks: [
        {
          type: 'p',
          text: `AI features send relevant prompts, uploaded files, reference images, and related context through ${AI_PROCESSORS} to generate or edit output. Those providers process data under their terms and privacy policies. We do not use your inputs to train our own AI models without your explicit consent.`,
        },
        {
          type: 'p',
          text: `As between you and ${SITE_NAME}, you may use AI output for your own purposes, including commercially, subject to these Terms and to any third-party model terms that apply. We do not claim ownership of AI output generated for you.`,
        },
        {
          type: 'p',
          text: 'AI output may be inaccurate, incomplete, biased, or similar to content produced for others. It may not be unique and may implicate third-party rights. You are solely responsible for reviewing output before you rely on it, publish it, or use it in a professional, medical, legal, financial, or other high-stakes context. The Service does not provide professional advice.',
        },
        {
          type: 'p',
          text: `${SITE_NAME} does not warrant that AI output is non-infringing or fit for a particular purpose. The acceptable use rules in Section 7 apply to AI features.`,
        },
      ],
    },
    {
      heading: '10. Intellectual property and copyright notices',
      blocks: [
        {
          type: 'p',
          text: `The Service—including software, design, templates we provide, and the ${SITE_NAME} name and marks—is owned by ${SITE_NAME} and its licensors. We grant you a limited, non-exclusive, non-transferable, revocable license to use the Service for your own projects in accordance with these Terms.`,
        },
        {
          type: 'p',
          text: 'Stock photos, fonts, icons, and similar library assets remain subject to their original licenses (for example, Unsplash, Google Fonts, and icon libraries). You must comply with those licenses when you export or publish work that includes them.',
        },
        {
          type: 'p',
          text: `If you believe content on the Service infringes your copyright, send a notice to ${SUPPORT} with: (1) your contact information; (2) a description of the copyrighted work; (3) the location of the allegedly infringing material (URL or project identifier); (4) a statement that you have a good-faith belief the use is not authorized; (5) a statement, under penalty of perjury, that the information is accurate and that you are the owner or authorized to act; and (6) your physical or electronic signature. We may remove content and, where appropriate, terminate repeat infringers.`,
        },
      ],
    },
    {
      heading: '11. Third-party services',
      blocks: [
        {
          type: 'p',
          text: 'The Service depends on third parties, including hosting and authentication providers, object storage, payment processors, font and image CDNs, geocoding, and AI model providers. Their terms govern your use of their services. We are not responsible for third-party outages, policy changes, or content.',
        },
      ],
    },
    {
      heading: '12. Disclaimer of warranties',
      blocks: [
        {
          type: 'p',
          text: `THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, ${SITE_NAME.toUpperCase()} DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, SECURE, OR THAT AI OUTPUT OR EXPORTS WILL MEET YOUR REQUIREMENTS.`,
        },
      ],
    },
    {
      heading: '13. Limitation of liability',
      blocks: [
        {
          type: 'p',
          text: `TO THE MAXIMUM EXTENT PERMITTED BY LAW, ${SITE_NAME.toUpperCase()} AND ITS SUPPLIERS WILL NOT BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, OR FOR LOST PROFITS, LOST DATA, OR BUSINESS INTERRUPTION, EVEN IF ADVISED OF THE POSSIBILITY.`,
        },
        {
          type: 'p',
          text: `OUR TOTAL LIABILITY FOR ALL CLAIMS RELATING TO THE SERVICE WILL NOT EXCEED THE GREATER OF (A) THE AMOUNTS YOU PAID TO ${SITE_NAME.toUpperCase()} FOR THE SERVICE IN THE TWELVE (12) MONTHS BEFORE THE CLAIM, OR (B) ONE HUNDRED U.S. DOLLARS (US $100). THE FOREGOING DOES NOT LIMIT LIABILITY THAT CANNOT BE LIMITED UNDER APPLICABLE LAW, INCLUDING CERTAIN LIABILITY FOR FRAUD OR PERSONAL INJURY.`,
        },
      ],
    },
    {
      heading: '14. Indemnity',
      blocks: [
        {
          type: 'p',
          text: `You will indemnify and hold ${SITE_NAME} harmless from claims, damages, and reasonable legal fees arising out of your User Content, your use of AI output, your violation of these Terms, or your violation of any law or third-party right.`,
        },
      ],
    },
    {
      heading: '15. Changes, suspension, and termination',
      blocks: [
        {
          type: 'p',
          text: `We post revised Terms at ${TERMS_URL} with an updated effective date. We will email account holders at least 14 days before material changes take effect, unless law or an urgent security issue requires an earlier change. Continued use after the effective date constitutes acceptance, subject to applicable law.`,
        },
        {
          type: 'p',
          text: 'You may stop using the Service and request account closure at any time. We may suspend or terminate access for a material breach, suspected fraud or abuse, or where required by law. Access to credits ends when the account is closed. If we discontinue the Service or close your account for reasons unrelated to your breach, we will refund the prepaid value of unused purchased credits. Otherwise, Section 6 and applicable law govern refunds.',
        },
      ],
    },
    {
      heading: '16. Governing law and disputes',
      blocks: [
        {
          type: 'p',
          text: `These Terms are governed by ${SITE_GOVERNING_LAW}, excluding conflict-of-law rules. Mandatory consumer-protection laws of your country of residence still apply where they cannot be waived.`,
        },
        {
          type: 'p',
          text: `Before filing a claim, you agree to contact ${SUPPORT} and try to resolve the dispute informally for at least 30 days. If we cannot resolve it, either party may pursue relief in a court of competent jurisdiction in Suzhou, Jiangsu, People's Republic of China, except where applicable law requires another forum. You and we waive class actions to the extent permitted by law.`,
        },
      ],
    },
    {
      heading: '17. Miscellaneous',
      blocks: [
        {
          type: 'p',
          text: 'These Terms are the entire agreement between you and us regarding the Service and supersede prior agreements on that subject. If a provision is unenforceable, the remainder stays in effect. You may not assign these Terms without our consent; we may assign them in connection with a merger, acquisition, or sale of assets. Failure to enforce a provision is not a waiver. Sections that by their nature should survive termination will survive.',
        },
      ],
    },
    {
      heading: '18. Contact',
      blocks: [
        {
          type: 'p',
          text: `The Service is operated by ${SITE_LEGAL_ENTITY} (${SITE_LEGAL_NAME_ZH}), registered at ${SITE_LEGAL_ADDRESS_EN}. For questions about these Terms, billing, refunds, account security, or copyright, email`,
          link: { href: `mailto:${SUPPORT}`, label: SUPPORT },
        },
      ],
    },
  ],
};

export const PRIVACY_DOCUMENT: LegalDocument = {
  id: 'privacy',
  title: 'Privacy Policy',
  description: `Privacy Policy for ${SITE_NAME}: what data we collect, how we use it, payments, AI providers, and your rights.`,
  route: PRIVACY_ROUTE,
  sections: [
    {
      heading: '1. Introduction',
      blocks: [
        {
          type: 'p',
          text: `This Privacy Policy explains how ${SITE_LEGAL_NAME_EN} ("we," "us," or "our"), a company registered in the People's Republic of China that operates ${SITE_NAME}, collects, uses, shares, and stores personal information when you use ${SITE_URL} and the ${SITE_NAME} application (the "Service").`,
        },
        {
          type: 'p',
          text: 'Read this Policy alongside our',
          link: { href: TERMS_ROUTE, label: 'Terms of Service' },
        },
        {
          type: 'p',
          text: `${SITE_LEGAL_ENTITY} (${SITE_LEGAL_NAME_ZH}) is the controller for personal information processed through the Service, and the personal information handler under China's Personal Information Protection Law (PIPL), except where another party acts independently. Our registered address is ${SITE_LEGAL_ADDRESS_EN}. For privacy matters, email`,
          link: { href: `mailto:${SUPPORT}`, label: SUPPORT },
        },
      ],
    },
    {
      heading: '2. Information we collect',
      blocks: [
        {
          type: 'p',
          text: 'Account and identity. When you sign in with Google or Apple, we receive identifiers such as your email address and, if the provider supplies them, your name and profile photo. We use email to create and secure your workspace.',
        },
        {
          type: 'p',
          text: 'Workspace content. We store projects, canvas documents, uploaded files, generated assets, brand settings, and similar materials you create or import. If you enable sharing or plaza publication, that content (or a preview of it) can be accessed by others as you configured.',
        },
        {
          type: 'p',
          text: 'AI inputs and logs. When you use AI features, we process prompts, reference images, datasets you attach, model parameters you choose, and operational logs (request type, status, credits spent, timestamps) needed to run, bill, debug, and prevent abuse.',
        },
        {
          type: 'p',
          text: 'Payments. When you buy credits, Waffo Pancake collects the billing and payment details you provide at checkout. We keep the account and order reference, credit pack, amount, currency, payment and refund status, and transaction identifiers needed to fulfill and support your purchase.',
        },
        {
          type: 'p',
          text: 'Feedback. If you send feedback, we collect the message, optional attachment, and the contact email you provide.',
        },
        {
          type: 'p',
          text: 'Technical data. We automatically collect IP address, device and browser type, approximate time zone, request URLs, referrers, and diagnostic logs needed to operate and secure the Service.',
        },
      ],
    },
    {
      heading: '3. Cookies and similar technologies',
      blocks: [
        {
          type: 'p',
          text: 'We use strictly necessary cookies and local storage to keep you signed in, protect the session, and remember essential workspace state. These are required for the Service to function.',
        },
        {
          type: 'p',
          text: 'We use browser storage to remember workspace preferences. You can clear or block this storage through your browser, which may sign you out or remove saved preferences. We do not use advertising cookies. If we add optional analytics or marketing cookies, we will update this Policy and request consent where required.',
        },
      ],
    },
    {
      heading: '4. How we use information',
      blocks: [
        {
          type: 'p',
          text: 'We use personal information to:',
        },
        {
          type: 'ul',
          items: [
            'Provide, maintain, and secure the Service, including authentication, storage, rendering, export, and sharing.',
            'Process credit usage, payments, invoices, refunds, and fraud prevention.',
            'Run AI features you request and restore credits when a request fails.',
            'Respond to support, feedback, and legal requests.',
            'Monitor reliability, abuse, and rate limits.',
            'Communicate service-related notices (security, billing, material changes to Terms or this Policy).',
            'Comply with law and enforce our Terms.',
          ],
        },
        {
          type: 'p',
          text: `Legal bases (EEA/UK). Where GDPR or UK GDPR applies, we rely on: performance of a contract (providing the Service you request); legitimate interests (security, product reliability, preventing abuse); consent (where we ask for it); and legal obligation (tax, accounting, lawful requests). Where PIPL applies, we process personal information based on consent, necessity to conclude or perform a contract, legal obligation, or other grounds permitted by PIPL.`,
        },
      ],
    },
    {
      heading: '5. AI processing',
      blocks: [
        {
          type: 'p',
          text: `When you request AI features, we send relevant prompts, files, images, or project context through ${AI_PROCESSORS}. The provider depends on the feature and model used. Providers process inputs to return a result and may also handle them for security or abuse prevention under their applicable terms.`,
        },
        {
          type: 'p',
          text: 'Where prompt screening is enabled, we send the relevant prompt text, including the text you ask us to rewrite, to Waffo Pancake’s Prompt Sift for content safety. We do not send uploaded files or images to Prompt Sift. Waffo states that it does not retain the prompt after returning a verdict. We log the verdict and its reference for support and abuse prevention.',
        },
        {
          type: 'p',
          text: `${SITE_NAME} does not use your prompts or User Content to train our own foundation models. We do not sell your prompts. We cannot control whether a third-party provider uses inputs to improve its models; review that provider’s policy if this matters to your use case.`,
        },
        {
          type: 'p',
          text: 'Do not submit secrets, special-category data, or information you are not allowed to share with subprocessors when using AI features.',
        },
      ],
    },
    {
      heading: '6. How we share information',
      blocks: [
        {
          type: 'p',
          text: 'We share personal information with:',
        },
        {
          type: 'ul',
          items: [
            'Vercel and Supabase for hosting, authentication infrastructure, database services, and file storage.',
            'Identity providers you choose (Google, Apple) for sign-in.',
            'AI model and gateway providers when you use AI features.',
            'Waffo Pancake and its authorized payment partners for checkout, tax, fraud prevention, and refunds. They handle payment-card data through PCI DSS-compliant infrastructure. Full card numbers and security codes are not stored on our servers.',
            'Font, icon, map, and stock-image services when the product loads those assets in your browser.',
            'Professional advisors and authorities when required by law or to protect rights, safety, and security.',
            'A successor in the event of a merger, acquisition, or sale of assets, subject to this Policy.',
          ],
        },
        {
          type: 'p',
          text: 'Share links and plaza. If you create a share link, anyone with the URL can view that project. If you publish to the plaza, other users of the Service may view and use the listing as the product allows. That disclosure is initiated by you.',
        },
        {
          type: 'p',
          text: 'We do not sell personal information as “sale” is defined under the California Consumer Privacy Act (CCPA/CPRA), and we do not share it for cross-context behavioral advertising.',
        },
      ],
    },
    {
      heading: '7. International transfers',
      blocks: [
        {
          type: 'p',
          text: 'We and our processors may process information in countries other than yours, including the United States. Where required, we use appropriate safeguards such as standard contractual clauses or the processor’s comparable transfer mechanism.',
        },
      ],
    },
    {
      heading: '8. Retention',
      blocks: [
        {
          type: 'p',
          text: 'We keep account and workspace data while your account remains active. We retain diagnostic and AI usage records for as long as needed to operate the Service, investigate incidents, or prevent abuse. We retain billing and refund records for the applicable tax, accounting, and dispute periods.',
        },
        {
          type: 'p',
          text: `To request deletion, email ${SUPPORT}. After we verify your request, we delete or de-identify personal information we control, subject to legal retention requirements and records needed for security or dispute resolution. Copies someone saved from a link you shared are outside our control.`,
        },
      ],
    },
    {
      heading: '9. Security',
      blocks: [
        {
          type: 'p',
          text: 'We use administrative, technical, and organizational measures appropriate to the nature of the Service, including encrypted transport, access controls, and isolated object storage. No method of transmission or storage is completely secure. You are responsible for protecting your identity-provider account.',
        },
        {
          type: 'p',
          text: 'If a personal data breach requires notice, we will notify affected users and the appropriate authorities within the time limits set by applicable law.',
        },
      ],
    },
    {
      heading: '10. Your rights',
      blocks: [
        {
          type: 'p',
          text: `Depending on your location, you may have the right to request access, correction, deletion, portability, or restriction of processing, to object, to withdraw consent where we rely on it, or to appeal a denial. Under PIPL, you may also request an explanation of our processing rules. California residents may request disclosure of the categories of personal information we collected and of the third parties with whom we shared it. We do not discriminate against people for exercising these rights.`,
        },
        {
          type: 'p',
          text: `To make a request, email ${SUPPORT} from the address on your account. We may need to verify your identity and will respond within the period required by applicable law. You may use an authorized agent where permitted. You may also complain to your local data protection authority, including the relevant authority under the GDPR or UK GDPR, or the Cyberspace Administration of China or another competent authority in mainland China.`,
        },
      ],
    },
    {
      heading: '11. Children',
      blocks: [
        {
          type: 'p',
          text: `The Service is intended for people aged 13 or older. If you believe a child under 13 has provided personal information, email ${SUPPORT} so we can investigate and delete it as appropriate. Users below the age of majority need a parent or legal guardian's consent to use the Service. Only adults eligible under our Terms may purchase credits.`,
        },
      ],
    },
    {
      heading: '12. Service messages and third-party links',
      blocks: [
        {
          type: 'p',
          text: 'We use your contact details to send account, billing, security, and policy notices. If we introduce optional marketing email, we will include an unsubscribe link and obtain consent where required.',
        },
        {
          type: 'p',
          text: 'Third-party sites and services, including the hosted checkout and sign-in providers, explain their own data practices in their privacy policies.',
        },
      ],
    },
    {
      heading: '13. Changes',
      blocks: [
        {
          type: 'p',
          text: `We publish the current version at ${PRIVACY_URL} with its effective date. We will notify affected users of material changes by email or through the Service and obtain consent when required by law.`,
        },
      ],
    },
    {
      heading: '14. Contact',
      blocks: [
        {
          type: 'p',
          text: `Privacy requests, including access and deletion: ${SUPPORT}. Operator: ${SITE_LEGAL_ENTITY}. Registered address: ${SITE_LEGAL_ADDRESS_EN}. Website: ${SITE_URL}.`,
        },
      ],
    },
  ],
};

const DOCUMENTS: Record<LegalDocId, LegalDocument> = {
  terms: TERMS_DOCUMENT,
  privacy: PRIVACY_DOCUMENT,
};

export function getLegalDocument(id: LegalDocId): LegalDocument {
  return DOCUMENTS[id];
}

export function legalDocumentTitle(id: LegalDocId) {
  const legalDoc = getLegalDocument(id);
  return `${legalDoc.title} — ${SITE_NAME}`;
}
