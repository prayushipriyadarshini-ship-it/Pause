<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/b5a3c03a-00c8-4f98-94c2-fcbec7b3e360" />
# Pause: Not sure? Pause and check.

Built for PromptWars x Quad Bengaluru (Fraud Shield: Fighting AI-Powered Scams).

## The problem
Scams in India no longer look like scams. People get "police" calls, "bank" messages and fake delivery links, and fear and urgency make them act before they think. Elderly parents, first-time smartphone users, students and job seekers are the most at risk.

## What Pause does
Pause targets **the hook**: the pressure tactics scammers use. You paste a message, upload a screenshot or describe a call, and Pause tells you in simple English:
- **A verdict and risk score**: Looks Safe, Be Careful or Likely Scam, with a reason.
- **The tactics used**: urgency, fear, fake authority, secrecy and greed, highlighted in the original text and shown on a pressure radar.
- **Advice for your exact situation**: a different plan for a message, a website, a live call, or "I already clicked or paid" (with 1930 and cybercrime.gov.in).
- **What would have happened next** if you had replied.
- **Read it to me and Parent Mode** for elderly users.
- **Scam Dojo**: a safe simulation where an AI plays the scammer so you can practise refusing before the real thing.

## How it works
1. A rules engine flags known scam patterns (shortened links, UPI collect requests, OTP demands, phrases like "digital arrest").
2. Gemini reads the text or screenshot and scores the message with a fixed rubric.
3. The two scores are combined, and the app gives tailored advice for the input type and situation.

## Privacy by design
- Nothing you paste or upload is stored or logged.
- The Gemini API key stays on the server and never reaches the browser.
- Dojo scenarios use fake placeholder details only.

## Tech stack
React, Node.js/Express, Gemini API, built in Google AI Studio and deployed on Cloud Run.

## Limitations
Pause gives guidance, not a guarantee. It can make mistakes, so when in doubt, contact your bank on the number printed on your card or call the cybercrime helpline **1930**.

## Future scope
Regional languages, a browser extension, and live call warnings.

## Links
- Live app: <paste link>
- LinkedIn post: <paste link>
