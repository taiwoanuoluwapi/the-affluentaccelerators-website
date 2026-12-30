# Affluent AI • owner preview

Only a verified owner can POST to /api/v1/owner/ai/report. The client sends a question, an optional file and up to four short earlier turns for that scope. No chat table, cloud transcription, model tools, SQL generation, message sending or business mutations. An hourly counter limits requests to 60. The server reads a repeatable read, read-only snapshot. Existing workspace limits apply (1,500 documents and 500 recent rows per activity type). A warning appears when any limit is reached. Up to 36 relevant excerpts go to the model. Totals use the whole retrieved scope. A contact-only report includes that customer’s own related activity.

## Providers

The website project, which serves the API, uses Gemini 3.5 Flash Lite. A server-only GEMINI_API_KEY in the preview environment selects Google directly. Redeploy after setting it. Do not put keys in Git, the OS, chat or a VITE_ variable. When the direct key is absent the service uses Vercel AI Gateway with the deployment identity or AI_GATEWAY_API_KEY. Model access and credits depend on the configured provider. There is no automatic paid retry after an error. The UI labels an arithmetic fallback and explicitly flags an unanalysed attachment.

Use fictional data exclusively, including filenames, questions and files. Selected excerpts can include names, reminders and survey responses. Do not use unpaid Google services for confidential or personal data. Reassess privacy, consent, retention, billing, access and quotas before any production use. The app keeps the current thread in memory. A sign-out or page refresh clears it. Previously downloaded reports stay on the user's device.

## Media

The OS runs the pinned English Whisper tiny model in a browser worker, using a local runtime and model weights from Hugging Face on first use. Allow approximately 60 MB for the first transcription. Microphone access requires HTTPS or localhost. Listen, transcribe and edit before sending. Audio never goes to the report endpoint. For documents, use a single PDF, JPEG or PNG up to 2 MiB or a UTF-8 TXT, Markdown or CSV file up to 48,000 bytes. Only the current question includes the file.

## Verify

Run npm run typecheck and npm test. Gateway contract tests use a synthetic transport. In the signed-in preview, open an example contact, select its scope, ask for a report, check the cited source, switch to all tools and review the expanded figures. Try an audio recording and a fictional document. A model answer should carry source keys. Treat recommendations as suggestions and check figures before use.
