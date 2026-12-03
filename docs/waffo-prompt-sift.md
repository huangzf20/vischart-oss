# Waffo Prompt Sift

Set these server environment variables in the deployment that serves VisChart's AI endpoints.

| Variable | Value |
| --- | --- |
| `WAFFO_MERCHANT_ID` | Waffo merchant ID for the key you are using |
| `WAFFO_PRIVATE_KEY` | Matching Waffo RSA signing key, stored as a secret |
| `WAFFO_PROMPT_SIFT_ENABLED` | Set to `true` to enforce prompt screening |

The check works independently of credit purchases and uses the environment associated with the merchant key. With screening enabled, a request with a text prompt proceeds only if Waffo returns `allow`. Blocked, pending, or unavailable checks leave the credit balance intact. Pending requests can be retried from the app. The maximum screened prompt length is 10,000 characters.

On a test deployment, generate from a benign prompt and look for a Prompt Sift verdict and request ID in the function logs. The integration sends relevant prompt text, including text submitted for rewriting. It does not send attachments or image bytes to Prompt Sift. Generated output needs its own moderation check.

[Waffo Scan Prompt API](https://docs.waffo.ai/api-reference/endpoints/content-safety/scan-prompt) · [Waffo AIGC compliance](https://docs.waffo.ai/mor/account-reviews/aigc-compliance)
